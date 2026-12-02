import { refreshAccountInfoMap } from "~sync/account";
import { type PlatformInfo, getPlatformInfos } from "~sync/common";
import { logger } from "~utils/logger";
import { parseWeiboPage } from "./weibo-request";

export const WORKFLOW_KEY = "publishWorkflow";
export const WORKFLOW_ACTION = "PUPU_PUBLISH_WORKFLOW";
export type WorkflowType = "DYNAMIC" | "VIDEO" | "ARTICLE";
export interface PublishWorkflow {
  type: WorkflowType;
  platformNames: string[];
  configured: boolean;
  revision: string;
}
export interface PlatformLogin {
  accountKey: string;
  platformName: string;
  loginUrl: string;
  qrSupported: boolean;
  status: "authenticated" | "unauthenticated" | "unsupported" | "error";
  message?: string;
}
export interface LoginQr {
  flowId: string;
  imageUrl: string;
  expiresAt: number;
}

const WEIBO_LOGIN = "https://passport.weibo.com/sso/signin?entry=miniblog&source=miniblog&disp=popup";
const LOGIN_URLS: Record<string, string> = {
  weibo: WEIBO_LOGIN,
  rednote: "https://creator.xiaohongshu.com/login",
  zhihu: "https://www.zhihu.com/signin",
  x: "https://x.com/i/flow/login",
  facebook: "https://www.facebook.com/login/",
  bilibili: "https://passport.bilibili.com/login",
};
const qrFlows = new Map<string, { qrid: string; expiresAt: number }>();

function isWorkflowType(value: unknown): value is WorkflowType {
  return value === "DYNAMIC" || value === "VIDEO" || value === "ARTICLE";
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("平台返回了无法识别的登录数据");
  return value as Record<string, unknown>;
}

async function fetchPage(url: string): Promise<Response> {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  if (!response.ok) throw new Error(`登录校验请求失败：${new URL(url).hostname} (HTTP ${response.status})`);
  return response;
}

export async function readPublishWorkflow(): Promise<PublishWorkflow | undefined> {
  const value = (await chrome.storage.local.get(WORKFLOW_KEY))[WORKFLOW_KEY];
  if (value === undefined) return;
  const workflow = object(value);
  if (
    !isWorkflowType(workflow.type) ||
    !Array.isArray(workflow.platformNames) ||
    !workflow.platformNames.every((name) => typeof name === "string") ||
    typeof workflow.configured !== "boolean" ||
    (workflow.revision !== undefined && typeof workflow.revision !== "string")
  )
    throw new Error("发布流程配置已失效，请返回首页重新选择平台");
  return {
    type: workflow.type,
    platformNames: [...workflow.platformNames],
    configured: workflow.configured,
    revision: typeof workflow.revision === "string" ? workflow.revision : "legacy",
  };
}

async function workflowPlatforms(workflow: PublishWorkflow): Promise<PlatformInfo[]> {
  const available = await getPlatformInfos(workflow.type);
  if (!workflow.platformNames.length || new Set(workflow.platformNames).size !== workflow.platformNames.length)
    throw new Error("请先选择至少一个发布平台");
  return workflow.platformNames.map((name) => {
    const platform = available.find((info) => info.name === name);
    if (!platform) throw new Error("所选平台已不可用，请返回首页重新选择");
    return platform;
  });
}

export async function selectPublishPlatforms(type: unknown, names: unknown): Promise<PublishWorkflow> {
  if (!isWorkflowType(type) || !Array.isArray(names) || !names.every((name) => typeof name === "string"))
    throw new Error("无效的发布类型或平台选择");
  const workflow: PublishWorkflow = { type, platformNames: names, configured: false, revision: crypto.randomUUID() };
  await workflowPlatforms(workflow);
  qrFlows.clear();
  await chrome.storage.local.set({ [WORKFLOW_KEY]: workflow, activePublishTab: "about" });
  return workflow;
}

export async function checkPlatformLogin(platform: PlatformInfo): Promise<PlatformLogin> {
  const key = platform.accountKey;
  const result: PlatformLogin = {
    accountKey: key,
    platformName: platform.platformName,
    loginUrl: LOGIN_URLS[key] || platform.homeUrl,
    qrSupported: key === "weibo",
    status: "unauthenticated",
  };
  try {
    let authenticated = false;
    if (key === "weibo") {
      const response = await fetchPage("https://weibo.com/");
      const config = parseWeiboPage(await response.text());
      authenticated = /^[1-9]\d+$/.test(String(config.uid || ""));
    } else if (key === "zhihu") {
      const response = await fetchPage("https://www.zhihu.com/api/v4/me");
      const data = object(await response.json());
      authenticated = typeof data.id === "string" && !!data.id && typeof data.name === "string";
    } else if (key === "facebook") {
      const response = await fetchPage("https://www.facebook.com/");
      const html = await response.text();
      const user = /"CurrentUserInitialData",\[\],(\{[^<]*?\}),\d+\]/.exec(html);
      if (!user) throw new Error("无法核验 Facebook 当前会话，请完成官方登录后重试");
      authenticated = /^[1-9]\d+$/.test(String(object(JSON.parse(user[1])).USER_ID || ""));
    } else if (key === "x") {
      const response = await fetchPage("https://x.com/home");
      const html = await response.text();
      const state = /window\.__INITIAL_STATE__\s*=\s*(\{.+?\})(?:\s*;|\s*<\/script>)/s.exec(html);
      if (!state) throw new Error("无法核验 X 当前会话，请完成官方登录后重试");
      const session = object(object(JSON.parse(state[1])).session);
      authenticated = /^[1-9]\d+$/.test(String(session.user_id || ""));
    } else if (key === "rednote") {
      const response = await fetchPage("https://www.xiaohongshu.com/explore");
      const html = await response.text();
      const state = /window\.__INITIAL_STATE__\s*=\s*(\{.+?\})(?:\s*;|\s*<\/script>)/s.exec(html);
      if (!state) throw new Error("无法核验小红书当前会话，请完成官方登录后重试");
      const user = object(object(JSON.parse(state[1].replace(/:undefined(?=[,}])/g, ":null"))).user);
      authenticated = user.loggedIn === true && !!object(user.userInfo).user_id;
    } else {
      const handler = refreshAccountInfoMap[key];
      if (!handler) return { ...result, status: "unsupported", message: "尚未接入实时登录核验，暂不能进入编辑" };
      const account = await handler.getAccountInfo();
      authenticated = !!account?.accountId && account.accountId !== "unknown" && account.provider === key;
    }
    return { ...result, status: authenticated ? "authenticated" : "unauthenticated" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`平台登录校验失败 (${key}):`, message);
    return { ...result, status: "error", message };
  }
}

export async function configurePublishWorkflow(): Promise<{ workflow: PublishWorkflow; logins: PlatformLogin[] }> {
  const saved = await readPublishWorkflow();
  if (!saved) throw new Error("请先在首页选择发布平台");
  const platforms = await workflowPlatforms(saved);
  const unique = platforms.filter(
    (platform, index) => platforms.findIndex((p) => p.accountKey === platform.accountKey) === index,
  );
  const logins = await Promise.all(unique.map(checkPlatformLogin));
  const current = await readPublishWorkflow();
  if (
    !current ||
    current.revision !== saved.revision ||
    current.type !== saved.type ||
    current.platformNames.length !== saved.platformNames.length ||
    current.platformNames.some((name) => !saved.platformNames.includes(name))
  )
    throw new Error("平台选择已在其他页面变更，请重新开始登录配置");
  const workflow = { ...saved, configured: logins.every((login) => login.status === "authenticated") };
  await chrome.storage.local.set({
    [WORKFLOW_KEY]: workflow,
    ...(workflow.configured ? {} : { activePublishTab: "about" }),
  });
  return { workflow, logins };
}

export async function assertPublishWorkflow(platformNames: string[]): Promise<PublishWorkflow> {
  const saved = await readPublishWorkflow();
  if (
    !saved?.configured ||
    platformNames.length !== saved.platformNames.length ||
    new Set(platformNames).size !== platformNames.length ||
    platformNames.some((name) => !saved.platformNames.includes(name))
  )
    throw new Error("请先完成首页的平台选择和登录配置，不能跳过流程或更换发布平台");
  const { workflow } = await configurePublishWorkflow();
  if (!workflow.configured) throw new Error("所选平台登录已失效，请返回登录配置页重新登录");
  return workflow;
}

export async function createWeiboLoginQr(): Promise<LoginQr> {
  const saved = await readPublishWorkflow();
  if (!saved || !(await workflowPlatforms(saved)).some((platform) => platform.accountKey === "weibo"))
    throw new Error("请先在首页选择微博");
  for (const [id, flow] of qrFlows) if (flow.expiresAt <= Date.now()) qrFlows.delete(id);
  const response = await fetchPage("https://passport.weibo.com/sso/v2/qrcode/image?entry=miniblog&size=180");
  const payload = object(await response.json());
  if (payload.retcode !== 20000000) throw new Error("微博未提供有效登录二维码，请使用官方登录入口");
  const data = object(payload.data);
  if (typeof data.qrid !== "string" || typeof data.image !== "string") throw new Error("微博二维码数据不完整");
  const image = new URL(data.image, WEIBO_LOGIN);
  if (image.protocol !== "https:" || !image.hostname.endsWith(".weibo.cn"))
    throw new Error("微博返回了非预期的二维码来源");
  const flowId = crypto.randomUUID();
  const expiresAt = Date.now() + 120_000;
  qrFlows.set(flowId, { qrid: data.qrid, expiresAt });
  return { flowId, imageUrl: image.href, expiresAt };
}

export async function pollWeiboLoginQr(
  flowId: unknown,
): Promise<{ status: "pending" | "scanned" | "expired" | "authenticated" | "verification-required" }> {
  if (typeof flowId !== "string") throw new Error("无效的登录二维码");
  const flow = qrFlows.get(flowId);
  if (!flow || flow.expiresAt <= Date.now()) {
    if (typeof flowId === "string") qrFlows.delete(flowId);
    return { status: "expired" };
  }
  const params = new URLSearchParams({
    entry: "miniblog",
    source: "miniblog",
    url: "https://weibo.com/",
    qrid: flow.qrid,
    disp: "popup",
    rid: "norid",
    ver: "20250520",
  });
  const response = await fetchPage(`https://passport.weibo.com/sso/v2/qrcode/check?${params}`);
  const payload = object(await response.json());
  if ([50114003, 50114004, 50114015].includes(Number(payload.retcode))) {
    qrFlows.delete(flowId);
    return { status: "expired" };
  }
  if (payload.retcode === 50114001) return { status: "pending" };
  if (payload.retcode === 50114002) return { status: "scanned" };
  if (payload.retcode !== 20000000) throw new Error("微博扫码状态无法识别，请使用官方登录入口");
  qrFlows.delete(flowId);
  const data = object(payload.data);
  if (typeof data.url === "string") {
    const url = new URL(data.url);
    if (url.protocol !== "https:" || !["passport.weibo.com", "weibo.com", "login.sina.com.cn"].includes(url.hostname))
      throw new Error("微博返回了非预期的登录确认地址");
    await fetchPage(url.href);
  }
  const { logins } = await configurePublishWorkflow();
  return {
    status:
      logins.find((login) => login.accountKey === "weibo")?.status === "authenticated"
        ? "authenticated"
        : "verification-required",
  };
}

export function publishWorkflowMessageHandler(
  request: { action?: string; operation?: unknown; type?: unknown; names?: unknown; flowId?: unknown },
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
): boolean {
  if (request?.action !== WORKFLOW_ACTION) return false;
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(""))) {
    sendResponse({ ok: false, error: "仅允许扩展页面配置发布流程" });
    return true;
  }
  void (async () => {
    switch (request.operation) {
      case "read":
        return { workflow: await readPublishWorkflow() };
      case "select":
        return { workflow: await selectPublishPlatforms(request.type, request.names) };
      case "configure":
        return await configurePublishWorkflow();
      case "qr":
        return { qr: await createWeiboLoginQr() };
      case "poll":
        return await pollWeiboLoginQr(request.flowId);
      case "cancel-qr": {
        if (typeof request.flowId === "string") qrFlows.delete(request.flowId);
        return {};
      }
      default:
        throw new Error("不支持的发布流程操作");
    }
  })().then(
    (result) => sendResponse({ ok: true, ...result }),
    (error) => {
      logger.error("发布流程配置失败:", error);
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    },
  );
  return true;
}
