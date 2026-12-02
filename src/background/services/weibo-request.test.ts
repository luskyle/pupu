// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./publish-workflow", () => ({ assertPublishWorkflow: vi.fn(async () => undefined) }));
import {
  inspectWeiboSession,
  parseWeiboPage,
  publishWeiboPost,
  uploadWeiboImage,
  weiboRequestHeaders,
  weiboRequestMessageHandler,
} from "./weibo-request";

const origin = "moz-extension://12345678-1234-1234-1234-123456789abc/";
const html = '<script>window.$VERSION={};try{window.$CONFIG={"uid":12345,"user":{"name":"a}b"}}}catch(e){}</script>';

beforeEach(() => {
  const saved: Record<string, unknown> = {};
  vi.stubGlobal("browser", { runtime: { getBrowserInfo: vi.fn() } });
  vi.stubGlobal("chrome", {
    runtime: { id: "pupu@test", getURL: (file: string) => `${origin}${file}` },
    cookies: { get: vi.fn(async () => ({ value: "test-xsrf" })) },
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: saved[key] })),
        set: vi.fn(async (value: Record<string, unknown>) => {
          Object.assign(saved, value);
        }),
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Weibo background requests", () => {
  it("extracts only JSON configuration without executing the surrounding scripts", () => {
    expect(parseWeiboPage(html)).toEqual({ uid: 12345, user: { name: "a}b" } });
    expect(() => parseWeiboPage("<script>window.$CONFIG=alert(1)</script>")).toThrow("未提供登录配置");
  });

  it("only sets site headers on the extension's own background experiment requests", () => {
    const request = {
      url: "https://weibo.com/ajax/statuses/config",
      tabId: -1,
      originUrl: `${origin}_generated_background_page.html`,
      requestHeaders: [{ name: "Accept", value: "application/json" }],
    };
    expect(weiboRequestHeaders(request)?.requestHeaders).toEqual([
      { name: "Accept", value: "application/json" },
      { name: "Referer", value: "https://weibo.com/" },
      { name: "Origin", value: "https://weibo.com" },
    ]);
    expect(weiboRequestHeaders({ ...request, originUrl: "https://other.example/" })).toBeUndefined();
    expect(weiboRequestHeaders({ ...request, tabId: 3 })).toBeUndefined();
    expect(weiboRequestHeaders({ ...request, url: "https://weibo.com/ajax/statuses/destroy" })).toBeUndefined();
  });

  it("checks the real page and composer with browser-owned credentials", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: { emoticon: {} } }));
    vi.stubGlobal("fetch", fetch);
    await expect(inspectWeiboSession()).resolves.toEqual({
      authenticated: true,
      pageStatus: 200,
      composerStatus: 200,
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://weibo.com/",
      "https://weibo.com/ajax/statuses/config",
    ]);
    expect(fetch.mock.calls.every(([, options]) => options.credentials === "include")).toBe(true);
  });

  it("uploads the selected bytes and requires a platform image receipt without sending a post", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("test-image", { headers: { "Content-Type": "image/png" } }))
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockResolvedValueOnce(Response.json({ ret: true, pic: { pid: "test123" } }));
    vi.stubGlobal("fetch", fetch);
    const result = await uploadWeiboImage(`blob:${origin}image`);
    expect(result.uploaded).toEqual({ imageId: "test123", status: 200 });
    const [url, options] = fetch.mock.calls[3];
    expect(url).toBe("https://picupload.weibo.com/interface/pic_upload.php?app=miniblog&s=json&p=1&data=1");
    expect(options.method).toBe("POST");
    expect(await options.body.text()).toBe("test-image");
    expect(fetch.mock.calls.some(([url]) => url.includes("/statuses/update"))).toBe(false);
  });

  it("rejects expired authentication before requesting composer or uploading", async () => {
    const fetch = vi.fn(async () => new Response('<script>window.$CONFIG={"uid":""}</script>'));
    vi.stubGlobal("fetch", fetch);
    await expect(inspectWeiboSession()).rejects.toThrow("未检测到微博登录态");
    expect(fetch).toHaveBeenCalledOnce();
    await expect(uploadWeiboImage("https://example.com/image.png")).rejects.toThrow("本扩展中选择的图片");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects content-script callers even when their extension id matches", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const respond = vi.fn();
    expect(
      weiboRequestMessageHandler(
        { action: "PUPU_WEIBO_REQUEST_EXPERIMENT", operation: "inspect" },
        { id: "pupu@test", url: "https://weibo.com/" },
        respond,
      ),
    ).toBe(true);
    expect(respond).toHaveBeenCalledWith({ ok: false, error: expect.any(String) });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires explicit public confirmation before starting any submission", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(publishWeiboPost("test", "test123", crypto.randomUUID(), false)).rejects.toThrow("明确确认公开发送");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("submits once and verifies the returned post's text, image and public visibility", async () => {
    const content = "pupu publish test";
    const status = {
      idstr: "1234567",
      text_raw: `${content} \u200b\u200b\u200b`,
      pic_ids: ["test123"],
      visible: { type: 0 },
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: { idstr: "1234567" } }))
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockResolvedValueOnce(Response.json(status));
    vi.stubGlobal("fetch", fetch);
    const attemptId = crypto.randomUUID();
    const result = await publishWeiboPost(content, "test123", attemptId, true);
    expect(result.publication).toMatchObject({
      postId: "1234567",
      verified: true,
      textMatches: true,
      imageMatches: true,
      public: true,
    });
    const [, options] = fetch.mock.calls[2];
    expect(options.body.get("content")).toBe(content);
    expect(options.body.get("visible")).toBe("0");
    expect(JSON.parse(options.body.get("pic_id"))).toEqual([{ type: "pic", pid: "test123" }]);
    fetch
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockResolvedValueOnce(Response.json({ ...status, visible: { type: 1 } }));
    const repeated = await publishWeiboPost(content, "test123", attemptId, true);
    expect(repeated.publication?.verified).toBe(false);
    fetch
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockResolvedValueOnce(Response.json({ ...status, text_raw: `${content}!` }));
    const changed = await publishWeiboPost(content, "test123", attemptId, true);
    expect(changed.publication?.textMatches).toBe(false);
    expect(changed.publication?.verified).toBe(false);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/ajax/statuses/update"))).toHaveLength(1);
  });

  it("persistently blocks another submission when the first POST outcome is unknown", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(html))
      .mockResolvedValueOnce(Response.json({ ok: 1, data: {} }))
      .mockRejectedValueOnce(new Error("Connection interrupted"));
    vi.stubGlobal("fetch", fetch);
    await expect(publishWeiboPost("test", "test123", crypto.randomUUID(), true)).rejects.toThrow(
      "Connection interrupted",
    );
    await expect(publishWeiboPost("test", "test123", crypto.randomUUID(), true)).rejects.toThrow("尚未核实");
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
