// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncData } from "../common";
import { DynamicWeibo } from "./weibo";

const data: SyncData = {
  platforms: [{ name: "DYNAMIC_WEIBO" }],
  isAutoPublish: false,
  data: {
    title: "标题",
    content: "正文",
    tags: ["话题"],
    images: [
      { name: "first.png", url: "blob:first", type: "image/png" },
      { name: "second.jpg", url: "blob:second", type: "image/jpeg" },
    ],
    videos: [],
  },
};

// 与 chrome.scripting.executeScript 一样，只执行函数源码，不携带模块闭包。
const injectedWeibo = new Function(`return (${DynamicWeibo.toString()})`)() as typeof DynamicWeibo;

function completeUploads() {
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div><img src="https://example.com/first.png"><i title="删除"></i></div><div><img src="https://example.com/second.jpg"><i title="删除"></i></div>',
  );
  for (const image of document.querySelectorAll("img")) {
    Object.defineProperties(image, {
      complete: { value: true },
      naturalWidth: { value: 100 },
    });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `
    <textarea placeholder="有什么新鲜事想分享给大家？"></textarea>
    <input type="file" multiple>
    <button>发送</button>
  `;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["image"]) }));
  class TestDataTransfer {
    files: File[] = [];
    items = { add: (file: File) => this.files.push(file) };
  }
  vi.stubGlobal("DataTransfer", TestDataTransfer);
  Object.defineProperty(document.querySelector("input"), "files", { writable: true, value: [] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("微博动态注入", () => {
  it("序列化后填写正文并按顺序触发图片上传", async () => {
    const input = document.querySelector("input")!;
    const change = vi.fn(completeUploads);
    input.addEventListener("change", change);

    const pending = injectedWeibo(data);
    await vi.advanceTimersByTimeAsync(2200);
    await pending;

    expect(document.querySelector("textarea")?.value).toBe("标题\n正文 #话题#");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(Array.from(input.files ?? []).map((file) => [file.name, file.type])).toEqual([
      ["first.png", "image/png"],
      ["second.jpg", "image/jpeg"],
    ]);
    expect(change).toHaveBeenCalledOnce();
  });

  it("发送按钮可用时仍等待所有远程缩略图加载完成", async () => {
    let finished = false;
    const pending = injectedWeibo(data).then(() => {
      finished = true;
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(finished).toBe(false);

    completeUploads();
    await vi.advanceTimersByTimeAsync(500);
    await pending;
    expect(finished).toBe(true);
  });

  it("长时间上传没有截止，完成前不自动发送", async () => {
    const send = vi.fn();
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    document.querySelector("button")!.innerHTML = '<span class="woo-button-content">发送</span>';
    document.querySelector("button")!.addEventListener("click", send);
    let finished = false;
    const pending = injectedWeibo({ ...data, isAutoPublish: true }).then(() => {
      finished = true;
    });

    await vi.advanceTimersByTimeAsync(180_000);
    expect(finished).toBe(false);
    expect(send).not.toHaveBeenCalled();
    completeUploads();
    await vi.advanceTimersByTimeAsync(500);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(13_000);
    await pending;
    expect(send).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("官网短暂提示上传失败时立即停止，不继续自动发送", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const send = vi.fn();
    document.querySelector("button")!.addEventListener("click", send);
    document.querySelector("input")!.addEventListener("change", () => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div class="woo-toast-main" aria-hidden="false"><div class="woo-toast-body">上传图片失败:系统异常(-100)</div></div>',
      );
      setTimeout(() => document.querySelector(".woo-toast-main")?.remove(), 1500);
    });
    const failure = expect(injectedWeibo({ ...data, isAutoPublish: true })).rejects.toThrow(
      "上传图片失败:系统异常(-100)",
    );

    await vi.advanceTimersByTimeAsync(2000);
    await failure;
    expect(send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("远程缩略图加载失败时不会报告填充完成", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    document.querySelector("input")!.addEventListener("change", () => {
      document.body.insertAdjacentHTML(
        "beforeend",
        '<div><img src="https://example.com/broken.png"><i title="删除"></i></div>',
      );
      Object.defineProperties(document.querySelector("img"), {
        complete: { value: true },
        naturalWidth: { value: 0 },
      });
    });
    const failure = expect(injectedWeibo(data)).rejects.toThrow("微博图片无法加载");
    await vi.advanceTimersByTimeAsync(500);
    await failure;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("已有失败提示不会中断新的成功上传", async () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="woo-toast-main" aria-hidden="false"><div class="woo-toast-body">上传图片失败:系统异常(-100)</div></div>',
    );
    document.querySelector("input")!.addEventListener("change", completeUploads);
    const pending = injectedWeibo(data);
    await vi.advanceTimersByTimeAsync(500);
    await pending;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("序列化后图片获取失败仍能记录错误且不触发上传", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("图片获取失败"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const change = vi.fn();
    document.querySelector("input")!.addEventListener("change", change);

    await expect(injectedWeibo(data)).rejects.toThrow("图片获取失败");

    expect(error).toHaveBeenCalledWith("填入微博内容或上传图片时出错:", expect.any(Error));
    expect(change).not.toHaveBeenCalled();
  });

  it("图片请求返回错误时报告失败而不触发上传", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 404 } as Response);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const change = vi.fn();
    document.querySelector("input")!.addEventListener("change", change);

    await expect(injectedWeibo(data)).rejects.toThrow("读取图片失败: first.png (404)");
    expect(change).not.toHaveBeenCalled();
  });

  it("无图片时也能完成正文填充", async () => {
    await injectedWeibo({ ...data, data: { ...data.data, images: [], title: "", content: "纯文字" } });

    expect(document.querySelector("textarea")?.value).toBe("纯文字 #话题#");
    expect(fetch).not.toHaveBeenCalled();
  });
});
