// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { getArticleCoverCandidates, resolveArticleImages } from "~utils/article-images";

describe("resolveArticleImages", () => {
  const files = [{ name: "图片 1.png", url: "blob:local-image", type: "image/png", size: 10 }];

  it("replaces local image paths, including encoded names, while preserving remote images", () => {
    const result = resolveArticleImages(
      '<p><img src="./images/%E5%9B%BE%E7%89%87%201.png" alt="local"><img src="https://example.com/a.png"></p>',
      files,
    );
    expect(result.missing).toEqual([]);
    expect(result.html).toContain('src="blob:local-image"');
    expect(result.html).toContain('src="https://example.com/a.png"');
    expect(result.html).toContain('alt="local"');
  });

  it("reports missing and invalid local paths without loading them as network URLs", () => {
    const result = resolveArticleImages('<img src="folder/missing.png"><img src="%xx.png"><img alt="empty">', files);
    expect(result.missing).toEqual(["folder/missing.png", "%xx.png", "empty"]);
    expect(result.html).not.toContain('src="folder/missing.png"');
  });

  it("matches decoded subpaths and does not confuse duplicate file names", () => {
    const files = [
      { name: "same.png", url: "blob:other", relativePath: "article/other/same.png" },
      { name: "same.png", url: "blob:correct", relativePath: "article/image/墨水屏阅读器/same.png" },
    ];
    const result = resolveArticleImages(
      '<img src="image/%E5%A2%A8%E6%B0%B4%E5%B1%8F%E9%98%85%E8%AF%BB%E5%99%A8/same.png">',
      files,
    );
    expect(result.missing).toEqual([]);
    expect(result.html).toContain('src="blob:correct"');
    expect(result.images.map((image) => image.url)).toEqual(["blob:correct"]);
  });

  it("reports ambiguous matches instead of choosing the wrong image", () => {
    const files = [
      { name: "same.png", url: "blob:first", relativePath: "first/same.png" },
      { name: "same.png", url: "blob:second", relativePath: "second/same.png" },
    ];
    const result = resolveArticleImages('<img src="image/%E5%9B%BE/same.png">', files);
    expect(result.missing).toEqual(["image/图/same.png"]);
    expect(result.html).not.toContain("src=");
  });

  it("resolves relative paths against the selected Markdown file, including parent directories", () => {
    const files = [
      { name: "same.png", url: "blob:wrong", relativePath: "root/other/image/same.png" },
      { name: "same.png", url: "blob:right", relativePath: "root/image/same.png" },
    ];
    const result = resolveArticleImages('<img src="../image/same.png">', files, "root/article/post.md");
    expect(result.missing).toEqual([]);
    expect(result.html).toContain('src="blob:right"');
  });

  it("does not substitute an unrelated image when the Markdown path has no exact match", () => {
    const files = [{ name: "same.png", url: "blob:wrong", relativePath: "root/elsewhere/same.png" }];
    const result = resolveArticleImages('<img src="image/same.png">', files, "root/article/post.md");
    expect(result.missing).toEqual(["image/same.png"]);
    expect(result.images).toEqual([]);
  });

  it("does not resolve paths that escape the authorized folder", () => {
    const files = [{ name: "same.png", url: "blob:local", relativePath: "root/same.png" }];
    const result = resolveArticleImages('<img src="../../root/same.png">', files, "root/article/post.md");
    expect(result.missing).toEqual(["../../root/same.png"]);
    expect(result.images).toEqual([]);
  });

  it("offers only resolved, referenced article images in document order", () => {
    const files = [
      { name: "local.png", url: "blob:local", relativePath: "root/local.png" },
      { name: "unused.png", url: "blob:unused", relativePath: "root/unused.png" },
    ];
    const resolved = resolveArticleImages(
      '<img src="local.png" alt="Local"><img src="https://example.com/remote.png" alt="Remote"><img src="local.png"><img src="missing.png"><img src="//example.com/other.png">',
      files,
      "root/post.md",
    );
    expect(getArticleCoverCandidates(resolved.html, files)).toEqual([
      { name: "local.png", label: "Local", url: "blob:local" },
      { name: undefined, label: "Remote", url: "https://example.com/remote.png" },
      { name: undefined, label: "", url: "https://example.com/other.png" },
    ]);
  });
});
