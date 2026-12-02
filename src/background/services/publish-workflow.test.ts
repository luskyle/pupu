// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  platforms: vi.fn(),
  account: vi.fn(),
  error: vi.fn(),
}));
vi.mock("~sync/common", () => ({ getPlatformInfos: mocks.platforms }));
vi.mock("~sync/account", () => ({
  refreshAccountInfoMap: { bilibili: { getAccountInfo: mocks.account } },
}));
vi.mock("~utils/logger", () => ({ logger: { error: mocks.error } }));
vi.mock("./weibo-request", () => ({ parseWeiboPage: (html: string) => JSON.parse(html) }));

import {
  assertPublishWorkflow,
  configurePublishWorkflow,
  createWeiboLoginQr,
  pollWeiboLoginQr,
  publishWorkflowMessageHandler,
  readPublishWorkflow,
  selectPublishPlatforms,
} from "./publish-workflow";

function platform(name: string, accountKey: string, type = "DYNAMIC") {
  return {
    name,
    accountKey,
    type,
    platformName: accountKey,
    homeUrl: `https://${accountKey}.example`,
    accountInfo: { provider: accountKey, accountId: "cached-id", username: "cached-user" },
  };
}

let saved: Record<string, unknown>;
beforeEach(() => {
  saved = {};
  mocks.platforms
    .mockReset()
    .mockResolvedValue([
      platform("DYNAMIC_WEIBO", "weibo"),
      platform("VIDEO_WEIBO", "weibo", "VIDEO"),
      platform("VIDEO_BILIBILI", "bilibili", "VIDEO"),
      platform("ARTICLE_WORDPRESS", "wordpress", "ARTICLE"),
    ]);
  mocks.account.mockReset();
  mocks.error.mockClear();
  vi.stubGlobal("chrome", {
    runtime: { id: "pupu@test", getURL: (file: string) => `moz-extension://pupu/${file}` },
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: saved[key] })),
        set: vi.fn(async (values: Record<string, unknown>) => {
          Object.assign(saved, values);
        }),
      },
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("guided publishing prerequisites", () => {
  it("rejects empty, duplicate and removed platform choices without saving a grant", async () => {
    await expect(selectPublishPlatforms("DYNAMIC", [])).rejects.toThrow("至少一个");
    await expect(selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO", "DYNAMIC_WEIBO"])).rejects.toThrow("至少一个");
    await expect(selectPublishPlatforms("DYNAMIC", ["DYNAMIC_DOUYIN"])).rejects.toThrow("不可用");
    expect(saved.publishWorkflow).toBeUndefined();
  });

  it("does not use cached accounts or a stored configured flag instead of live authentication", async () => {
    await selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO"]);
    const fetch = vi.fn(async (_url: string, _options?: RequestInit) => new Response('{"uid":""}'));
    vi.stubGlobal("fetch", fetch);
    const response = await configurePublishWorkflow();
    expect(response.workflow.configured).toBe(false);
    saved.publishWorkflow = { ...response.workflow, configured: true };
    await expect(assertPublishWorkflow(["DYNAMIC_WEIBO"])).rejects.toThrow("登录已失效");
    expect((await readPublishWorkflow())?.configured).toBe(false);
    expect(fetch.mock.calls.every(([, options]) => options?.credentials === "include")).toBe(true);
  });

  it("requires every selected account and rejects publishing to a different set", async () => {
    await selectPublishPlatforms("VIDEO", ["VIDEO_WEIBO", "VIDEO_BILIBILI"]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('{"uid":12345}')),
    );
    mocks.account.mockResolvedValue(null);
    expect((await configurePublishWorkflow()).workflow.configured).toBe(false);
    mocks.account.mockResolvedValue({ provider: "bilibili", accountId: 123 });
    expect((await configurePublishWorkflow()).workflow.configured).toBe(true);
    await expect(assertPublishWorkflow(["VIDEO_WEIBO"])).rejects.toThrow("不能跳过流程");
    await expect(assertPublishWorkflow(["VIDEO_WEIBO", "VIDEO_BILIBILI"])).resolves.toMatchObject({ configured: true });
  });

  it("does not unlock editing for platforms whose login cannot be verified", async () => {
    await selectPublishPlatforms("ARTICLE", ["ARTICLE_WORDPRESS"]);
    const response = await configurePublishWorkflow();
    expect(response.workflow.configured).toBe(false);
    expect(response.logins[0].status).toBe("unsupported");
  });

  it("does not let an in-flight login check restore permission after returning to platform selection", async () => {
    await selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO"]);
    let resolve: (response: Response) => void = () => {
      throw new Error("request not started");
    };
    const fetch = vi.fn(
      () =>
        new Promise<Response>((done) => {
          resolve = done;
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const checking = configurePublishWorkflow();
    const rejected = expect(checking).rejects.toThrow("其他页面变更");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO"]);
    resolve(new Response('{"uid":12345}'));
    await rejected;
    expect((await readPublishWorkflow())?.configured).toBe(false);
  });

  it("keeps QR generation and scanning separate from verified login, and supports expiry", async () => {
    await selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO"]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          retcode: 20000000,
          data: { qrid: "test-qr", image: "https://v2.qr.weibo.cn/inf/gen?fixture" },
        }),
      )
      .mockResolvedValueOnce(Response.json({ retcode: 50114001 }))
      .mockResolvedValueOnce(Response.json({ retcode: 50114002 }));
    vi.stubGlobal("fetch", fetch);
    const qr = await createWeiboLoginQr();
    await expect(pollWeiboLoginQr(qr.flowId)).resolves.toEqual({ status: "pending" });
    await expect(pollWeiboLoginQr(qr.flowId)).resolves.toEqual({ status: "scanned" });
    expect((await readPublishWorkflow())?.configured).toBe(false);
    vi.useFakeTimers();
    vi.setSystemTime(qr.expiresAt + 1);
    await expect(pollWeiboLoginQr(qr.flowId)).resolves.toEqual({ status: "expired" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("only unlocks after the official QR confirmation has produced a verifiable session", async () => {
    await selectPublishPlatforms("DYNAMIC", ["DYNAMIC_WEIBO"]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          retcode: 20000000,
          data: { qrid: "test-login", image: "https://v2.qr.weibo.cn/inf/gen?fixture" },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ retcode: 20000000, data: { url: "https://passport.weibo.com/sso/v2/login" } }),
      )
      .mockResolvedValueOnce(new Response(""))
      .mockResolvedValueOnce(new Response('{"uid":""}'));
    vi.stubGlobal("fetch", fetch);
    const qr = await createWeiboLoginQr();
    await expect(pollWeiboLoginQr(qr.flowId)).resolves.toEqual({ status: "verification-required" });
    expect((await readPublishWorkflow())?.configured).toBe(false);
  });

  it("rejects website/content-script callers even when they carry this extension's id", () => {
    const respond = vi.fn();
    expect(
      publishWorkflowMessageHandler(
        { action: "PUPU_PUBLISH_WORKFLOW", operation: "select", type: "DYNAMIC", names: ["DYNAMIC_WEIBO"] },
        { id: "pupu@test", url: "https://weibo.com/" },
        respond,
      ),
    ).toBe(true);
    expect(respond).toHaveBeenCalledWith({ ok: false, error: expect.any(String) });
    expect(saved.publishWorkflow).toBeUndefined();
  });
});
