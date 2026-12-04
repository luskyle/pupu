// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ARTICLE_BACKGROUND } from "~utils/article-background";
import { renderArticleMarkdown } from "~utils/article-theme";
import type { ArticleData } from "./common";
import { processArticle } from "./publish-process";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("article media preparation", () => {
  const source = "https://example.com/expired.png?token=private";
  const article = {
    platforms: [{ name: "ARTICLE_WEIXIN" }],
    isAutoPublish: false,
    data: {
      title: "title",
      digest: "",
      htmlContent: `<p>content <img src="${source}"></p>`,
      markdownContent: `content ![image](${source})`,
      cover: null,
    },
  };

  it.each([
    ["404", async () => new Response("", { status: 404 }), "HTTP 404"],
    [
      "network failure",
      async () => {
        throw new TypeError("NetworkError");
      },
      "NetworkError",
    ],
    [
      "non-image response",
      async () => new Response("error", { headers: { "content-type": "text/html" } }),
      "返回的内容不是可用图片",
    ],
  ])("skips a %s in both publishing representations without modifying the source", async (_, fetchImage, reason) => {
    vi.stubGlobal("fetch", vi.fn(fetchImage));
    const result = await processArticle(article);
    expect((result.data as ArticleData).htmlContent).not.toContain("<img");
    expect((result.data as ArticleData).markdownContent).toBe("content ");
    expect((result.origin as ArticleData).htmlContent).not.toContain("<img");
    expect((result.origin as ArticleData).markdownContent).toBe("content ");
    expect(result.skippedArticleImages).toEqual([`第 1 张图片（https://example.com/expired.png）：${reason}`]);
    expect(article.data.markdownContent).toContain(source);
    expect(article.data.htmlContent).toContain(source);
  });

  it("skips preview failures without fetching them and preserves other images", async () => {
    const fetchImage = vi.fn(async () => new Response("image", { headers: { "content-type": "image/png" } }));
    vi.stubGlobal("fetch", fetchImage);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:prepared");
    const input = {
      ...article,
      data: {
        ...article.data,
        htmlContent: '<p>text <img><img src="https://example.com/good.png"></p>',
        markdownContent: "text ![missing](missing.png) ![good](https://example.com/good.png)",
        imageSources: ["missing.png", "https://example.com/good.png"],
        unavailableImageIndexes: [0],
      },
    };
    const result = await processArticle(input);
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect((result.data as ArticleData).htmlContent).toContain('src="blob:prepared"');
    expect((result.data as ArticleData).markdownContent).toContain("![good](blob:prepared)");
    expect((result.origin as ArticleData).markdownContent).not.toContain("missing.png");
    expect(result.skippedArticleImages).toEqual(["第 1 张图片（missing.png）：预览无法显示"]);
    expect((result.data as ArticleData).imageSources).toBeUndefined();
    expect((result.origin as ArticleData).unavailableImageIndexes).toBeUndefined();
    expect(input.data.markdownContent).toContain("missing.png");
  });

  it("fails safely when the Markdown and HTML images cannot be aligned", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    await expect(
      processArticle({ ...article, data: { ...article.data, markdownContent: "different" } }),
    ).rejects.toThrow("无法安全定位失效图片");
  });

  it("skips a local image whose temporary URL expires after preview", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("NetworkError");
      }),
    );
    const result = await processArticle({
      ...article,
      data: {
        ...article.data,
        htmlContent: '<p>text <img src="blob:expired"></p>',
        markdownContent: "text ![local](local.png)",
        imageSources: ["local.png"],
        images: [{ name: "local.png", url: "blob:expired" }],
      },
    });
    expect((result.data as ArticleData).images).toEqual([]);
    expect((result.origin as ArticleData).markdownContent).toBe("text ");
    expect(result.skippedArticleImages).toEqual(["第 1 张图片（local.png）：NetworkError"]);
  });

  it("does not publish an empty body after skipping its only image", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    await expect(
      processArticle({
        ...article,
        data: { ...article.data, htmlContent: `<img src="${source}">`, markdownContent: `![image](${source})` },
      }),
    ).rejects.toThrow("跳过失效图片后正文为空");
  });

  it("still reports an unavailable required cover", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("NetworkError");
      }),
    );
    const data = {
      ...article,
      data: { ...article.data, htmlContent: "<p>text</p>", cover: { name: "cover.png", url: "blob:expired" } },
    };
    await expect(processArticle(data)).rejects.toThrow("读取文章封面失败，请重新选择封面或检查网络");
  });

  it.each(["original", "orangeheart", "magazine-cover", "literary-paper", "brand-cobalt"] as const)(
    "preserves %s inline styles during media conversion",
    async (theme) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("image", { headers: { "content-type": "image/png" } })),
      );

      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:prepared");
      const markdown =
        "# Heading\n\n## Subheading\n\nText **bold**.\n\n> Quote\n\n- item\n\n```js\nconst a = 1;\n```\n\n![image](https://example.com/image.png)";
      const html = await renderArticleMarkdown(markdown, theme);
      const result = await processArticle({
        ...article,
        data: { ...article.data, htmlContent: html, markdownContent: markdown },
      });
      const before = new DOMParser().parseFromString(html, "text/html");
      const after = new DOMParser().parseFromString((result.data as ArticleData).htmlContent, "text/html");
      const selectors = "section, h1, h2, span, p, strong, blockquote, ul, li, pre, code, img";
      expect(Array.from(after.querySelectorAll(selectors), (element) => element.getAttribute("style"))).toEqual(
        Array.from(before.querySelectorAll(selectors), (element) => element.getAttribute("style")),
      );
      expect(after.querySelector("img")?.getAttribute("src")).toBe("blob:prepared");
    },
  );

  it("keeps configurable paper, comic panel styling and image order when a panel is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response("image", {
            status: url.endsWith("bad.png") ? 404 : 200,
            headers: { "content-type": "image/png" },
          }),
      ),
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:prepared");
    const markdown =
      "# Comic\n\n![first](https://example.com/first.png)\n\n![bad](https://example.com/bad.png)\n\n![last](https://example.com/last.png)";
    const html = await renderArticleMarkdown(markdown, "comic-panel", {
      ...DEFAULT_ARTICLE_BACKGROUND,
      pattern: "dots",
      color: "ivory",
    });
    const result = await processArticle({
      ...article,
      data: { ...article.data, htmlContent: html, markdownContent: markdown },
    });
    const doc = new DOMParser().parseFromString((result.data as ArticleData).htmlContent, "text/html");
    expect(doc.body.firstElementChild?.getAttribute("style")).toContain("radial-gradient(");
    expect(Array.from(doc.querySelectorAll("img"), (image) => image.alt)).toEqual(["first", "last"]);
    expect(doc.querySelector("img")?.parentElement?.style.borderWidth).toBe("2px");
    expect((result.data as ArticleData).markdownContent).not.toContain("![bad]");
    expect(markdown).toContain("![bad]");
  });
});
