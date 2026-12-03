// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformInfo } from "~sync/common";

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
  checkPlatformLogin,
  configurePublishWorkflow,
  createBilibiliLoginQr,
  createWeiboLoginQr,
  pollLoginQr,
  pollWeiboLoginQr,
  publishWorkflowMessageHandler,
  readPublishWorkflow,
  selectPublishPlatforms,
} from "./publish-workflow";

function platform(name: string, accountKey: string, type: PlatformInfo["type"] = "DYNAMIC"): PlatformInfo {
  return {
    name,
    accountKey,
    type,
    platformName: accountKey,
    homeUrl: `https://${accountKey}.example`,
    injectUrl: `https://${accountKey}.example`,
    injectFunction: async () => {},
    accountInfo: { provider: accountKey, accountId: "cached-id", username: "cached-user", extraData: undefined },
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
      platform("ARTICLE_WEIXIN", "weixin", "ARTICLE"),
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
  it("verifies the live WeChat public account session and rechecks it before publishing", async () => {
    await selectPublishPlatforms("ARTICLE", ["ARTICLE_WEIXIN"]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('<script>window.wx.commonData = {data:{t: "12345"}};</script>'))
      .mockResolvedValueOnce(new Response('<script>window.wx.commonData = {data:{t: "" || ""}};</script>'));
    vi.stubGlobal("fetch", fetch);
    expect((await configurePublishWorkflow()).logins[0]).toMatchObject({
      status: "authenticated",
      qrSupported: false,
    });
    await expect(assertPublishWorkflow(["ARTICLE_WEIXIN"])).rejects.toThrow("登录已失效");
    expect((await readPublishWorkflow())?.configured).toBe(false);
    expect(fetch).toHaveBeenCalledWith(
      "https://mp.weixin.qq.com/",
      expect.objectContaining({ credentials: "include", cache: "no-store" }),
    );
    expect(fetch.mock.calls[0][1]).not.toHaveProperty("headers");
  });

  it("rejects unrecognized, malformed, redirected and failed WeChat login checks", async () => {
    const redirected = new Response('<script>window.wx.commonData = {data:{t: "12345"}};</script>');
    Object.defineProperty(redirected, "url", { value: "https://other.example/" });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("unexpected page"))
        .mockResolvedValueOnce(new Response('<script>window.wx.commonData = {data:{t: "bad"}};</script>'))
        .mockResolvedValueOnce(redirected)
        .mockResolvedValueOnce(new Response("", { status: 500 })),
    );
    const weixin = platform("ARTICLE_WEIXIN", "weixin", "ARTICLE");
    for (let i = 0; i < 4; i++) expect((await checkPlatformLogin(weixin)).status).toBe("error");
  });

  it("recognizes the existing WeChat adapter's fallback token format", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('<script>var param = "&token=12345";</script>')),
    );
    await expect(checkPlatformLogin(platform("ARTICLE_WEIXIN", "weixin", "ARTICLE"))).resolves.toMatchObject({
      status: "authenticated",
    });
  });

  it("checks rednote login without parsing unrelated JavaScript state", async () => {
    const html = `<script>window.__INITIAL_STATE__={
      "other":{"user":{"loggedIn":true,"userInfo":{"user_id":"wrong"}},"set":new Set([])},
      "user":{"loggedIn":true,"userInfo":{"user_id":"valid","name":"undefined, } \\"quoted\\""},
        "nested":[undefined, {"value": undefined }, "undefined"]}
    }</script>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(html)),
    );
    await expect(checkPlatformLogin(platform("DYNAMIC_REDNOTE", "rednote"))).resolves.toMatchObject({
      status: "authenticated",
    });
  });

  it("distinguishes logged-out and malformed rednote data without granting access", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('<script>window.__INITIAL_STATE__={"user":{"loggedIn":false}}</script>'))
      .mockResolvedValueOnce(new Response('<script>window.__INITIAL_STATE__={"user":{"loggedIn":true}}</script>'))
      .mockResolvedValueOnce(
        new Response('<script>window.__INITIAL_STATE__={"user":{"loggedIn":true,"userInfo":{"user_id":{}}}}</script>'),
      )
      .mockResolvedValueOnce(
        new Response('<script>window.__INITIAL_STATE__={"other":{"user":{"loggedIn":true}}}</script>'),
      )
      .mockResolvedValueOnce(new Response('<script>window.__INITIAL_STATE__={"user":{"loggedIn":true</script>'));
    vi.stubGlobal("fetch", fetch);
    const rednote = platform("DYNAMIC_REDNOTE", "rednote");
    expect((await checkPlatformLogin(rednote)).status).toBe("unauthenticated");
    for (let i = 0; i < 4; i++) expect((await checkPlatformLogin(rednote)).status).toBe("error");
  });

  it("does not mistake a redirected regional site for a rednote session", async () => {
    const response = new Response('<script>window.__INITIAL_STATE__={"user":{"loggedIn":false}}</script>');
    Object.defineProperty(response, "url", { value: "https://www.rednote.com/" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response),
    );
    await expect(checkPlatformLogin(platform("DYNAMIC_REDNOTE", "rednote"))).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("其他站点"),
    });
  });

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

  it("keeps Bilibili and Weibo QR sessions independent and only grants access after live checks", async () => {
    await selectPublishPlatforms("VIDEO", ["VIDEO_WEIBO", "VIDEO_BILIBILI"]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          code: 0,
          data: {
            qrcode_key: "bili-key",
            url: "https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=bili-key",
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          retcode: 20000000,
          data: { qrid: "weibo-key", image: "https://v2.qr.weibo.cn/inf/gen?fixture" },
        }),
      )
      .mockResolvedValueOnce(Response.json({ code: 0, data: { code: 86101 } }))
      .mockResolvedValueOnce(Response.json({ retcode: 50114001 }))
      .mockResolvedValueOnce(Response.json({ code: 0, data: { code: 86090 } }))
      .mockResolvedValueOnce(Response.json({ code: 0, data: { code: 0 } }))
      .mockResolvedValueOnce(new Response('{"uid":12345}'));
    vi.stubGlobal("fetch", fetch);
    mocks.account.mockResolvedValue(null);
    const bili = await createBilibiliLoginQr();
    const weibo = await createWeiboLoginQr();
    expect(bili.qrUrl).toContain("account.bilibili.com/");
    await expect(pollLoginQr(bili.flowId)).resolves.toEqual({ status: "pending" });
    await expect(pollLoginQr(weibo.flowId)).resolves.toEqual({ status: "pending" });
    await expect(pollLoginQr(bili.flowId)).resolves.toEqual({ status: "scanned" });
    await expect(pollLoginQr(bili.flowId)).resolves.toEqual({ status: "verification-required" });
    expect((await readPublishWorkflow())?.configured).toBe(false);
    await expect(pollLoginQr(bili.flowId)).resolves.toEqual({ status: "expired" });
  });

  it("validates Bilibili QR responses and expires cancelled or expired flows", async () => {
    await selectPublishPlatforms("VIDEO", ["VIDEO_BILIBILI"]);
    const make = (url: string) => Response.json({ code: 0, data: { qrcode_key: "key", url } });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(make("https://evil.example/h5/account-h5/auth/scan-web?qrcode_key=key"))
      .mockResolvedValueOnce(make("https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=other"))
      .mockResolvedValueOnce(make("https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=key"))
      .mockResolvedValueOnce(Response.json({ code: 0, data: { code: 86038 } }));
    vi.stubGlobal("fetch", fetch);
    await expect(createBilibiliLoginQr()).rejects.toThrow("非预期");
    await expect(createBilibiliLoginQr()).rejects.toThrow("非预期");
    const qr = await createBilibiliLoginQr();
    await expect(pollLoginQr(qr.flowId)).resolves.toEqual({ status: "expired" });
    await expect(pollLoginQr(qr.flowId)).resolves.toEqual({ status: "expired" });
  });

  it("only grants Bilibili access after confirmation and a verified browser session", async () => {
    await selectPublishPlatforms("VIDEO", ["VIDEO_BILIBILI"]);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            code: 0,
            data: {
              qrcode_key: "key",
              url: "https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=key",
            },
          }),
        )
        .mockResolvedValueOnce(Response.json({ code: 0, data: { code: 0 } })),
    );
    mocks.account.mockResolvedValue({ provider: "bilibili", accountId: "123" });
    const qr = await createBilibiliLoginQr();
    expect((await readPublishWorkflow())?.configured).toBe(false);
    await expect(pollLoginQr(qr.flowId)).resolves.toEqual({ status: "authenticated" });
    expect((await readPublishWorkflow())?.configured).toBe(true);
  });

  it("does not restore access when a Bilibili QR poll finishes after platform selection changes", async () => {
    await selectPublishPlatforms("VIDEO", ["VIDEO_BILIBILI"]);
    let finishPoll: (response: Response) => void = () => {
      throw new Error("poll not started");
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          code: 0,
          data: { qrcode_key: "key", url: "https://account.bilibili.com/h5/account-h5/auth/scan-web?qrcode_key=key" },
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finishPoll = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetch);
    const qr = await createBilibiliLoginQr();
    const pending = pollLoginQr(qr.flowId);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await selectPublishPlatforms("VIDEO", ["VIDEO_BILIBILI"]);
    finishPoll(Response.json({ code: 0, data: { code: 0 } }));
    await expect(pending).resolves.toEqual({ status: "expired" });
    expect(mocks.account).not.toHaveBeenCalled();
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
