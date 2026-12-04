// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkArticleImages } from "./article-image-check";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("article image preflight", () => {
  it("reports HTTP errors immediately and checks each distinct remote URL only once", async () => {
    const fetchImage = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchImage);
    const result = vi.fn();
    await checkArticleImages(
      '<img src="https://example.com/a"><img src="https://example.com/a"><img src="//example.com/b"><img src="blob:local"><img>',
      new AbortController().signal,
      result,
    );
    expect(fetchImage).toHaveBeenCalledTimes(2);
    expect(result.mock.calls).toEqual([
      [0, "unavailable"],
      [1, "unavailable"],
      [2, "unavailable"],
    ]);
  });

  it("limits concurrency and reports all pending images as slow within eight seconds, never unavailable", async () => {
    vi.useFakeTimers();
    const fetchImage = vi.fn(
      (_url, { signal }: RequestInit) =>
        new Promise<Response>((_, reject) => {
          signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        }),
    );
    vi.stubGlobal("fetch", fetchImage);
    const result = vi.fn();
    const pending = checkArticleImages(
      Array.from({ length: 10 }, (_, index) => `<img src="https://example.com/${index}">`).join(""),
      new AbortController().signal,
      result,
    );
    expect(fetchImage).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(7999);
    expect(result).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(result.mock.calls).toEqual(Array.from({ length: 10 }, (_, index) => [index, "slow"]));
    expect(fetchImage).toHaveBeenCalledTimes(6);
  });

  it("cancels stale article checks without reporting failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url, { signal }: RequestInit) =>
          new Promise<Response>((_, reject) => {
            signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
          }),
      ),
    );
    const controller = new AbortController();
    const result = vi.fn();
    const pending = checkArticleImages('<img src="https://example.com/a">', controller.signal, result);
    controller.abort();
    await pending;
    expect(result).not.toHaveBeenCalled();
  });

  it("decodes successful responses and releases temporary preview URLs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("image", { headers: { "content-type": "image/png" } })),
    );
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        decode = () => Promise.resolve();
      },
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:check");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const result = vi.fn();
    await checkArticleImages('<img src="https://example.com/a">', new AbortController().signal, result);
    expect(result).toHaveBeenCalledWith(0, "available");
    expect(revoke).toHaveBeenCalledWith("blob:check");
  });
});
