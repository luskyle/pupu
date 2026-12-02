// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncData } from "../common";
import { DynamicRednote } from "./rednote";

vi.mock("~agent/title", () => ({ fillTitleWithAgent: vi.fn().mockResolvedValue(undefined) }));
vi.mock("~utils/logger", () => ({ logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const data: SyncData = {
  platforms: [{ name: "DYNAMIC_REDNOTE" }],
  isAutoPublish: true,
  data: {
    title: "测试标题",
    content: "正文",
    images: [{ name: "image.png", url: "blob:test", type: "image/png" }],
    videos: [],
  },
};

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<span class="title">上传图文</span><input type="file">';
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("image", { headers: { "Content-Type": "image/png" } })),
  );
  class TestDataTransfer {
    files: File[] = [];
    items = { add: (file: File) => this.files.push(file) };
  }
  vi.stubGlobal("DataTransfer", TestDataTransfer);
  const input = document.querySelector("input");
  if (input) Object.defineProperty(input, "files", { writable: true, value: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("小红书 Agent 试点执行边界", () => {
  it("即使任务开启自动发布，试点只填充，不发送提交消息", async () => {
    const post = vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_IS_UPLOAD_DONE") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: "XHS_IS_UPLOAD_DONE_RESULT",
              requestId: message.requestId,
              done: true,
            },
          }),
        );
      }
      if (message.type === "XHS_FILL_EDITOR") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: "XHS_FILL_EDITOR_RESULT",
              requestId: message.requestId,
              titleFilled: false,
              contentFilled: true,
            },
          }),
        );
      }
    });
    const pending = DynamicRednote(data, true, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(6000);
    await pending;
    expect(post.mock.calls.some(([message]) => message.type === "XHS_CLICK_PUBLISH")).toBe(false);
    const fill = post.mock.calls.find(([message]) => message.type === "XHS_FILL_EDITOR")?.[0];
    expect(fill.title).toBe("");
    expect(fill.content).toBe("正文");
  });
  it("已取消任务不会上传", async () => {
    const controller = new AbortController();
    controller.abort(new Error("用户停止"));
    await expect(DynamicRednote(data, true, controller.signal)).rejects.toThrow("用户停止");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("试点素材下载失败不能继续填写", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    const failure = expect(DynamicRednote(data, true)).rejects.toThrow("404");
    await vi.advanceTimersByTimeAsync(4000);
    await failure;
  });
  it("普通模式素材下载失败时不会发布不完整的内容", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    const post = vi.spyOn(window, "postMessage");
    const failure = expect(DynamicRednote(data)).rejects.toThrow("404");
    await vi.advanceTimersByTimeAsync(4000);
    await failure;
    expect(post).not.toHaveBeenCalled();
  });
  it("图文页已经选中时不重新切换，避免页面重建丢失文件", async () => {
    document.body.innerHTML =
      '<div class="creator-tab active"><span class="title">上传图文</span></div><input type="file">';
    const uploadClick = vi.fn();
    document.querySelector("span")?.addEventListener("click", uploadClick);
    const input = document.querySelector("input");
    if (input) Object.defineProperty(input, "files", { writable: true, value: [] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    const failure = expect(DynamicRednote(data)).rejects.toThrow("404");
    await vi.advanceTimersByTimeAsync(3000);
    await failure;
    expect(uploadClick).not.toHaveBeenCalled();
  });
  it("平台报告图片上传失败时不会填写或发布", async () => {
    const post = vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_IS_UPLOAD_DONE") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { type: "XHS_IS_UPLOAD_DONE_RESULT", requestId: message.requestId, failed: true },
          }),
        );
      }
    });
    const failure = expect(DynamicRednote(data)).rejects.toThrow("图片上传失败");
    await vi.advanceTimersByTimeAsync(6000);
    await failure;
    expect(post.mock.calls.find(([message]) => message.type === "XHS_IS_UPLOAD_DONE")?.[0].expectedCount).toBe(1);
    expect(post.mock.calls.some(([message]) => message.type === "XHS_FILL_EDITOR")).toBe(false);
  });
  it("Firefox 将图片数据交给页面环境创建文件", async () => {
    vi.stubGlobal("chrome", { runtime: { getURL: () => "moz-extension://test/" } });
    const post = vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_UPLOAD_IMAGES") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { type: "XHS_UPLOAD_IMAGES_RESULT", requestId: message.requestId, ok: true },
          }),
        );
      } else if (message.type === "XHS_IS_UPLOAD_DONE") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { type: "XHS_IS_UPLOAD_DONE_RESULT", requestId: message.requestId, failed: true },
          }),
        );
      }
    });
    const failure = expect(DynamicRednote(data)).rejects.toThrow("图片上传失败");
    await vi.advanceTimersByTimeAsync(6000);
    await failure;
    const upload = post.mock.calls.find(([message]) => message.type === "XHS_UPLOAD_IMAGES")?.[0];
    expect(upload.files[0]).toMatchObject({ name: "image.png", type: "image/png" });
    expect(upload.files[0].bytes.byteLength).toBe(5);
  });
  it("上传入口和普通发布按钮各只点击一次", async () => {
    const upload = document.querySelector("span");
    const publish = document.createElement("button");
    publish.textContent = "发布";
    document.body.appendChild(publish);
    const uploadClick = vi.fn();
    const publishClick = vi.fn();
    upload?.addEventListener("click", uploadClick);
    publish.addEventListener("click", publishClick);
    vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_IS_UPLOAD_DONE" || message.type === "XHS_FILL_EDITOR") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: `${message.type}_RESULT`,
              requestId: message.requestId,
              done: true,
              titleFilled: true,
              contentFilled: true,
            },
          }),
        );
      }
    });
    const pending = DynamicRednote(data);
    await vi.advanceTimersByTimeAsync(18000);
    await pending;
    expect(uploadClick).toHaveBeenCalledTimes(1);
    expect(publishClick).toHaveBeenCalledTimes(1);
  });
  it("发布桥接无响应时停止重试并提示确认平台结果", async () => {
    const post = vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_IS_UPLOAD_DONE" || message.type === "XHS_FILL_EDITOR") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: `${message.type}_RESULT`,
              requestId: message.requestId,
              done: true,
              titleFilled: true,
              contentFilled: true,
            },
          }),
        );
      }
    });
    const failure = expect(DynamicRednote(data)).rejects.toThrow("勿重复提交");
    await vi.advanceTimersByTimeAsync(12000);
    await failure;
    expect(post.mock.calls.filter(([message]) => message.type === "XHS_CLICK_PUBLISH")).toHaveLength(1);
  });
  it("桥接找到禁用按钮时继续等待，而不是当成已点击", async () => {
    let attempts = 0;
    vi.spyOn(window, "postMessage").mockImplementation((message) => {
      if (message.type === "XHS_IS_UPLOAD_DONE" || message.type === "XHS_FILL_EDITOR") {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: `${message.type}_RESULT`,
              requestId: message.requestId,
              done: true,
              titleFilled: true,
              contentFilled: true,
            },
          }),
        );
      } else if (message.type === "XHS_CLICK_PUBLISH") {
        attempts += 1;
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              type: "XHS_CLICK_PUBLISH_RESULT",
              requestId: message.requestId,
              found: true,
              clicked: attempts > 1,
            },
          }),
        );
      }
    });
    const pending = DynamicRednote(data);
    await vi.advanceTimersByTimeAsync(18000);
    await pending;
    expect(attempts).toBe(2);
  });
});
