import { isFirefox } from "~utils/browser";
import { logger } from "~utils/logger";
import { assertPublishWorkflow } from "./publish-workflow";

const ACTION = "PUPU_WEIBO_REQUEST_EXPERIMENT";
const PAGE = "https://weibo.com/";
const CONFIG = "https://weibo.com/ajax/statuses/config";
const SUBMIT = "https://weibo.com/ajax/statuses/update";
const SHOW = "https://weibo.com/ajax/statuses/show";
const UPLOAD = "https://picupload.weibo.com/interface/pic_upload.php?app=miniblog&s=json&p=1&data=1";
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const ATTEMPT_KEY = "weiboRequestPublication";
let publishing = false;

export interface WeiboRequestReport {
  authenticated: true;
  pageStatus: number;
  composerStatus: number;
  uploaded?: { imageId: string; status: number };
  publication?: {
    postId: string;
    url: string;
    submitStatus: number;
    readbackStatus: number;
    textMatches: boolean;
    imageMatches: boolean;
    public: boolean;
    verified: boolean;
  };
}

interface PublicationAttempt {
  attemptId: string;
  content: string;
  imageId: string;
  state: "submitting" | "submitted" | "verified" | "rejected";
  postId?: string;
  submitStatus?: number;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("微博返回了无法识别的数据");
  return value as Record<string, unknown>;
}

export function parseWeiboPage(html: string): Record<string, unknown> {
  const document = new DOMParser().parseFromString(html, "text/html");
  for (const script of document.querySelectorAll("script")) {
    const text = script.textContent || "";
    const assignment = /\$CONFIG\s*=\s*\{/.exec(text);
    if (!assignment) continue;
    const start = assignment.index + assignment[0].length - 1;
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let index = start; index < text.length; index++) {
      const character = text[index];
      if (quoted) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === '"') quoted = false;
      } else if (character === '"') quoted = true;
      else if (character === "{") depth++;
      else if (character === "}" && --depth === 0) return record(JSON.parse(text.slice(start, index + 1)));
    }
    throw new Error("微博页面的登录配置不完整");
  }
  throw new Error("微博页面未提供登录配置，请重新登录或完成平台验证");
}

type RequestDetails = Pick<chrome.webRequest.WebRequestHeadersDetails, "url" | "requestHeaders" | "tabId"> & {
  originUrl?: string;
  documentUrl?: string;
  initiator?: string;
};

export function weiboRequestHeaders(details: RequestDetails): chrome.webRequest.BlockingResponse | undefined {
  const source = details.originUrl || details.documentUrl || details.initiator || "";
  if (details.tabId !== -1 || !source.startsWith(chrome.runtime.getURL(""))) return;
  const url = new URL(details.url);
  if (
    url.origin === "https://passport.weibo.com" &&
    ["/sso/v2/qrcode/image", "/sso/v2/qrcode/check"].includes(url.pathname)
  ) {
    const headers = (details.requestHeaders || []).filter(
      (header) => !["referer", "origin"].includes(header.name.toLowerCase()),
    );
    return {
      requestHeaders: [
        ...headers,
        { name: "Referer", value: "https://passport.weibo.com/sso/signin?entry=miniblog&source=miniblog&disp=popup" },
        { name: "Origin", value: "https://passport.weibo.com" },
      ],
    };
  }
  if (
    !(
      (url.origin === "https://weibo.com" &&
        ["/", "/ajax/statuses/config", "/ajax/statuses/update", "/ajax/statuses/show"].includes(url.pathname)) ||
      (url.origin === "https://picupload.weibo.com" && url.pathname === "/interface/pic_upload.php")
    )
  )
    return;
  const headers = (details.requestHeaders || []).filter(
    (header) => !["referer", "origin"].includes(header.name.toLowerCase()),
  );
  return {
    requestHeaders: [...headers, { name: "Referer", value: PAGE }, { name: "Origin", value: "https://weibo.com" }],
  };
}

export function registerWeiboRequestHeaders(): void {
  if (!isFirefox()) return;
  chrome.webRequest.onBeforeSendHeaders.addListener(
    weiboRequestHeaders,
    {
      urls: [
        "https://weibo.com/*",
        "https://picupload.weibo.com/interface/pic_upload.php*",
        "https://passport.weibo.com/sso/v2/qrcode/*",
      ],
      types: ["xmlhttprequest"],
    },
    ["blocking", "requestHeaders"],
  );
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`微博后台请求失败：${new URL(url).pathname} (HTTP ${response.status})`);
  return response;
}

export async function inspectWeiboSession(): Promise<WeiboRequestReport> {
  const page = await request(PAGE);
  if (new URL(page.url || PAGE).pathname.startsWith("/newlogin")) throw new Error("微博登录已失效，请重新登录");
  const config = parseWeiboPage(await page.text());
  if (!/^[1-9]\d+$/.test(String(config.uid || ""))) throw new Error("未检测到微博登录态，请先登录");
  const composer = await request(CONFIG, { headers: { Accept: "application/json" } });
  const data = record(await composer.json());
  if (data.ok !== 1 || !data.data) throw new Error("无法取得微博发布配置，请检查登录或平台验证状态");
  return { authenticated: true, pageStatus: page.status, composerStatus: composer.status };
}

export async function uploadWeiboImage(blobUrl: string): Promise<WeiboRequestReport> {
  if (!blobUrl.startsWith(`blob:${chrome.runtime.getURL("")}`)) throw new Error("只能上传本扩展中选择的图片");
  const response = await fetch(blobUrl);
  if (!response.ok) throw new Error("无法读取所选图片，请重新选择");
  const image = await response.blob();
  if (!image.type.startsWith("image/") || image.size === 0 || image.size > MAX_IMAGE_BYTES)
    throw new Error("请选择不超过 20 MB 的非空图片");
  const report = await inspectWeiboSession();
  const uploaded = await request(UPLOAD, {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data" },
    body: image,
  });
  const data = record(await uploaded.json());
  let imageId: unknown;
  if (data.ret === true) imageId = record(data.pic).pid;
  else if (data.code === "A00006") imageId = record(record(record(data.data).pics).pic_1).pid;
  else throw new Error("微博拒绝了图片上传，请检查登录或平台验证状态");
  if (typeof imageId !== "string" || !/^[a-zA-Z0-9]{1,128}$/.test(imageId))
    throw new Error("微博没有返回有效的图片上传凭据");
  return { ...report, uploaded: { imageId, status: uploaded.status } };
}

async function loadAttempt(): Promise<PublicationAttempt | undefined> {
  const value = (await chrome.storage.local.get(ATTEMPT_KEY))[ATTEMPT_KEY];
  if (value === undefined) return;
  const attempt = record(value);
  if (
    typeof attempt.attemptId !== "string" ||
    typeof attempt.content !== "string" ||
    typeof attempt.imageId !== "string" ||
    !["submitting", "submitted", "verified", "rejected"].includes(String(attempt.state)) ||
    (attempt.postId !== undefined && (typeof attempt.postId !== "string" || !/^\d+$/.test(attempt.postId))) ||
    (["submitted", "verified"].includes(String(attempt.state)) &&
      (typeof attempt.postId !== "string" || typeof attempt.submitStatus !== "number"))
  )
    throw new Error("上次微博提交记录无法识别，请先在微博核对结果，勿重复发送");
  return value;
}

async function saveAttempt(attempt: PublicationAttempt): Promise<void> {
  await chrome.storage.local.set({ [ATTEMPT_KEY]: attempt });
}

async function verifyPublication(): Promise<WeiboRequestReport> {
  const attempt = await loadAttempt();
  if (!attempt?.postId || !attempt.submitStatus)
    throw new Error("没有可核验的微博 ID，请先检查上次提交结果，勿重复发送");
  const report = await inspectWeiboSession();
  const response = await request(`${SHOW}?${new URLSearchParams({ id: attempt.postId, locale: "zh-CN" })}`);
  const payload = record(await response.json());
  const post = payload.ok === 1 && payload.data ? record(payload.data) : payload;
  const postId = String(post.idstr || post.mid || "");
  // Weibo adds a space and three zero-width spaces to text_raw after publication.
  const textMatches = post.text_raw === attempt.content || post.text_raw === `${attempt.content} \u200b\u200b\u200b`;
  const imageMatches = Array.isArray(post.pic_ids) && post.pic_ids.includes(attempt.imageId);
  const publicPost = typeof post.visible === "object" && post.visible !== null && record(post.visible).type === 0;
  const verified = postId === attempt.postId && textMatches && imageMatches && publicPost;
  await saveAttempt({ ...attempt, state: verified ? "verified" : "submitted" });
  return {
    ...report,
    publication: {
      postId: attempt.postId,
      url: `https://weibo.com/detail/${attempt.postId}`,
      submitStatus: attempt.submitStatus,
      readbackStatus: response.status,
      textMatches,
      imageMatches,
      public: publicPost,
      verified,
    },
  };
}

export async function verifyWeiboPublication(): Promise<WeiboRequestReport> {
  if (publishing) throw new Error("微博正在提交或核验中，请稍后重新核验");
  publishing = true;
  try {
    return await verifyPublication();
  } finally {
    publishing = false;
  }
}

export async function publishWeiboPost(
  content: unknown,
  imageId: unknown,
  attemptId: unknown,
  confirmed: unknown,
): Promise<WeiboRequestReport> {
  if (
    confirmed !== true ||
    typeof content !== "string" ||
    !content.trim() ||
    Array.from(content).length > 140 ||
    typeof imageId !== "string" ||
    !/^[a-zA-Z0-9]{1,128}$/.test(imageId) ||
    typeof attemptId !== "string" ||
    !/^[a-f0-9-]{36}$/.test(attemptId)
  )
    throw new Error("请填写 1–140 字正文、上传图片并明确确认公开发送");
  if (publishing) throw new Error("微博正在提交或核验中，请勿重复发送");
  publishing = true;
  try {
    await assertPublishWorkflow(["DYNAMIC_WEIBO"]);
    const previous = await loadAttempt();
    if (previous && previous.state !== "rejected") {
      if (previous.postId && previous.attemptId === attemptId) return await verifyPublication();
      if (previous.state !== "verified") throw new Error("上次微博提交结果尚未核实，请先核对，勿重复发送");
    }
    await inspectWeiboSession();
    const cookie = await chrome.cookies.get({ url: PAGE, name: "XSRF-TOKEN" });
    if (!cookie?.value) throw new Error("微博会话缺少提交校验信息，请重新登录");
    const csrf = decodeURIComponent(cookie.value);
    const attempt: PublicationAttempt = { attemptId, content, imageId, state: "submitting" };
    await saveAttempt(attempt);
    // Persist before the single POST: a timeout/reload must never automatically resend it.
    let response: Response;
    let payload: Record<string, unknown>;
    try {
      response = await request(SUBMIT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-Requested-With": "XMLHttpRequest",
          "X-XSRF-TOKEN": csrf,
        },
        body: new URLSearchParams({
          content,
          visible: "0",
          pic_id: JSON.stringify([{ type: "pic", pid: imageId }]),
          need_transcode: "1",
        }),
      });
      payload = record(await response.json());
    } catch (error) {
      throw new Error(
        `本次提交结果未确认，已阻止重发，请先在微博核对：${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    if (payload.ok !== 1 || payload.error) {
      if (payload.ok === 0 || payload.ok === -100) await saveAttempt({ ...attempt, state: "rejected" });
      throw new Error(
        `微博未确认发布：${typeof payload.msg === "string" ? payload.msg : "需要登录或平台验证"}；不会自动重试`,
      );
    }
    const post = record(payload.data);
    const postId = post.idstr || post.mid;
    if (typeof postId !== "string" || !/^\d+$/.test(postId))
      throw new Error("微博返回成功但缺少可核验的 ID，请在微博核对结果，勿重复发送");
    await saveAttempt({ ...attempt, state: "submitted", postId, submitStatus: response.status });
    return await verifyPublication();
  } finally {
    publishing = false;
  }
}

export function weiboRequestMessageHandler(
  request: {
    action?: string;
    operation?: unknown;
    blobUrl?: unknown;
    content?: unknown;
    imageId?: unknown;
    attemptId?: unknown;
    confirmed?: unknown;
  },
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: { ok: true; report: WeiboRequestReport } | { ok: false; error: string }) => void,
): boolean {
  if (request?.action !== ACTION) return false;
  if (
    !isFirefox() ||
    sender.id !== chrome.runtime.id ||
    sender.url?.split(/[?#]/)[0] !== chrome.runtime.getURL("tabs/weibo-request.html")
  ) {
    sendResponse({ ok: false, error: "仅允许 Firefox 扩展实验页面发起请求" });
    return true;
  }
  const run = async () => {
    if (request.operation === "inspect") return inspectWeiboSession();
    if (request.operation === "upload" && typeof request.blobUrl === "string") {
      await assertPublishWorkflow(["DYNAMIC_WEIBO"]);
      return uploadWeiboImage(request.blobUrl);
    }
    if (request.operation === "publish")
      return publishWeiboPost(request.content, request.imageId, request.attemptId, request.confirmed);
    if (request.operation === "verify") return verifyWeiboPublication();
    throw new Error("不支持的微博后台实验操作");
  };
  void run().then(
    (report) => sendResponse({ ok: true, report }),
    (error) => {
      logger.error("微博后台请求实验失败:", error);
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    },
  );
  return true;
}
