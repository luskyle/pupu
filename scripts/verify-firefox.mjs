import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { createServer as createSocketServer } from "node:net";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "build/firefox-verification");
const require = createRequire(import.meta.url);
const webExt = resolve(dirname(require.resolve("web-ext")), "bin/web-ext.js");
const firefox = process.env.FIREFOX_BINARY || "/usr/bin/firefox-nightly";
const liveWeixin = process.argv.includes("--weixin-live");
const report = { checks: [], consoleErrors: [], requests: [], cases: {} };
let fixtureAuthenticated = false;
let fixtureQrExpired = false;
let fixtureBiliQrExpired = false;
let weixinAuthenticated = false;
let weixinUploadFailure = false;
const weixinFixture = { uploads: [], drafts: [], crops: [] };
await mkdir(output, { recursive: true });
const manifest = JSON.parse(await readFile(resolve(root, "build/firefox-mv3-prod/manifest.json"), "utf8"));
assert.equal(manifest.browser_specific_settings?.gecko?.id, "pupu@luskyle.github.io");
report.build = {
  version: manifest.version,
  adapterSha256: createHash("sha256").update(await readFile(resolve(root, "build/firefox-mv3-prod/firefox-adapters.js"))).digest("hex"),
};
const image = await readFile(resolve(root, "assets/icon.png"));
const imageHash = createHash("sha256").update(image).digest("hex");
const check = (name) => {
  report.checks.push(name);
  console.log(`PASS ${name}`);
};

const fixture = `<!doctype html><meta charset="utf-8">
<title>pupu Firefox local publishing fixture</title>
<textarea placeholder="有什么新鲜事想分享给大家？"></textarea>
<input type="file" accept="image/*" multiple>
<div id="uploads"></div><button disabled><span class="woo-button-content">发送</span></button>
<p id="receipt"></p>
<script>
const run = new URL(location.href).searchParams.get("case");
const button = document.querySelector("button");
document.querySelector("textarea").oninput = () => { button.disabled = false; };
document.querySelector("input").onchange = async (event) => {
  const entries = [...event.target.files].map(file => {
    const holder = document.createElement("div");
    const icon = document.createElement("i");
    icon.title = "删除";
    holder.append(icon);
    document.querySelector("#uploads").append(holder);
    return {file,holder};
  });
  event.target.value = "";
  button.disabled = false;
  for (const {file,holder} of entries) {
    const response = await fetch("/upload?case=" + run + "&name=" + encodeURIComponent(file.name), {
      method: "POST", body: file, headers: {"Content-Type": file.type}
    });
    if (!response.ok) {
      holder.remove();
      const toast = document.createElement("div");
      toast.className = "woo-toast-main";
      toast.setAttribute("aria-hidden", "false");
      toast.innerHTML = '<div class="woo-toast-body">上传图片失败:系统异常(-100)</div>';
      document.body.append(toast);
      setTimeout(() => toast.remove(), 1500);
      return;
    }
    const thumb = document.createElement("img");
    thumb.src = "/image.png";
    holder.prepend(thumb);
  }
  button.disabled = false;
};
button.onclick = async () => {
  const response = await fetch("/publish?case=" + run, {
    method: "POST",
    body: JSON.stringify({content: document.querySelector("textarea").value,
      images: document.querySelectorAll('i[title="删除"]').length})
  });
  if (response.ok) document.querySelector("#receipt").textContent = "发布成功";
};
</script>`;

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const name = url.searchParams.get("case");
    const state = report.cases[name];
    if (url.pathname === "/weixin-auth") {
      response.writeHead(200, { "Content-Type": "text/html", "Access-Control-Allow-Origin": "*" }).end(
        `<script>window.wx.commonData = {data:{t:"${weixinAuthenticated ? "12345" : ""}",nick_name:"Fixture",ticket:"testticket",user_name:"testuser"}};</script>`,
      );
    } else if (url.pathname === "/weixin-upload") {
      const form = await new Request(fixtureURL, { method: "POST", headers: request.headers, body: request, duplex: "half" }).formData();
      const file = form.get("file");
      weixinFixture.uploads.push({ size: file.size, hash: createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex") });
      response.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }).end(
        JSON.stringify(weixinUploadFailure
          ? { base_resp: { err_msg: "upload failed" } }
          : { base_resp: { err_msg: "ok" }, content: "42", cdn_url: `${fixtureURL}/image.png` }),
      );
    } else if (url.pathname === "/weixin-crop") {
      const form = await new Request(fixtureURL, { method: "POST", headers: request.headers, body: request, duplex: "half" }).formData();
      weixinFixture.crops.push({ count: form.get("size_count"), imgurl: form.get("imgurl") });
      response.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }).end(
        JSON.stringify({ base_resp: { err_msg: "ok" }, result: Array.from({ length: 3 }, (_, i) => ({
          cdnurl: `${fixtureURL}/image.png`, file_id: i + 1, height: 100, width: 100,
        })) }),
      );
    } else if (url.pathname === "/weixin-create") {
      const form = await new Request(fixtureURL, { method: "POST", headers: request.headers, body: request, duplex: "half" }).formData();
      weixinFixture.drafts.push({ title: form.get("title0"), content: form.get("content0"), cover: form.get("cdn_url0") });
      response.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }).end(JSON.stringify({ appMsgId: "123" }));
    } else if (url.pathname === "/weixin-editor") {
      response.writeHead(200, { "Content-Type": "text/html", "Access-Control-Allow-Origin": "*" }).end("<!doctype html><title>WeChat fixture editor</title>");
    } else if (url.pathname === "/auth") {
      response.writeHead(200, { "Content-Type": "text/html" }).end(
        `<script>window.$CONFIG={"uid":${fixtureAuthenticated ? "12345" : '""'}};</script>`,
      );
    } else if (url.pathname === "/qr") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        retcode: 20000000,
        data: { qrid: "pupu-local-login-fixture", image: "https://v2.qr.weibo.cn/inf/gen?pupu-fixture=1" },
      }));
    } else if (url.pathname === "/qr-check") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        retcode: fixtureQrExpired ? 50114003 : 50114001,
      }));
    } else if (url.pathname === "/bili-auth") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ data: { isLogin: false } }));
    } else if (url.pathname === "/bili-qr") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        code: 0,
        data: { qrcode_key: "fixture-bili", url: "https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=fixture-bili" },
      }));
    } else if (url.pathname === "/bili-qr-check") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        code: 0, data: { code: fixtureBiliQrExpired ? 86038 : 86101 },
      }));
    } else if (url.pathname === "/image.png") {
      response.writeHead(200, { "Content-Type": "image/png", "Access-Control-Allow-Origin": "*" }).end(image);
    } else if (url.pathname === "/missing-image.png") {
      response.writeHead(404, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" }).end("not found");
    } else if (url.pathname === "/upload" && state) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      state.uploads.push({
        name: url.searchParams.get("name"),
        type: request.headers["content-type"],
        size: body.length,
        hash: createHash("sha256").update(body).digest("hex"),
      });
      await delay(name === "slow-upload" ? 35_000 : 1500);
      response.writeHead(name === "upload-error" ? 500 : 200).end();
    } else if (url.pathname === "/publish" && state) {
      let body = "";
      for await (const chunk of request) body += chunk;
      state.submissions.push(JSON.parse(body));
      response.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
    } else {
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'; connect-src 'self'",
      }).end(fixture);
    }
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const fixtureURL = `http://127.0.0.1:${server.address().port}`;
const portProbe = createSocketServer();
portProbe.listen(0, "127.0.0.1");
await once(portProbe, "listening");
const port = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));

let browserLog = "";
let firefoxPid;
const browser = spawn(process.execPath, [
  webExt, "run", "--source-dir", resolve(root, "build/firefox-mv3-prod"),
  "--firefox", firefox, "--no-reload", "--no-input", "--no-config-discovery",
  ...(liveWeixin ? [] : ["--args=-headless"]), `--args=--remote-debugging-port=${port}`, "--start-url=about:blank",
], { cwd: root, env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" }, stdio: ["ignore", "pipe", "pipe"] });
browser.stdout.on("data", (chunk) => { browserLog += chunk; });
browser.stderr.on("data", (chunk) => { browserLog += chunk; });
let launchError;
browser.on("error", (error) => { launchError = error; });
let socket;
let commandId = 0;
const commands = new Map();
let extensionContext;
let panelContext;
let origin;

async function until(read, description, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  let value;
  while (Date.now() < deadline) {
    value = await read();
    if (value) return value;
    if (launchError) throw launchError;
    await delay(100);
  }
  throw new Error(`Timed out: ${description}; last value: ${JSON.stringify(value)}`);
}

function command(method, params = {}) {
  const id = ++commandId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      commands.delete(id);
      reject(new Error(`BiDi command timed out: ${method}`));
    }, 60_000);
    commands.set(id, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(new Error(`${method}: ${error.message}`)); },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(context, expression) {
  const result = await command("script.evaluate", {
    target: { context }, expression: `(async () => JSON.stringify(await (async () => { ${expression} })()))()`,
    awaitPromise: true, userActivation: true,
  });
  if (result.type === "exception") throw new Error(result.exceptionDetails.text);
  return result.result.value === undefined ? undefined : JSON.parse(result.result.value);
}

async function click(context, expression) {
  await evaluate(context, `
    const el = ${expression};
    if (!el) throw new Error("Missing click target");
    if (el.disabled) throw new Error("Click target is disabled");
    el.click();
    return true;
  `);
}

const buttonByMessage = (key) =>
  `[...document.querySelectorAll("button")].find(el=>el.textContent.trim()===chrome.i18n.getMessage(${JSON.stringify(key)}))`;

try {
  await until(async () => {
    try { await fetch(`http://127.0.0.1:${port}/`); return true; } catch { return false; }
  }, "Firefox debugging endpoint");
  socket = new WebSocket(`ws://127.0.0.1:${port}/session`);
  await once(socket, "open");
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id !== undefined) {
      const pending = commands.get(message.id);
      commands.delete(message.id);
      if (message.type === "error") pending?.reject(new Error(`${message.error}: ${message.message}`));
      else pending?.resolve(message.result);
    } else {
      if (message.method === "log.entryAdded" && message.params.level === "error") {
        report.consoleErrors.push(message.params.text);
      }
      if (message.method === "network.responseCompleted") {
        const { response } = message.params;
        const url = new URL(response.url);
        if (url.origin === fixtureURL || (url.hostname === "weibo.com" && response.mimeType?.includes("text/html"))) {
          report.requests.push({ url: `${url.origin}${url.pathname}`, status: response.status });
        }
      }
    }
  });
  const { capabilities } = await command("session.new", { capabilities: { alwaysMatch: {} } });
  report.browser = capabilities.browserVersion;
  firefoxPid = capabilities["moz:processID"];
  await command("session.subscribe", { events: ["log.entryAdded", "network.responseCompleted"] });
  const editor = await until(async () => {
    const tree = await command("browsingContext.getTree");
    return tree.contexts.find((context) => context.url.startsWith("moz-extension://") && context.url.includes("options.html"));
  }, "installed extension options page");
  extensionContext = editor.context;
  const extensionURL = new URL(editor.url);
  origin = `${extensionURL.protocol}//${extensionURL.host}`;
  await evaluate(extensionContext, 'location.hash = "tab=dynamic"; return true;');
  await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input[type="checkbox"]').length===5;`), "platform-first home");
  assert.equal(await evaluate(extensionContext, "return !!document.querySelector('textarea');"), false);
  assert.equal(await evaluate(extensionContext, `return !!document.querySelector('button[aria-label="'+chrome.i18n.getMessage("optionsOpenAccounts")+'"]');`), false);
  const removedRefresh = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({action:"PUPU_EXTENSION_REFRESH_ACCOUNT_INFOS"});`);
  assert.equal(removedRefresh.status, "error");
  assert.ok(removedRefresh.error.includes("已移除"));
  await evaluate(extensionContext, `await chrome.storage.local.set({refreshAccountsView:true}); return true;`);
  check("local account entry and legacy refresh action are removed");
  check("real Firefox loaded the unmodified extension");
  check("home shows only the five retained dynamic platforms and no editor");
  if (liveWeixin) {
    await click(extensionContext, `[...document.querySelectorAll('[role="tab"]')].find(el=>el.textContent.trim()==='文章')`);
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input[type="checkbox"]').length===9;`), "article platforms");
    await click(extensionContext, `
      [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
        .find(img=>img.alt===chrome.i18n.getMessage("platformWeixin"))
        .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
    `);
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-workflow-step="login"]');`), "WeChat login screen");
    await evaluate(extensionContext, `await chrome.tabs.create({url:'https://mp.weixin.qq.com/',active:true}); return true;`);
    console.log("WAITING_WEIXIN_LOGIN: 请在新打开的 Firefox 测试窗口中扫码登录公众号。");
    await until(() => evaluate(extensionContext, `
      return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('下一步：编辑发布')&&!b.disabled);
    `), "live WeChat login", 900_000);
    console.log("WEIXIN_LOGIN_VERIFIED");
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：编辑发布'))`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-publish-type="article"] [data-article-source-folder]');`), "article editor");
    await evaluate(extensionContext, `
      const root=document.querySelector('[data-publish-type="article"]');
      const md=new DataTransfer();
      const article=new File([${JSON.stringify(`# pupu Firefox 自动化测试草稿（可删除）\n\n这是一篇自动化测试草稿，不会公开发表。\n\n![测试图片](${fixtureURL}/image.png)`)}], 'test.md', {type:'text/markdown'});
      Object.defineProperty(article, 'webkitRelativePath', {value:'article/test.md'});
      md.items.add(article);
      const input=root.querySelector('[data-article-source-folder]');
      input.files=md.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      const bytes=Uint8Array.from(atob(${JSON.stringify(image.toString("base64"))}),ch=>ch.charCodeAt(0));
      const cover=new DataTransfer();cover.items.add(new File([bytes],'cover.png',{type:'image/png'}));
      const coverInput=root.querySelector('input[accept="image/*"]');
      coverInput.files=cover.files;coverInput.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] .md-preview')?.textContent.includes('这是一篇自动化测试草稿');`), "article preview");
    await click(extensionContext, buttonByMessage("optionsSyncArticle"));
    await until(() => evaluate(extensionContext, `return !!(await chrome.storage.local.get("pendingPublishData")).pendingPublishData;`), "article publish data");
    await evaluate(extensionContext, `await chrome.tabs.create({url:chrome.runtime.getURL("sidepanel.html"),active:true}); return true;`);
    panelContext = (await until(async () => {
      const tree = await command("browsingContext.getTree");
      return tree.contexts.find((context) => context.url === `${origin}/sidepanel.html`);
    }, "article confirmation")).context;
    await until(() => evaluate(panelContext, `return !!${buttonByMessage("optionsPublishConfirm")} && !${buttonByMessage("optionsPublishConfirm")}.disabled;`), "article confirmation ready");
    await click(panelContext, buttonByMessage("optionsPublishConfirm"));
    const groups = await until(async () => {
      const tasks = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});`);
      return tasks?.some(group=>group.tabs.some(item=>item.result?.status && item.result.status!=='pending')) && tasks;
    }, "live WeChat draft result", 120_000);
    const outcome = groups[0].tabs[0].result;
    if (outcome.status !== "filled") throw new Error(`公众号填充未完成：${outcome.status} ${outcome.error || ""}`);
    const edit = await until(async () => {
      const tree = await command("browsingContext.getTree");
      return tree.contexts.find(context => {
        const url = new URL(context.url);
        return url.hostname === "mp.weixin.qq.com" && url.pathname === "/cgi-bin/appmsg" && url.searchParams.get("action") === "edit";
      });
    }, "live WeChat draft editor", 60_000);
    const content = await until(() => evaluate(edit.context, `
      const body=[...document.querySelectorAll('[contenteditable=true]')].find(el=>el.textContent?.includes('这是一篇自动化测试草稿'));
      const cover=document.querySelector('.js_cover_preview_new');
      const style=cover && getComputedStyle(cover);
      if (!body || !document.body.innerText.includes('pupu Firefox 自动化测试草稿（可删除）')) return null;
      const image=[...body.querySelectorAll('img')].some(img=>img.complete&&img.naturalWidth>0);
      const hasCover=!!style&&style.display!=='none'&&style.backgroundImage.includes('mmbiz');
      return image && hasCover ? {text:true,image,cover:hasCover} : null;
    `), "live draft content and cover", 60_000);
    assert.deepEqual(content, { text: true, image: true, cover: true });
    check("real Firefox extension: login, article, image uploads and WeChat draft");
    report.success = true;
  } else if (process.argv.includes("--weixin")) {
    await evaluate(extensionContext, `
      const bg = await browser.runtime.getBackgroundPage();
      const originalFetch = bg.fetch.bind(bg);
      bg.fetch = async (input, init) => {
        if (String(input) !== 'https://mp.weixin.qq.com/') return originalFetch(input, init);
        const response = await originalFetch(${JSON.stringify(`${fixtureURL}/weixin-auth`)});
        return new bg.Response(await response.text(), {status:response.status});
      };
      chrome.webRequest.onBeforeRequest.addListener(details => {
        const url = new URL(details.url);
        if (url.hostname !== 'mp.weixin.qq.com') return;
        const paths = {'/':'/weixin-auth','/cgi-bin/filetransfer':'/weixin-upload',
          '/cgi-bin/cropimage':'/weixin-crop','/cgi-bin/operate_appmsg':'/weixin-create',
          '/cgi-bin/appmsg':'/weixin-editor'};
        if (paths[url.pathname]) return {redirectUrl:${JSON.stringify(fixtureURL)} + paths[url.pathname]};
      }, {urls:['https://mp.weixin.qq.com/*']}, ['blocking']);
      return true;
    `);
    await click(extensionContext, `[...document.querySelectorAll('[role="tab"]')].find(el=>el.textContent.trim()==='文章')`);
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input[type="checkbox"]').length===9;`), "nine article platforms");
    await click(extensionContext, `
      [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
        .find(img=>img.alt===chrome.i18n.getMessage("platformWeixin"))
        .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
    `);
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
    await until(() => evaluate(extensionContext, `
      const step=document.querySelector('[data-workflow-step="login"]');
      return step?.textContent.includes('等待登录') && [...step.querySelectorAll('button')].some(b=>b.textContent.includes('下一步：编辑发布')&&b.disabled);
    `), "WeChat anonymous login gate");
    weixinAuthenticated = true;
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('重新检查登录状态'))`);
    await until(() => evaluate(extensionContext, `return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('下一步：编辑发布')&&!b.disabled);`), "WeChat authenticated login");
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：编辑发布'))`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-publish-type="article"] [data-article-source-folder]');`), "article editor");
    await evaluate(extensionContext, `
      await chrome.storage.local.set({pupu_extra_config:JSON.stringify({
        ARTICLE_WEIXIN:{customInjectUrls:[${JSON.stringify(`${fixtureURL}/weixin-editor`)}]}
      })});
      const root=document.querySelector('[data-publish-type="article"]');
      const md=new DataTransfer();
      const article=new File([${JSON.stringify(`# Firefox WeChat test\n\nFixture body.\n\n![remote](${fixtureURL}/image.png)\n\nBetween images.\n\n![local](image/%E5%A2%A8%E6%B0%B4%E5%B1%8F%E9%98%85%E8%AF%BB%E5%99%A8/local.png)\n\n![expired](${fixtureURL}/missing-image.png)`)}], 'test.md', {type:'text/markdown'});
      Object.defineProperty(article, 'webkitRelativePath', {value:'article/test.md'});
      md.items.add(article);
      const input=root.querySelector('[data-article-source-folder]');
      input.files=md.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] .md-preview')?.textContent.includes('Fixture body.');`), "article preview");
    assert.equal(await evaluate(extensionContext, `return document.querySelectorAll('[data-publish-type="article"] input[type="file"]').length;`), 2, "only folder and cover inputs remain");
    await click(extensionContext, buttonByMessage("optionsSyncArticle"));
    await until(() => evaluate(extensionContext, `
      return [...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.textContent.includes(chrome.i18n.getMessage('articleCoverRequired')));
    `), "missing cover blocks syncing");
    assert.equal(await evaluate(extensionContext, `return !!(await chrome.storage.local.get("pendingPublishData")).pendingPublishData;`), false);
    await click(extensionContext, buttonByMessage("optionsOk"));
    const invalidArticle = await evaluate(extensionContext, `
      return await chrome.runtime.sendMessage({action:'PUPU_EXTENSION_PUBLISH_NOW',data:{
        platforms:[{name:'ARTICLE_WEIXIN'}],isAutoPublish:false,
        data:{title:'no cover',digest:'',htmlContent:'<p>body</p>',markdownContent:'body',cover:null}
      }});
    `);
    assert.equal(invalidArticle.ok, false);
    assert.equal(invalidArticle.error, await evaluate(extensionContext, `return chrome.i18n.getMessage('articleCoverRequired');`));
    const emptyBody = await evaluate(extensionContext, `
      return await chrome.runtime.sendMessage({action:'PUPU_EXTENSION_PUBLISH_NOW',data:{
        platforms:[{name:'ARTICLE_WEIXIN'}],isAutoPublish:false,
        data:{title:'empty body',digest:'',htmlContent:'<p> </p>',markdownContent:'',cover:{name:'cover',url:'blob:cover'}}
      }});
    `);
    assert.equal(emptyBody.ok, false);
    assert.equal(emptyBody.error, await evaluate(extensionContext, `return chrome.i18n.getMessage('articleBodyRequired');`));
    assert.equal(weixinFixture.uploads.length, 0);
    await evaluate(extensionContext, `
      const bytes=Uint8Array.from(atob(${JSON.stringify(image.toString("base64"))}),ch=>ch.charCodeAt(0));
      const cover=new DataTransfer();cover.items.add(new File([bytes],'cover.png',{type:'image/png'}));
      const input=document.querySelector('[data-publish-type="article"] input[accept="image/*"]');
      input.files=cover.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-publish-type="article"] [role="alert"]')?.textContent.includes('image/墨水屏阅读器/local.png');
    `), "missing local image warning");
    await until(() => evaluate(extensionContext, `
      const img = document.querySelector('[data-publish-type="article"] [data-article-preview] img[alt="remote"]');
      return img?.complete && img.naturalWidth > 0;
    `), "remote image preview");
    assert.equal(await evaluate(extensionContext, `
      return document.querySelector('[data-publish-type="article"]').textContent.includes(chrome.i18n.getMessage('articleImageLoadError'));
    `), false, "missing local files must not be reported as a network error");
    await until(() => evaluate(extensionContext, `
      const root=document.querySelector('[data-publish-type="article"]');
      return root.querySelectorAll('[data-article-broken-image]').length === 2 &&
        root.querySelector('[data-article-broken-image="1"]')?.textContent.includes('local') &&
        root.querySelector('[data-article-broken-image="2"]')?.textContent.includes('expired');
    `), "missing local and remote images marked in their preview positions");
    await click(extensionContext, buttonByMessage("optionsSyncArticle"));
    const unavailable = await until(() => evaluate(extensionContext, `
      return (await chrome.storage.local.get("pendingPublishData")).pendingPublishData;
    `), "article with unavailable images can proceed");
    assert.deepEqual(unavailable.data.data.unavailableImageIndexes, [1, 2]);
    assert.ok(unavailable.data.data.markdownContent.includes("![local]("));
    assert.ok(unavailable.data.data.markdownContent.includes("![expired]("));
    await evaluate(extensionContext, `await chrome.storage.local.remove("pendingPublishData"); return true;`);
    assert.equal(await evaluate(extensionContext, `
      const root=document.querySelector('[data-publish-type="article"]');
      return root.textContent.includes(chrome.i18n.getMessage('articleThemeNotice')) ||
        root.textContent.includes(chrome.i18n.getMessage('articleImagesHint'));
    `), false, "verbose template and image notices are removed");
    await evaluate(extensionContext, `
      const input=document.querySelector('[data-publish-type="article"] [data-article-source-folder]');
      window.originalFolderClick=input.click;
      input.click=()=>{window.reloadPickerOpened=true;};
      return true;
    `);
    await click(extensionContext, `document.querySelector('[data-article-reload]')`);
    assert.equal(await evaluate(extensionContext, `return window.reloadPickerOpened;`), true, "reload requests fresh folder permission");
    await evaluate(extensionContext, `
      const input=document.querySelector('[data-publish-type="article"] [data-article-source-folder]');
      input.click=window.originalFolderClick;
      const folder=new DataTransfer();
      const current=new File(['# Updated from disk\\n\\nReloaded article without broken images.'], 'test.md', {type:'text/markdown'});
      const other=new File(['# Unrelated'], 'other.md', {type:'text/markdown'});
      Object.defineProperty(current,'webkitRelativePath',{value:'workspace/article/test.md'});
      Object.defineProperty(other,'webkitRelativePath',{value:'workspace/article/other.md'});
      folder.items.add(other);folder.items.add(current);
      input.files=folder.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `
      const root=document.querySelector('[data-publish-type="article"]');
      return root.querySelector('[data-article-preview]')?.textContent.includes('Reloaded article without broken images.') &&
        !root.querySelector('[data-article-broken-image]') && !document.querySelector('[data-article-choice]');
    `), "reload from a parent folder reads changed content, clears stale failures and selects the current article automatically");
    await evaluate(extensionContext, `
      document.querySelector('[data-publish-type="article"] [data-article-source-folder]').click=()=>{};
      return true;
    `);
    await click(extensionContext, `document.querySelector('[data-article-reload]')`);
    await evaluate(extensionContext, `
      const input=document.querySelector('[data-publish-type="article"] [data-article-source-folder]');
      input.click=window.originalFolderClick;
      const folder=new DataTransfer();
      for (const dir of ['one','two']) {
        const file=new File(['# '+dir], 'test.md', {type:'text/markdown'});
        Object.defineProperty(file,'webkitRelativePath',{value:'workspace/'+dir+'/test.md'});
        folder.items.add(file);
      }
      input.files=folder.files;input.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-choice]').length === 2;`), "ambiguous reload offers articles instead of rejecting the folder");
    assert.equal(await evaluate(extensionContext, `
      return document.querySelector('[data-publish-type="article"] [data-article-preview]')?.textContent.includes('Reloaded article without broken images.');
    `), true, "ambiguous reload preserves the current content until a choice is made");
    await click(extensionContext, `[...document.querySelectorAll('[data-article-choice]')].find(el=>el.textContent.includes('workspace/two/test.md'))`);
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] [data-article-preview]')?.textContent.includes('two');`), "explicit choice resolves ambiguous reload");
    await evaluate(extensionContext, `
      const empty = new DataTransfer();
      empty.items.add(new File(['no markdown'], 'notes.txt', {type:'text/plain'}));
      const input = document.querySelector('[data-publish-type="article"] [data-article-source-folder]');
      input.files = empty.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `
      return [...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.textContent.includes(chrome.i18n.getMessage('articleFolderNoMarkdown')));
    `), "folder without Markdown warning");
    await click(extensionContext, buttonByMessage("optionsOk"));
    await evaluate(extensionContext, `
      const bytes=Uint8Array.from(atob(${JSON.stringify(image.toString("base64"))}),ch=>ch.charCodeAt(0));
      const images = new DataTransfer();
      const correct = new File([bytes], 'local.png', {type:'image/png'});
      const other = new File([bytes, 'other'], 'local.png', {type:'image/png'});
      Object.defineProperty(correct, 'webkitRelativePath', {value:'article/image/墨水屏阅读器/local.png'});
      Object.defineProperty(other, 'webkitRelativePath', {value:'article/other/local.png'});
      images.items.add(other);
      images.items.add(correct);
      const first = new File([${JSON.stringify(`# Firefox WeChat test\n\nFixture body.\n\n## Styled heading\n\n> Styled quote\n\n- Styled list\n\n\`\`\`js\nconst value = 42;\n\`\`\`\n\n![remote](${fixtureURL}/image.png)\n\nBetween images.\n\n![local](../image/%E5%A2%A8%E6%B0%B4%E5%B1%8F%E9%98%85%E8%AF%BB%E5%99%A8/local.png)`)}], 'test.md', {type:'text/markdown'});
      const second = new File(['# Other article\\n\\n![shared](../image/墨水屏阅读器/local.png)'], 'other.md', {type:'text/markdown'});
      Object.defineProperty(first, 'webkitRelativePath', {value:'article/posts/test.md'});
      Object.defineProperty(second, 'webkitRelativePath', {value:'article/posts/other.md'});
      for (let i=0;i<30;i++) {
        const filler=new File(['# Filler'], 'filler'+i+'.md', {type:'text/markdown'});
        Object.defineProperty(filler,'webkitRelativePath',{value:'article/posts/filler'+i+'.md'});
        images.items.add(filler);
      }
      images.items.add(second);
      images.items.add(first);
      const input = document.querySelector('[data-publish-type="article"] [data-article-source-folder]');
      if (!input.webkitdirectory) throw new Error('Firefox directory picker is unavailable');
      input.files = images.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-choice]').length === 15;`), "first Markdown page");
    await click(extensionContext, buttonByMessage("articleFolderNextPage"));
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-choice]').length === 15 && document.querySelector('[data-article-choice]')?.textContent.includes('filler15.md');`), "second Markdown page");
    await click(extensionContext, `[...document.querySelectorAll('[data-article-choice]')].find(b=>b.textContent.includes('filler29.md'))`);
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] .md-preview')?.textContent.includes('Filler');`), "article near end of page selected");
    await click(extensionContext, buttonByMessage("articleFolderSwitchMarkdown"));
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-article-choice][aria-current="true"]')?.textContent.includes('filler29.md');`), "switch returns to second page");
    assert.equal(await evaluate(extensionContext, `const el=document.querySelector('[data-article-choice][aria-current="true"]');const box=el.closest('.overflow-y-auto').getBoundingClientRect();const rect=el.getBoundingClientRect();return rect.top>=box.top && rect.bottom<=box.bottom;`), true, "current article is scrolled into view");
    await click(extensionContext, buttonByMessage("articleFolderNextPage"));
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-choice]').length === 2;`), "last Markdown page");
    await click(extensionContext, `[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('article/posts/other.md'))`);
    await until(() => evaluate(extensionContext, `
      const img = document.querySelector('[data-publish-type="article"] [data-article-preview] img[alt="shared"]');
      return img?.complete && img.naturalWidth > 0;
    `), "shared image in second article");
    await click(extensionContext, buttonByMessage("articleFolderSwitchMarkdown"));
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-article-choice][aria-current="true"]')?.textContent.includes('article/posts/other.md') && document.querySelectorAll('[data-article-choice]').length === 2;`), "switch opens current article page");
    assert.equal(await evaluate(extensionContext, `const el=document.querySelector('[data-article-choice][aria-current="true"]');const box=el.closest('.overflow-y-auto').getBoundingClientRect();const rect=el.getBoundingClientRect();return rect.top>=box.top && rect.bottom<=box.bottom;`), true, "current article is visible");
    await click(extensionContext, `[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.includes('article/posts/test.md'))`);
    await until(() => evaluate(extensionContext, `
      const imgs = [...document.querySelectorAll('[data-publish-type="article"] [data-article-preview] img')];
      return imgs.length === 2 && imgs.every(img => img.complete && img.naturalWidth > 0) &&
        imgs[1].getAttribute('src').startsWith('blob:');
    `), "remote and local image previews");
    const standaloneFormatting = await evaluate(extensionContext, `
      const source=document.querySelector('[data-publish-type="article"] [data-article-preview]');
      const frame=document.createElement('iframe');
      frame.style.cssText='position:fixed;left:-10000px;top:0;width:393px;height:852px';
      const loaded=new Promise(resolve=>frame.onload=resolve);
      frame.src='about:blank';document.body.append(frame);await loaded;
      try {
        frame.contentDocument.body.innerHTML=source.innerHTML;
        const properties=['fontSize','fontWeight','lineHeight','color','backgroundColor'];
        return ['h1','h2','blockquote','ul','pre','code'].map(selector=>{
          const before=getComputedStyle(source.querySelector(selector));
          const after=frame.contentWindow.getComputedStyle(frame.contentDocument.querySelector(selector));
          return {selector,before:properties.map(key=>before[key]),after:properties.map(key=>after[key])};
        });
      } finally {frame.remove();}
    `);
    for (const {selector,before,after} of standaloneFormatting) {
      for (let index=0;index<before.length;index++) {
        if (/px$/.test(before[index]) && /px$/.test(after[index])) {
          assert.ok(Math.abs(Number.parseFloat(after[index])-Number.parseFloat(before[index]))<0.05,
            `${selector} original sizing must work without plugin CSS: ${before[index]} vs ${after[index]}`);
        } else {
          assert.equal(after[index],before[index],`${selector} original formatting must work without plugin CSS`);
        }
      }
    }
    const previousCover = await evaluate(extensionContext, `return document.querySelector('[data-article-cover] img').src;`);
    await click(extensionContext, buttonByMessage("articleCoverChoose"));
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-cover-choice]').length === 2;`), "article cover choices");
    const originalLocal = await evaluate(extensionContext, `return document.querySelector('[data-article-cover-choice="1"] img').src;`);
    await evaluate(extensionContext, `
      window.testOriginalFetch=window.fetch;
      window.fetch=(input,init)=>String(input)===${JSON.stringify(`${fixtureURL}/image.png`)}
        ? Promise.reject(new Error('fixture image unavailable')) : window.testOriginalFetch(input,init);
      return true;
    `);
    await click(extensionContext, `document.querySelector('[data-article-cover-choice="0"]')`);
    await until(() => evaluate(extensionContext, `
      return [...document.querySelectorAll('[role="dialog"] [role="alert"]')].some(el=>el.textContent.includes(chrome.i18n.getMessage('articleCoverReadError')));
    `), "unreadable cover reports an error");
    assert.equal(await evaluate(extensionContext, `return document.querySelector('[data-article-cover] img').src;`), previousCover, "failed selection preserves the cover");
    await evaluate(extensionContext, `window.fetch=window.testOriginalFetch; delete window.testOriginalFetch; return true;`);
    await click(extensionContext, `document.querySelector('[data-article-cover-choice="0"]')`);
    await until(() => evaluate(extensionContext, `const img=document.querySelector('[data-article-cover] img');return img && img.src!==${JSON.stringify(previousCover)} && img.complete && img.naturalWidth>0;`), "remote article image selected as cover");
    const remoteCover = await evaluate(extensionContext, `return document.querySelector('[data-article-cover] img').src;`);
    await click(extensionContext, buttonByMessage("articleCoverChoose"));
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-article-cover-choice]').length === 2;`), "article cover choices reopened");
    await click(extensionContext, `document.querySelector('[data-article-cover-choice="1"]')`);
    await until(() => evaluate(extensionContext, `const img=document.querySelector('[data-article-cover] img');return img && img.src!==${JSON.stringify(remoteCover)} && img.src!==${JSON.stringify(originalLocal)} && img.complete && img.naturalWidth>0;`), "local article image copied as cover");
    await click(extensionContext, `document.querySelector('[data-publish-type="article"] [data-article-theme]')`);
    await until(() => evaluate(extensionContext, `
      return document.querySelectorAll('[data-theme-choice]').length === 9 &&
        !!document.querySelector('[data-theme-sample="original"] [data-article-preview]');
    `), "theme list and phone preview");
    const layout = await evaluate(extensionContext, `
      const dialog=document.querySelector('[data-theme-sample]').closest('[role="dialog"]');
      const list=dialog.querySelector('.article-theme-list').getBoundingClientRect();
      const phone=dialog.querySelector('.article-phone').getBoundingClientRect();
      const body=dialog.querySelector('.article-theme-picker').closest('.overflow-y-auto').getBoundingClientRect();
      return {phoneCount:dialog.querySelectorAll('.article-phone').length, listRight:list.right, phoneLeft:phone.left,
        phoneTop:phone.top, phoneBottom:phone.bottom, bodyTop:body.top, bodyBottom:body.bottom};
    `);
    assert.equal(layout.phoneCount, 1, "theme picker must have exactly one phone");
    assert.ok(layout.listRight <= layout.phoneLeft, "theme names must be left of the phone");
    assert.ok(layout.phoneTop >= layout.bodyTop && layout.phoneBottom <= layout.bodyBottom, "entire phone must fit in the dialog");
    const themeWindow = await evaluate(extensionContext, `return await chrome.windows.getCurrent();`);
    await evaluate(extensionContext, `await chrome.windows.update(${themeWindow.id}, {width:390,height:844}); return true;`);
    await until(() => evaluate(extensionContext, `
      const stage=document.querySelector('[data-theme-sample] .article-phone-stage');
      const phone=stage?.querySelector('.article-phone');
      return window.innerWidth <= 500 && phone && phone.getBoundingClientRect().width <= stage.getBoundingClientRect().width - 15;
    `), "theme phone fits narrow layout");
    await evaluate(extensionContext, `await chrome.windows.update(${themeWindow.id}, {width:${themeWindow.width},height:${themeWindow.height}}); return true;`);
    await until(() => evaluate(extensionContext, `return window.innerWidth > 500;`), "restore theme picker window");
    for (const theme of ["default", "orangeheart", "rainbow", "lapis", "pie", "maize", "purple", "phycat"]) {
      await click(extensionContext, `document.querySelector('[data-theme-choice="${theme}"]')`);
      await until(() => evaluate(extensionContext, `
        return document.querySelector('[data-theme-choice="${theme}"]')?.getAttribute('aria-pressed')==='true' &&
          !!document.querySelector('[data-theme-sample="${theme}"] [data-article-preview] p');
      `), `${theme} phone preview`);
      const color = await evaluate(extensionContext, `
        const paragraph = document.querySelector('[data-theme-sample="${theme}"] [data-article-preview] p');
        return getComputedStyle(paragraph).color;
      `);
      const channels = color.match(/\d+/g).slice(0, 3).map(Number);
      const luminance = channels.map(value => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      assert.ok(1.05 / (luminance + 0.05) >= 4.5, `${theme} body text contrast: ${color}`);
    }
    await click(extensionContext, `document.querySelector('[data-theme-choice="orangeheart"]')`);
    await until(() => evaluate(extensionContext, `
      const image = document.querySelector('[data-theme-sample="orangeheart"] img');
      return document.querySelector('[data-theme-choice="orangeheart"]')?.getAttribute('aria-pressed')==='true' &&
        image?.complete && image.naturalWidth > 0;
    `), "template sample image");
    const sample = await evaluate(extensionContext, `
      const sample = document.querySelector('[data-theme-sample="orangeheart"]');
      const images = [...sample.querySelectorAll('img')];
      return {headings:[1,2,3,4,5,6].every(n=>!!sample.querySelector('h'+n)), quote:!!sample.querySelector('blockquote'),
        list:!!sample.querySelector('ul') && !!sample.querySelector('ol'), code:!!sample.querySelector('pre code'),
        table:!!sample.querySelector('table'), imagesLoaded:images.length === 3 && images.every(image=>image.complete && image.naturalWidth > 0)};
    `);
    assert.ok(sample.headings && sample.quote && sample.list && sample.code && sample.table && sample.imagesLoaded, JSON.stringify(sample));
    const publisherGroups = {
      editorial: ["editorial-ink","editorial-report","editorial-brief","editorial-focus","editorial-column","editorial-letterpress"],
      magazine: ["magazine-cover","magazine-serif","magazine-mono","magazine-arts","magazine-gallery","magazine-minimal"],
      literary: ["literary-paper","literary-forest","literary-dusk","literary-letter","literary-poetry"],
      lifestyle: ["lifestyle-sage","lifestyle-tea","lifestyle-travel","lifestyle-food","lifestyle-postcard"],
      brand: ["brand-cobalt","brand-graphite","brand-jade","brand-rose","brand-studio"],
      knowledge: ["knowledge-blue","knowledge-ochre","knowledge-teal","knowledge-study","knowledge-flashcards"],
      notebook: ["notebook-grid","notebook-dots","notebook-margin","notebook-blueprint","notebook-cream","notebook-memo"],
      comics: ["comic-seamless","comic-panel","comic-bubble","comic-storyboard","comic-pastel","comic-bold"],
    };
    assert.equal(await evaluate(extensionContext, `return document.querySelectorAll('[data-theme-group]').length;`), 9);
    for (const [group, themes] of Object.entries(publisherGroups)) {
      await click(extensionContext, `document.querySelector('[data-theme-group="${group}"]')`);
      await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-theme-choice]').length === ${themes.length};`), `${group} category`);
      for (const theme of themes) {
        await click(extensionContext, `document.querySelector('[data-theme-choice="${theme}"]')`);
        await until(() => evaluate(extensionContext, `
          const sample=document.querySelector('[data-theme-sample="${theme}"] [data-article-preview]');
          return !!sample?.querySelector('h2[style]') && !${buttonByMessage("articleThemeApply")}.disabled;
        `), `${theme} editorial preview`);
        const typography = await evaluate(extensionContext, `
          const root=document.querySelector('[data-theme-sample="${theme}"] [data-article-preview]');
          const style=getComputedStyle(root.querySelector('p'));
          return {size:parseFloat(style.fontSize),lineHeight:parseFloat(style.lineHeight),count:root.querySelectorAll('h2').length};
        `);
        assert.ok(typography.size>=16 && typography.size<=18.05, `${theme}: ${JSON.stringify(typography)}`);
        assert.ok(typography.lineHeight/typography.size>=1.8);
        assert.ok(typography.count>=3);
      }
    }
    await click(extensionContext, `document.querySelector('[data-theme-choice="comic-bubble"]')`);
    await until(() => evaluate(extensionContext, `
      const sample=document.querySelector('[data-theme-sample="comic-bubble"]');
      const images=[...sample.querySelectorAll('img')];
      return images.length===5 && images.every(image=>image.complete && image.naturalWidth>0);
    `), "original comic specimen panels are visible");
    await until(() => evaluate(extensionContext, `return getComputedStyle(document.querySelector('[data-theme-choice="comic-bubble"]')).backgroundColor==='rgb(0, 111, 238)';`), "comic selection transition complete");
    const comicScreenshot = await command("browsingContext.captureScreenshot", {context:extensionContext});
    await writeFile(resolve(output, "article-comic-gallery.png"), Buffer.from(comicScreenshot.data,"base64"));
    await click(extensionContext, `document.querySelector('[data-theme-group="notebook"]')`);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-theme-sample="notebook-grid"] [data-article-preview]')?.firstElementChild?.style.backgroundImage.includes('linear-gradient');
    `), "recommended notebook grid");
    for (const [field,value] of [["pattern","dots"],["color","ivory"],["spacing","32"]]) {
      await evaluate(extensionContext, `
        const select=document.querySelector('[data-article-background-${field}]');
        select.value=${JSON.stringify(value)};
        select.dispatchEvent(new Event('change',{bubbles:true}));
        return true;
      `);
    }
    await until(() => evaluate(extensionContext, `
      const style=document.querySelector('[data-theme-sample="notebook-grid"] [data-article-preview]')?.firstElementChild?.style;
      return style?.backgroundImage.includes('radial-gradient') && style.backgroundSize==='32px 32px' && style.backgroundColor==='rgb(251, 247, 237)';
    `), "custom dots, paper color and spacing");
    await click(extensionContext, `document.querySelector('.article-paper-strength input')`);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-theme-sample="notebook-grid"] [data-article-preview]')?.firstElementChild?.style.backgroundImage.includes('0.18');
    `), "stronger dot pattern");
    await evaluate(extensionContext, `document.querySelector('.article-paper-controls').scrollIntoView({block:'nearest'}); return true;`);
    assert.equal(await evaluate(extensionContext, `const list=document.querySelector('.article-theme-list'); return list.scrollWidth<=list.clientWidth;`), true, "background controls must wrap without horizontal scrolling");
    const paperScreenshot = await command("browsingContext.captureScreenshot", {context:extensionContext});
    await writeFile(resolve(output, "article-paper-gallery.png"), Buffer.from(paperScreenshot.data,"base64"));
    await click(extensionContext, `document.querySelector('[data-theme-group="magazine"]')`);
    await click(extensionContext, `document.querySelector('[data-theme-choice="magazine-cover"]')`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-theme-sample="magazine-cover"] h2 span');`), "numbered magazine preview");
    assert.equal(await evaluate(extensionContext, `return document.querySelector('[data-theme-sample="magazine-cover"] [data-article-preview]').firstElementChild.style.backgroundImage.includes('radial-gradient');`), true, "custom background survives theme changes");
    await click(extensionContext, `document.querySelector('[data-article-background-reset]')`);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-article-background-pattern]').value==='none' &&
        !document.querySelector('[data-theme-sample="magazine-cover"] [data-article-preview]')?.firstElementChild?.style.backgroundImage &&
        !${buttonByMessage("articleThemeApply")}.disabled;
    `), "reset follows the current theme recommendation");
    await until(() => evaluate(extensionContext, `return getComputedStyle(document.querySelector('[data-theme-group="magazine"]')).backgroundColor === 'rgb(219, 234, 254)';`), "selected category transition complete");
    const galleryScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
    await writeFile(resolve(output, "article-theme-gallery.png"), Buffer.from(galleryScreenshot.data, "base64"));
    await evaluate(extensionContext, `
      document.querySelector('[data-theme-group="magazine"]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.activeElement?.dataset.themeGroup === 'notebook' && document.querySelector('[data-theme-group="notebook"]').getAttribute('aria-selected') === 'true';`), "vertical tabs support keyboard navigation");
    const galleryWindow = await evaluate(extensionContext, `return await chrome.windows.getCurrent();`);
    await evaluate(extensionContext, `await chrome.windows.update(${galleryWindow.id},{width:520,height:900}); return true;`);
    await until(() => evaluate(extensionContext, `return window.innerWidth<=640;`), "Firefox window reaches the narrow layout");
    await until(() => evaluate(extensionContext, `
      const dialog=document.querySelector('[role="dialog"]');
      const phone=dialog?.querySelector('.article-phone')?.getBoundingClientRect();
      const stage=dialog?.querySelector('.article-phone-stage')?.getBoundingClientRect();
      const footer=dialog?.lastElementChild?.getBoundingClientRect();
      return phone && stage && footer && dialog.scrollWidth<=dialog.clientWidth &&
        phone.width<=stage.width-15 && phone.bottom<=footer.top;
    `), "narrow theme dialog keeps the phone above its footer without horizontal overflow");
    await evaluate(extensionContext, `await chrome.windows.update(${galleryWindow.id},{width:${galleryWindow.width},height:${galleryWindow.height}}); return true;`);
    await click(extensionContext, buttonByMessage("optionsCancel"));
    assert.equal(await evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] [data-article-theme]').textContent.includes(chrome.i18n.getMessage('articleThemeName_original'));`), true, "cancel must not apply the preview");
    assert.equal(await evaluate(extensionContext, `return !!document.querySelector('[data-publish-type="article"] [data-article-preview]').firstElementChild.style.backgroundImage;`), false, "cancel must not apply the background");
    await click(extensionContext, `document.querySelector('[data-publish-type="article"] [data-article-theme]')`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-theme-choice="orangeheart"]');`), "theme picker reopened");
    await click(extensionContext, `document.querySelector('[data-theme-group="comics"]')`);
    await click(extensionContext, `document.querySelector('[data-theme-choice="comic-panel"]')`);
    await evaluate(extensionContext, `
      const select=document.querySelector('[data-article-background-pattern]');
      select.value='grid'; select.dispatchEvent(new Event('change',{bubbles:true})); return true;
    `);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-theme-sample="comic-panel"] [data-article-preview]')?.firstElementChild?.style.backgroundImage.includes('linear-gradient') &&
        !${buttonByMessage("articleThemeApply")}.disabled;
    `), "chosen theme ready to apply");
    await click(extensionContext, buttonByMessage("articleThemeApply"));
    await click(extensionContext, `document.querySelector('[data-publish-type="article"] [data-article-theme]')`);
    await until(() => evaluate(extensionContext, `
      return document.querySelector('[data-theme-group="comics"]')?.getAttribute('aria-selected')==='true' &&
        document.querySelector('[data-theme-choice="comic-panel"]')?.getAttribute('aria-pressed')==='true' &&
        document.querySelector('[data-article-background-pattern]').value==='grid';
    `), "reopening the picker locates the selected category and theme");
    await click(extensionContext, buttonByMessage("optionsCancel"));
    const preview = await until(() => evaluate(extensionContext, `
      const preview = document.querySelector('[data-publish-type="article"] [data-article-preview]');
      if (!preview?.querySelector('h1[style]')) return null;
      const copy=preview.cloneNode(true);
      for (const img of copy.querySelectorAll('[data-article-image-index]')) {
        img.removeAttribute('data-article-image-index');
        img.removeAttribute('loading');
      }
      return copy.innerHTML;
    `), "themed article preview");
    const phone = await evaluate(extensionContext, `
      const root = document.querySelector('[data-publish-type="article"]');
      const content = root.querySelector('[data-article-preview]');
      const screen = root.querySelector('.article-phone-screen');
      const paragraph = content.querySelector('p');
      return {color:getComputedStyle(paragraph).color, background:getComputedStyle(screen).backgroundColor,
        width:getComputedStyle(screen).width, height:getComputedStyle(screen).height};
    `);
    assert.equal(phone.color, "rgb(71, 85, 105)", "dark mode must keep the editorial lead readable on a white screen");
    assert.equal(phone.background, "rgb(255, 255, 255)");
    assert.ok(Math.abs(Number.parseFloat(phone.width) - 393) < 0.1);
    assert.ok(Math.abs(Number.parseFloat(phone.height) - 852) < 0.1);
    await evaluate(extensionContext, `
      document.querySelector('.article-phone-stage').style.width = '180px';
      return true;
    `);
    await until(() => evaluate(extensionContext, `
      const stage = document.querySelector('.article-phone-stage').getBoundingClientRect();
      const phone = document.querySelector('.article-phone').getBoundingClientRect();
      return phone.width <= stage.width - 15;
    `), "phone fits narrow containers");
    const narrowPhoneWidth = await evaluate(extensionContext, `
      return document.querySelector('.article-phone').getBoundingClientRect().width;
    `);
    await evaluate(extensionContext, `document.querySelector('.article-phone-stage').style.width = ''; return true;`);
    await until(() => evaluate(extensionContext, `
      const stage = document.querySelector('.article-phone-stage').getBoundingClientRect();
      const phone = document.querySelector('.article-phone').getBoundingClientRect();
      return phone.width > ${narrowPhoneWidth} && phone.width <= stage.width - 15;
    `), "phone resizes after container expansion");
    await evaluate(extensionContext, `document.querySelector('.article-phone').scrollIntoView({block:'center'}); return true;`);
    const phoneScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
    await writeFile(resolve(output, "article-phone-preview.png"), Buffer.from(phoneScreenshot.data, "base64"));
    await click(extensionContext, buttonByMessage("optionsSyncArticle"));
    const pending = await until(() => evaluate(extensionContext, `return (await chrome.storage.local.get("pendingPublishData")).pendingPublishData;`), "article publish data");
    assert.equal(pending.data.data.title, "Firefox WeChat test");
    assert.equal(pending.data.data.htmlContent, preview, "preview and published HTML must match");
    assert.ok(pending.data.data.markdownContent.includes("Fixture body."));
    assert.equal(pending.data.data.images.length, 1, "unreferenced folder images must not be sent");
    assert.ok(pending.data.data.cover.url.startsWith(`blob:${origin}/`));
    await evaluate(extensionContext, `await chrome.tabs.create({url:chrome.runtime.getURL("sidepanel.html")}); return true;`);
    panelContext = (await until(async () => {
      const tree = await command("browsingContext.getTree");
      return tree.contexts.find((context) => context.url === `${origin}/sidepanel.html`);
    }, "article confirmation")).context;
    await until(() => evaluate(panelContext, `return !!${buttonByMessage("optionsPublishConfirm")} && !${buttonByMessage("optionsPublishConfirm")}.disabled;`), "article confirmation ready");
    const broken = structuredClone(pending);
    const missingURL = `${fixtureURL}/missing-image.png`;
    broken.data.data.htmlContent += `<p><img src="${missingURL}" alt="expired"></p>`;
    broken.data.data.markdownContent += `\n\n![expired](${missingURL})`;
    broken.data.data.imageSources.push(missingURL);
    await evaluate(extensionContext, `await chrome.storage.local.set({pendingPublishData:${JSON.stringify(broken)}}); return true;`);
    await click(panelContext, buttonByMessage("optionsPublishConfirm"));
    const groups = await until(async () => {
      const tasks = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});`);
      return tasks?.some(group=>group.tabs.some(item=>item.result?.status && item.result.status!=='pending')) && tasks;
    }, "WeChat draft result", 65_000);
    assert.equal(groups[0].tabs[0].result.status, "filled", JSON.stringify(groups[0].tabs[0].result));
    assert.equal(weixinFixture.uploads.length, 3);
    assert.ok(weixinFixture.uploads.every(upload=>upload.hash===imageHash));
    assert.equal(weixinFixture.crops.length, 1);
    assert.equal(weixinFixture.crops[0].count, "3");
    assert.equal(weixinFixture.drafts.length, 1);
    assert.equal(weixinFixture.drafts[0].title, "Firefox WeChat test");
    assert.ok(weixinFixture.drafts[0].content.includes("Fixture body."));
    assert.match(weixinFixture.drafts[0].content, /<h1[^>]*style=/);
    assert.ok(weixinFixture.drafts[0].content.includes("linear-gradient("), "paper grid must survive in the WeChat HTML request");
    assert.ok(weixinFixture.drafts[0].content.includes("box-shadow:"), "comic panel frames must survive in the WeChat HTML request");
    const styleTransfer = await evaluate(extensionContext, `
      const before=new DOMParser().parseFromString(${JSON.stringify(preview)},'text/html');
      const after=new DOMParser().parseFromString(${JSON.stringify(weixinFixture.drafts[0].content)},'text/html');
      const selectors=['h1','h2','blockquote','ul','li','pre','code'];
      return selectors.map(selector=>{
        const source=before.querySelector(selector);
        const target=after.querySelector(selector);
        return {selector,source:source?.getAttribute('style'),target:target?.getAttribute('style')};
      });
    `);
    for (const {selector, source, target} of styleTransfer) {
      if (selector !== "li") assert.ok(source, `${selector} must have inline preview formatting`);
      assert.equal(target, source, `${selector} formatting must survive in the WeChat HTML request`);
    }
    assert.ok(weixinFixture.drafts[0].content.includes(`${fixtureURL}/image.png`));
    assert.ok(!weixinFixture.drafts[0].content.includes("missing-image.png"), "expired image is skipped in the draft");
    await until(() => evaluate(panelContext, `
      return document.body.textContent.includes('missing-image.png') && document.body.textContent.includes('HTTP 404');
    `), "skipped image is reported after publishing");
    assert.match(weixinFixture.drafts[0].content, /alt="remote"[\s\S]*Between images\.[\s\S]*alt="local"/);
    assert.equal(weixinFixture.drafts[0].cover, `${fixtureURL}/image.png`);
    weixinUploadFailure = true;
    const failed = await evaluate(extensionContext, `
      return await chrome.runtime.sendMessage({action:'PUPU_EXTENSION_PUBLISH_NOW',
        data:{...${JSON.stringify(pending.data)},platforms:[{name:'ARTICLE_WEIXIN',injectUrl:${JSON.stringify(`${fixtureURL}/weixin-editor`)}}]}});
    `);
    assert.equal(failed.ok, true);
    const failedGroups = await until(async () => {
      const tasks = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});`);
      return tasks?.find(group => group.tabs.some(item => item.result?.status === 'failed'));
    }, "WeChat failed upload result", 65_000);
    assert.ok(failedGroups.tabs[0].result.error.includes("图片上传失败"), JSON.stringify(failedGroups.tabs[0].result));
    assert.equal(weixinFixture.drafts.length, 1, "failed body upload must not create an incomplete draft");
    weixinAuthenticated = false;
    const expired = await evaluate(extensionContext, `
      return await chrome.runtime.sendMessage({action:'PUPU_EXTENSION_PUBLISH_NOW',data:{
        platforms:[{name:'ARTICLE_WEIXIN'}],isAutoPublish:false,
        data:{title:'must not create',digest:'',htmlContent:'',markdownContent:'',cover:null}
      }});
    `);
    assert.equal(expired.ok, false);
    assert.ok(expired.error.includes("登录已失效"));
    assert.equal(weixinFixture.drafts.length, 1);
    weixinAuthenticated = true;
    weixinUploadFailure = false;
    const restored = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({action:'PUPU_PUBLISH_WORKFLOW',operation:'configure'});`);
    assert.equal(restored.workflow.configured, true);
    const retryTabId = groups[0].tabs[0].tab.id;
    const editorBlobs = [...new Set(JSON.stringify(pending.data).match(/blob:moz-extension:\/\/[a-f\d-]+\/[a-f\d-]+/gi) || [])];
    assert.ok(editorBlobs.length, "the fixture must exercise editor media");
    await evaluate(extensionContext, `
      for (const url of ${JSON.stringify(editorBlobs)}) URL.revokeObjectURL(url);
      return true;
    `);
    const retry = await evaluate(extensionContext, `
      return await chrome.runtime.sendMessage({type:'PUPU_EXTENSION_REQUEST_PUBLISH_RELOAD',data:{tabId:${retryTabId}}});
    `);
    assert.equal(retry.ok, true, `retry after source media expires: ${JSON.stringify(retry)}`);
    assert.equal(weixinFixture.drafts.length, 2, "retry must recreate a complete draft after source media expires");
    assert.equal(weixinFixture.drafts[1].title, "Firefox WeChat test");
    assert.ok(weixinFixture.uploads.slice(-3).every(upload=>upload.hash===imageHash));
    assert.ok(groups[0].mediaUrls.length > 0 && groups[0].mediaUrls.every(url=>!editorBlobs.includes(url)));
    await evaluate(extensionContext, `
      await chrome.runtime.sendMessage({type:'PUPU_EXTENSION_TABS_MANAGER_REMOVE_TASK',data:{tabId:${retryTabId}}});
      return true;
    `);
    assert.equal(await evaluate(extensionContext, `
      try { await fetch(${JSON.stringify(groups[0].mediaUrls[0])}); return true; } catch { return false; }
    `), false, "retained media is released when the task is removed");
    check("WeChat Firefox login, editor, cover and body uploads, crop, draft, upload failure and expired-session gate");
    report.success = true;
  } else {
  await evaluate(extensionContext, `
    await chrome.storage.local.set({publishWorkflow:{type:"VIDEO",platformNames:["VIDEO_BAIJIAHAO"],
      configured:true,revision:"old-video-selection"}});
    return true;
  `);
  await evaluate(extensionContext, `document.querySelector('[role="tab"][aria-selected="true"]').focus(); return true;`);
  await command("input.performActions", {
    context: extensionContext,
    actions: [{ type: "key", id: "keyboard", actions: [{ type: "keyDown", value: "\uE014" }, { type: "keyUp", value: "\uE014" }] }],
  });
  await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input[type="checkbox"]').length===9;`), "nine video platforms");
  const videoPlatforms = await evaluate(extensionContext, `
    return [...document.querySelectorAll('[data-workflow-step="platforms"] .grid span.text-sm.font-medium')]
      .map(el=>el.textContent.trim()).sort();
  `);
  const expectedVideoPlatforms = await evaluate(extensionContext, `
    return ["platformDouyin","platformTiktok","platformKuaishou","platformBilibili","platformRednote",
      "platformZhihu","platformWeibo","platformYoutube","platformWeiXinVideo"]
      .map(key=>chrome.i18n.getMessage(key)).sort();
  `);
  assert.deepEqual(videoPlatforms, expectedVideoPlatforms);
  assert.equal(await evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input:checked').length;`), 0);
  const removedVideo = await evaluate(extensionContext, `
    return await chrome.runtime.sendMessage({action:"PUPU_PUBLISH_WORKFLOW",operation:"select",
      type:"VIDEO",names:["VIDEO_BAIJIAHAO"]});
  `);
  assert.equal(removedVideo.ok, false);
  assert.ok(removedVideo.error.includes("不可用"));
  check("video selection shows exactly nine platforms and rejects stale removed choices");
  if (process.argv.includes("--check-live-bili")) {
    await click(extensionContext, `
      [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
        .find(img=>img.alt===chrome.i18n.getMessage("platformBilibili"))
        .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
    `);
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
    report.liveBilibiliQr = await until(() => evaluate(extensionContext, `
      const card=document.querySelector('[data-workflow-step="login"]');
      if(!card)return null;
      const image=!!card.querySelector('svg[aria-label="'+chrome.i18n.getMessage("platformBilibili")+'官方登录二维码"]');
      const text=card.innerText;
      if(image)return {imageLoaded:true,published:false};
      const notice=card.querySelector('[data-qr-status]')?.innerText;
      if(text.includes("二维码暂不可用")&&notice)return {imageLoaded:false,message:notice,published:false};
      return null;
    `), "live Bilibili QR result", 40_000);
    if (report.liveBilibiliQr.imageLoaded) {
      await delay(5000);
      report.liveBilibiliQr.polling = await evaluate(extensionContext, `
        const card=document.querySelector('[data-workflow-step="login"]');
        return !!card?.querySelector('svg[aria-label="'+chrome.i18n.getMessage("platformBilibili")+'官方登录二维码"]')
          && card.innerText.includes('扫码，并在手机上确认登录');
      `);
    }
    console.log("LIVE_BILIBILI_QR", JSON.stringify(report.liveBilibiliQr));
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('返回选择平台'))`);
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-workflow-step="platforms"]');`), "return from live Bilibili");
    await click(extensionContext, `
      [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
        .find(img=>img.alt===chrome.i18n.getMessage("platformBilibili"))
        .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
    `);
  }
  await evaluate(extensionContext, `
    chrome.webRequest.onBeforeRequest.addListener(details=>{
      if(details.tabId!==-1)return;
      const url=new URL(details.url);
      if(url.hostname==='api.bilibili.com'&&url.pathname==='/x/web-interface/nav')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/bili-auth`)}};
      if(url.hostname==='passport.bilibili.com'&&url.pathname==='/x/passport-login/web/qrcode/generate')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/bili-qr`)}};
      if(url.hostname==='passport.bilibili.com'&&url.pathname==='/x/passport-login/web/qrcode/poll')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/bili-qr-check`)}};
    },{urls:['https://api.bilibili.com/x/web-interface/nav','https://passport.bilibili.com/x/passport-login/web/qrcode/*']},['blocking']);
    return true;
  `);
  await click(extensionContext, `
    [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
      .find(img=>img.alt===chrome.i18n.getMessage("platformBilibili"))
      .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
  `);
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
  await until(() => evaluate(extensionContext, `
    return !!document.querySelector('svg[aria-label="'+chrome.i18n.getMessage("platformBilibili")+'官方登录二维码"]');
  `), "Bilibili QR rendered from local fixture");
  assert.equal(await evaluate(extensionContext, `
    return [...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：编辑发布')).disabled;
  `), true);
  fixtureBiliQrExpired = true;
  await until(() => evaluate(extensionContext, `
    return document.querySelector('[data-workflow-step="login"]')?.textContent.includes('二维码已过期');
  `), "Bilibili QR expiry", 10_000);
  assert.equal(await evaluate(extensionContext, `
    return !!document.querySelector('svg[aria-label="'+chrome.i18n.getMessage("platformBilibili")+'官方登录二维码"]');
  `), false);
  fixtureBiliQrExpired = false;
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('刷新'+chrome.i18n.getMessage("platformBilibili")+'登录二维码'))`);
  await until(() => evaluate(extensionContext, `
    return !!document.querySelector('svg[aria-label="'+chrome.i18n.getMessage("platformBilibili")+'官方登录二维码"]');
  `), "Bilibili QR refresh");
  check("Bilibili fixture QR renders locally, expires and refreshes without unlocking editor");
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('返回选择平台'))`);
  await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-workflow-step="platforms"]');`), "return from Bilibili login");
  await click(extensionContext, `
    [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
      .find(img=>img.alt===chrome.i18n.getMessage("platformBilibili"))
      .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
  `);
  await click(extensionContext, `
    [...document.querySelectorAll('[data-workflow-step="platforms"] img')]
      .find(img=>img.alt===chrome.i18n.getMessage("platformYoutube"))
      .closest('div.flex.items-center.p-2').querySelector('input[type="checkbox"]')
  `);
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
  await until(() => evaluate(extensionContext, `
    return document.querySelector('[data-workflow-step="login"]')?.textContent.includes('暂不支持验证');
  `), "unsupported platform login status");
  assert.equal(await evaluate(extensionContext, `
    return [...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：编辑发布')).disabled;
  `), true);
  assert.equal(await evaluate(extensionContext, `
    return document.querySelector('[data-workflow-step="login"]')?.textContent.includes('暂时无法继续发布');
  `), true);
  check("unsupported platforms show an explicit status and cannot unlock editing");
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('返回选择平台'))`);
  await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-workflow-step="platforms"]');`), "return from unsupported login");
  await evaluate(extensionContext, `document.querySelector('[role="tab"][aria-selected="true"]').focus(); return true;`);
  await command("input.performActions", {
    context: extensionContext,
    actions: [{ type: "key", id: "keyboard", actions: [{ type: "keyDown", value: "\uE012" }, { type: "keyUp", value: "\uE012" }] }],
  });
  await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-workflow-step="platforms"] input[type="checkbox"]').length===5;`), "return to dynamic platforms");
  const homeScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
  await writeFile(resolve(output, "home-platforms.png"), Buffer.from(homeScreenshot.data, "base64"));
  const blockedEditor = await command("browsingContext.create", { type: "tab" });
  await command("browsingContext.navigate", { context: blockedEditor.context, url: `${origin}/tabs/weibo-request.html`, wait: "complete" });
  await until(() => evaluate(blockedEditor.context, `return !!document.querySelector('[role="alert"]');`), "direct editor prerequisite warning");
  assert.equal(await evaluate(blockedEditor.context, `return !!document.querySelector('textarea');`), false);
  const blockedPublish = await evaluate(blockedEditor.context, `
    return await chrome.runtime.sendMessage({action:'PUPU_WEIBO_REQUEST_EXPERIMENT',operation:'publish',
      content:'must not publish without configuration',imageId:'test',attemptId:crypto.randomUUID(),confirmed:true});
  `);
  assert.equal(blockedPublish.ok, false);
  assert.ok(blockedPublish.error.includes("完成首页"));
  await command("browsingContext.close", { context: blockedEditor.context });
  check("direct experiment URL and runtime publication cannot bypass configuration");
  if (process.argv.includes("--check-login-qr")) {
    await click(extensionContext, `document.querySelector('[data-workflow-step="platforms"] input[type="checkbox"]')`);
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
    report.liveLoginQr = await until(() => evaluate(extensionContext, `
      const image=document.querySelector('img[alt="'+chrome.i18n.getMessage("platformWeibo")+'官方登录二维码"]');
      if(!image?.complete||!image.naturalWidth)return null;
      return {imageLoaded:true,width:image.naturalWidth,height:image.naturalHeight,
        editorVisible:!!document.querySelector('textarea'),
        configured:(await chrome.storage.local.get('publishWorkflow')).publishWorkflow?.configured,
        published:false};
    `), "official Weibo QR image", 40_000);
    assert.equal(report.liveLoginQr.configured, false);
    assert.equal(report.liveLoginQr.editorVisible, false);
    check("official QR image loads in extension; anonymous session cannot enter editor");
    await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('返回选择平台'))`);
    await until(() => evaluate(extensionContext, `return !!(document.querySelector('[data-workflow-step="platforms"]')&&document.querySelector('input[type="checkbox"]'));`), "return to platform selection");
  }
  // Only this isolated test browser redirects official login requests to local fixtures.
  await evaluate(extensionContext, `
    chrome.webRequest.onBeforeRequest.addListener(details=>{
      const url=new URL(details.url);
      if(url.hostname==='v2.qr.weibo.cn'&&url.searchParams.has('pupu-fixture'))
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/image.png`)}};
      if(details.tabId!==-1)return;
      if(url.hostname==='weibo.com'&&url.pathname==='/')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/auth`)}};
      if(url.hostname==='passport.weibo.com'&&url.pathname==='/sso/v2/qrcode/image')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/qr`)}};
      if(url.hostname==='passport.weibo.com'&&url.pathname==='/sso/v2/qrcode/check')
        return {redirectUrl:${JSON.stringify(`${fixtureURL}/qr-check`)}};
    },{urls:['https://weibo.com/','https://passport.weibo.com/sso/v2/qrcode/*','https://v2.qr.weibo.cn/*']},['blocking']);
    const input=document.querySelector('[data-workflow-step="platforms"] input[type="checkbox"]');if(!input.checked)input.click();
    return true;
  `);
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：登录配置'))`);
  await until(() => evaluate(extensionContext, `return document.querySelector('[data-workflow-step="login"]')&&[...document.querySelectorAll('button')].some(b=>b.textContent.includes('下一步：编辑发布')&&b.disabled);`), "unauthenticated login gate");
  await until(() => evaluate(extensionContext, `return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('重新检查登录状态')&&!b.disabled);`), "initial login verification finished");
  assert.equal(await evaluate(extensionContext, "return !!document.querySelector('textarea');"), false);
  await until(() => evaluate(extensionContext, `
    const qr=document.querySelector('img[alt="'+chrome.i18n.getMessage("platformWeibo")+'官方登录二维码"]');
    return qr?.complete && qr.naturalWidth>0;
  `), "local official-QR fixture image");
  const loginScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
  await writeFile(resolve(output, "login-qr-fixture.png"), Buffer.from(loginScreenshot.data, "base64"));
  const originalWindow = await evaluate(extensionContext, `return await chrome.windows.getCurrent();`);
  await evaluate(extensionContext, `await chrome.windows.update(${originalWindow.id}, {width:390,height:844}); return true;`);
  await until(() => evaluate(extensionContext, `return window.innerWidth <= 500;`), "narrow viewport");
  assert.equal(await evaluate(extensionContext, `return document.documentElement.scrollWidth <= window.innerWidth;`), true);
  const narrowScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
  await writeFile(resolve(output, "login-narrow-fixture.png"), Buffer.from(narrowScreenshot.data, "base64"));
  await evaluate(extensionContext, `await chrome.windows.update(${originalWindow.id}, {width:${originalWindow.width},height:${originalWindow.height}}); return true;`);
  await until(() => evaluate(extensionContext, `return window.innerWidth > 500;`), "desktop viewport");
  fixtureQrExpired = true;
  await until(() => evaluate(extensionContext, `
    return document.querySelector('[data-workflow-step="login"]')?.textContent.includes('二维码已过期');
  `), "expired QR status", 10_000);
  assert.equal(await evaluate(extensionContext, `return !!document.querySelector('img[alt="'+chrome.i18n.getMessage("platformWeibo")+'官方登录二维码"]');`), false);
  fixtureQrExpired = false;
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('刷新'+chrome.i18n.getMessage("platformWeibo")+'登录二维码'))`);
  await until(() => evaluate(extensionContext, `return !!document.querySelector('img[alt="'+chrome.i18n.getMessage("platformWeibo")+'官方登录二维码"]');`), "refreshed QR image");
  check("QR login is responsive and expired codes are hidden until refreshed");
  check("unauthenticated platform cannot reach the editor");
  fixtureAuthenticated = true;
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('重新检查登录状态'))`);
  await until(() => evaluate(extensionContext, `return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('下一步：编辑发布')&&!b.disabled);`), "verified login unlock");
  assert.equal(await evaluate(extensionContext, `
    return document.querySelector('[data-workflow-step="login"]')?.textContent.includes('已登录并通过实时校验');
  `), true);
  const connectedScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
  await writeFile(resolve(output, "login-connected.png"), Buffer.from(connectedScreenshot.data, "base64"));
  await click(extensionContext, `document.querySelector('button[aria-label="'+chrome.i18n.getMessage("themeSwitchToLight")+'"]')`);
  await until(() => evaluate(extensionContext, `return !document.documentElement.classList.contains("dark");`), "light theme");
  const lightScreenshot = await command("browsingContext.captureScreenshot", { context: extensionContext });
  await writeFile(resolve(output, "login-connected-light.png"), Buffer.from(lightScreenshot.data, "base64"));
  await click(extensionContext, `document.querySelector('button[aria-label="'+chrome.i18n.getMessage("themeSwitchToDark")+'"]')`);
  await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('下一步：编辑发布'))`);
  await until(() => evaluate(extensionContext, "return !!document.querySelector('textarea');"), "dynamic editor");
  check("server-verified fixture login unlocks editor only after explicit next step");
  await evaluate(extensionContext, `
    localStorage.setItem("dynamicPlatforms", JSON.stringify(["DYNAMIC_WEIBO","DYNAMIC_DOUYIN","DYNAMIC_WEBHOOK"]));
    return true;
  `);

  for (const [name, automatic] of [["manual", false], ["automatic", true], ["slow-upload", true], ["upload-error", true]]) {
    report.cases[name] = { uploads: [], submissions: [] };
    const text = `pupu Firefox ${name}: local verification only`;
    await evaluate(extensionContext, `
      await chrome.storage.local.set({pupu_extra_config:JSON.stringify({
        DYNAMIC_WEIBO:{customInjectUrls:[${JSON.stringify(`${fixtureURL}/?case=${name}`)}]}
      })});
      const input = document.querySelector('[data-publish-type="dynamic"] textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(input,${JSON.stringify(text)});
      input.dispatchEvent(new Event("input",{bubbles:true}));
      return true;
    `);
    await evaluate(extensionContext, `
      const bytes=Uint8Array.from(atob(${JSON.stringify(image.toString("base64"))}),ch=>ch.charCodeAt(0));
      const transfer=new DataTransfer();
      for (const name of ["first.png","second.png"]) transfer.items.add(new File([bytes],name,{type:"image/png"}));
      const input=document.querySelector('[data-publish-type="dynamic"] input[type="file"]');
      input.files=transfer.files;
      input.dispatchEvent(new Event("change",{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelectorAll('[data-publish-type="dynamic"] img').length>=2;`), "image previews");
    if (name === "manual") {
      await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='关于')`);
      assert.equal(await evaluate(extensionContext, `return document.querySelector('[data-publish-type="dynamic"] textarea').value;`), text);
      await click(extensionContext, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('返回发布流程'))`);
      assert.equal(await evaluate(extensionContext, `return document.querySelector('[data-publish-type="dynamic"] textarea').value;`), text);
      check("opening About preserves the authorized editor and draft");
    }
    const isAutomatic = await evaluate(extensionContext, `return document.querySelector('[data-publish-type="dynamic"] input[type="checkbox"]').checked;`);
    if (isAutomatic !== automatic) {
      await click(extensionContext, `document.querySelector('[data-publish-type="dynamic"] input[type="checkbox"]').closest("label")`);
    }
    await click(extensionContext, buttonByMessage("optionsSyncDynamic"));
    const pending = await until(() => evaluate(extensionContext, `return (await chrome.storage.local.get("pendingPublishData")).pendingPublishData;`), "UI publish data");
    assert.equal(pending.data.data.content, text);
    assert.equal(pending.data.isAutoPublish, automatic);
    assert.equal(pending.data.data.images.length, 2);
    assert.ok(pending.data.data.images.every((file) => file.url.startsWith(`blob:${origin}/`)));
    check(`${name}: editor generated extension-owned image blobs`);
    if (!panelContext) {
      await evaluate(extensionContext, `await chrome.tabs.create({url:chrome.runtime.getURL("sidepanel.html")}); return true;`);
      panelContext = (await until(async () => {
        const tree = await command("browsingContext.getTree");
        return tree.contexts.find((context) => context.url === `${origin}/sidepanel.html`);
      }, "publish confirmation page")).context;
    }
    await until(() => evaluate(panelContext, `return !!${buttonByMessage("optionsPublishConfirm")};`), "publish confirmation button");
    const platformNames = await until(async () => {
      const names = await evaluate(panelContext, `
        return [...document.querySelectorAll('input[type="checkbox"]')].map(el=>el.closest("label").textContent.trim());
      `);
      return names.length > 0 && names;
    }, "loaded platform choices");
    assert.equal(platformNames.length, 1);
    assert.equal(await evaluate(panelContext, `return document.querySelector('input[type="checkbox"]').disabled;`), true);
    if (name === "manual") check("publish confirmation locks the home-selected platform");
    await click(panelContext, buttonByMessage("optionsPublishConfirm"));
    if (name === "slow-upload") {
      await until(() => report.cases[name].uploads.length > 0, "slow upload started");
      await delay(65_000);
      const waiting = await evaluate(extensionContext, `
        return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});
      `);
      assert.equal(waiting[0].tabs[0].result.status, "pending", JSON.stringify(waiting));
      assert.equal(report.cases[name].submissions.length, 0);
      check("slow uploads stay pending beyond both former deadlines without sending early");
    }
    const groups = await until(async () => {
      const groups = await evaluate(extensionContext, `
        return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});
      `);
      return groups?.some((group) => group.tabs.some((item) => item.result?.status && item.result.status !== "pending")) && groups;
    }, `${name} publish result`, 65_000);
    assert.equal(groups.length, 1, "stale saved platforms must not create extra tasks");
    assert.equal(groups[0].tabs.length, 1, "only Weibo should be selected");
    const item = groups[0].tabs[0];
    report.cases[name].result = item.result;
    assert.equal(item.platformInfo.name, "DYNAMIC_WEIBO");
    assert.equal(item.result.status, name === "upload-error" ? "failed" : "filled", JSON.stringify(item.result));
    const state = report.cases[name];
    assert.equal(state.uploads.length, name === "upload-error" ? 1 : 2);
    for (const upload of state.uploads) {
      assert.equal(upload.type, "image/png");
      assert.equal(upload.hash, imageHash, "image bytes must survive Firefox cross-origin media transfer");
    }
    assert.equal(state.submissions.length, automatic && name !== "upload-error" ? 1 : 0);
    if (state.submissions.length) {
      assert.deepEqual(state.submissions[0], { content: text, images: 2 });
      assert.ok(report.requests.some((request) => request.url === `${fixtureURL}/publish` && request.status === 200));
    }
    if (name === "manual") {
      const target = (await command("browsingContext.getTree")).contexts.find((context) => context.url === `${fixtureURL}/?case=manual`);
      assert.ok(target, "the publishing tab must exist");
      assert.equal(await evaluate(target.context, "return document.querySelector('textarea').value;"), text);
      const screenshot = await command("browsingContext.captureScreenshot", { context: target.context });
      await writeFile(resolve(output, "manual-filled.png"), Buffer.from(screenshot.data, "base64"));
    }
    const statusKey = name === "upload-error" ? "sidepanelPublishStatusFailed" : "sidepanelPublishStatusFilled";
    await until(() => evaluate(panelContext, `
      return [...document.querySelectorAll("span")].some(el=>el.textContent===chrome.i18n.getMessage(${JSON.stringify(statusKey)}));
    `), "visible publish task result");
    check(`${name}: full UI, background, media, upload and result round trip`);
    await click(panelContext, `document.querySelector('button[aria-label="'+chrome.i18n.getMessage("sidepanelCompleteTask")+'"]')`);
    await until(() => evaluate(extensionContext, `
      return (await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"})).length===0;
    `), "completed task removal");
    await click(extensionContext, `document.querySelector('[data-publish-type="dynamic"] button[title="'+chrome.i18n.getMessage("optionsClearAll")+'"]')`);
    await delay(500);
  }
  const uploadErrors = report.consoleErrors.filter((error) => error.includes("上传图片失败:系统异常(-100)"));
  assert.equal(uploadErrors.length, 1, "the intentional upload failure must reach the result and console");
  fixtureAuthenticated = false;
  const expired = await evaluate(extensionContext, `
    return await chrome.runtime.sendMessage({action:'PUPU_EXTENSION_PUBLISH_NOW',data:{
      platforms:[{name:'DYNAMIC_WEIBO',injectUrl:${JSON.stringify(`${fixtureURL}/?case=manual`)}}],
      isAutoPublish:false,data:{title:'',content:'must not be published',images:[],videos:[]}
    }});
  `);
  assert.equal(expired.ok, false);
  assert.ok(expired.error.includes("登录已失效"));
  await until(() => evaluate(extensionContext, "return !!document.querySelector('[data-workflow-step=\"login\"]');"), "expired login returns to configuration");
  check("expired login is rejected by background and returns UI to configuration");
  report.success = true;
  if (process.argv.includes("--check-live")) {
    try {
      const live = await command("browsingContext.create", { type: "tab" });
      await command("browsingContext.navigate", { context: live.context, url: "https://weibo.com", wait: "none" });
      report.liveWeibo = await until(() => evaluate(live.context, `
        if (document.readyState === "loading" || !document.body?.innerText) return null;
        return {url:location.origin+location.pathname,title:document.title,
          editorPresent:!!document.querySelector('textarea[placeholder="有什么新鲜事想分享给大家？"]'),
          imageInputPresent:!!document.querySelector('input[type="file"]'),
          loginRequired: location.pathname.startsWith("/newlogin") || /登录|Log in|Sign in/.test(document.body.innerText),
          published:false};
      `), "live Weibo readiness", 20_000);
      console.log("LIVE_WEIBO", JSON.stringify(report.liveWeibo));
    } catch (error) {
      report.liveWeibo = { blocked: true, error: error.message, published: false };
      console.warn("Live Weibo check blocked:", error.message);
    }
  }
  }
} catch (error) {
  report.error = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    try { await command("session.end"); } catch (error) { console.error(error.message); }
    socket.close();
  }
  if (firefoxPid) {
    try { process.kill(firefoxPid, "SIGTERM"); } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }
  if (browser.exitCode === null && browser.signalCode === null) {
    await Promise.race([once(browser, "exit"), delay(5000)]);
    if (browser.exitCode === null && browser.signalCode === null) browser.kill("SIGTERM");
  }
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await writeFile(resolve(output, "browser.log"), browserLog);
  await writeFile(resolve(output, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
