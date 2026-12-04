// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { removeBrokenArticleImages } from "./article-image-removal";
import { articleImagePreview, resolveArticleImages } from "./article-images";
import { renderMarkdownSafely } from "./sanitize";

describe("unavailable article images", () => {
  it("marks missing and failed images in place without touching healthy images", () => {
    const resolved = resolveArticleImages(
      '<p>before <img src="missing.png" alt="lost"> between <img src="https://example.com/broken.png?private=1"> after <img src="https://example.com/good.png"></p>',
      [],
    );
    const html = articleImagePreview(
      resolved.html,
      resolved.sources,
      new Set([...resolved.missingIndexes, 1]),
      "Unavailable",
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelectorAll("[data-article-broken-image]")).toHaveLength(2);
    expect(doc.body.textContent).toContain(
      "before Unavailable 1：lost between Unavailable 2：https://example.com/broken.png after",
    );
    expect(doc.querySelector("img")?.getAttribute("src")).toBe("https://example.com/good.png");
    expect(doc.querySelector("img")?.getAttribute("data-article-image-index")).toBe("2");
  });

  it("removes only selected image tokens from a publishing copy, including references and HTML", () => {
    const source = `# Title\r\n\r\n![missing][ref]\r\n\r\n[![linked](bad.png)](https://example.com)\r\n\r\n<img src="bad.png" alt="html">\r\n\r\n![good](good.png)\r\n\r\n\`![missing][ref]\`\r\n\r\n[ref]: bad.png\r\n`;
    const resolved = resolveArticleImages(renderMarkdownSafely(source), []);
    const result = removeBrokenArticleImages(source, resolved.sources, new Set([0, 1, 2]));
    expect(result).toContain("![good](good.png)");
    expect(result).toContain("`![missing][ref]`");
    expect(result).toContain("[ref]: bad.png");
    expect(result).toContain("[](https://example.com)");
    expect(result).not.toContain('<img src="bad.png"');
    expect(result).toContain("\r\n");
    expect(source).toContain("![missing][ref]");
  });

  it("rejects mismatched image order instead of deleting the wrong content", () => {
    expect(() =>
      removeBrokenArticleImages("![a](one.png) ![b](two.png)", ["two.png", "one.png"], new Set([0])),
    ).toThrow("Cannot safely locate");
  });

  it("ignores HTML comments and locates image tags inside multiline blockquotes", () => {
    const source = '<!-- <img src="bad.png"> -->\n\n> <div>\n> <img src="bad.png">\n> </div>\n\n![good](good.png)';
    const resolved = resolveArticleImages(renderMarkdownSafely(source), []);
    const result = removeBrokenArticleImages(source, resolved.sources, new Set([0]));
    expect(result).toBe('<!-- <img src="bad.png"> -->\n\n> <div>\n> \n> </div>\n\n![good](good.png)');
  });
});
