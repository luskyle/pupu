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
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-publish-type="article"] input[accept*=".md"]');`), "article editor");
    await evaluate(extensionContext, `
      const root=document.querySelector('[data-publish-type="article"]');
      const md=new DataTransfer();
      md.items.add(new File([${JSON.stringify(`# pupu Firefox 自动化测试草稿（可删除）\n\n这是一篇自动化测试草稿，不会公开发表。\n\n![测试图片](${fixtureURL}/image.png)`)}], 'test.md', {type:'text/markdown'}));
      const input=root.querySelector('input[accept*=".md"]');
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
    await until(() => evaluate(extensionContext, `return !!document.querySelector('[data-publish-type="article"] input[accept*=".md"]');`), "article editor");
    await evaluate(extensionContext, `
      await chrome.storage.local.set({pupu_extra_config:JSON.stringify({
        ARTICLE_WEIXIN:{customInjectUrls:[${JSON.stringify(`${fixtureURL}/weixin-editor`)}]}
      })});
      const root=document.querySelector('[data-publish-type="article"]');
      const md=new DataTransfer();
      md.items.add(new File([${JSON.stringify(`# Firefox WeChat test\n\nFixture body.\n\n![fixture](${fixtureURL}/image.png)`)}], 'test.md', {type:'text/markdown'}));
      const mdInput=root.querySelector('input[accept*=".md"]');
      mdInput.files=md.files;mdInput.dispatchEvent(new Event('change',{bubbles:true}));
      const bytes=Uint8Array.from(atob(${JSON.stringify(image.toString("base64"))}),ch=>ch.charCodeAt(0));
      const cover=new DataTransfer();cover.items.add(new File([bytes],'cover.png',{type:'image/png'}));
      const coverInput=root.querySelector('input[accept="image/*"]');
      coverInput.files=cover.files;coverInput.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    `);
    await until(() => evaluate(extensionContext, `return document.querySelector('[data-publish-type="article"] .md-preview')?.textContent.includes('Fixture body.');`), "article preview");
    await click(extensionContext, buttonByMessage("optionsSyncArticle"));
    const pending = await until(() => evaluate(extensionContext, `return (await chrome.storage.local.get("pendingPublishData")).pendingPublishData;`), "article publish data");
    assert.equal(pending.data.data.title, "Firefox WeChat test");
    assert.ok(pending.data.data.cover.url.startsWith(`blob:${origin}/`));
    await evaluate(extensionContext, `await chrome.tabs.create({url:chrome.runtime.getURL("sidepanel.html")}); return true;`);
    panelContext = (await until(async () => {
      const tree = await command("browsingContext.getTree");
      return tree.contexts.find((context) => context.url === `${origin}/sidepanel.html`);
    }, "article confirmation")).context;
    await until(() => evaluate(panelContext, `return !!${buttonByMessage("optionsPublishConfirm")} && !${buttonByMessage("optionsPublishConfirm")}.disabled;`), "article confirmation ready");
    await click(panelContext, buttonByMessage("optionsPublishConfirm"));
    const groups = await until(async () => {
      const tasks = await evaluate(extensionContext, `return await chrome.runtime.sendMessage({type:"PUPU_EXTENSION_TABS_MANAGER_REQUEST_TABS"});`);
      return tasks?.some(group=>group.tabs.some(item=>item.result?.status && item.result.status!=='pending')) && tasks;
    }, "WeChat draft result", 65_000);
    assert.equal(groups[0].tabs[0].result.status, "filled", JSON.stringify(groups[0].tabs[0].result));
    assert.equal(weixinFixture.uploads.length, 2);
    assert.ok(weixinFixture.uploads.every(upload=>upload.hash===imageHash));
    assert.equal(weixinFixture.crops.length, 1);
    assert.equal(weixinFixture.crops[0].count, "3");
    assert.equal(weixinFixture.drafts.length, 1);
    assert.equal(weixinFixture.drafts[0].title, "Firefox WeChat test");
    assert.ok(weixinFixture.drafts[0].content.includes("Fixture body."));
    assert.ok(weixinFixture.drafts[0].content.includes(`${fixtureURL}/image.png`));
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
