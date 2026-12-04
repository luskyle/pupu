// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  ARTICLE_BACKGROUND_PATTERNS,
  type ArticleBackground,
  DEFAULT_ARTICLE_BACKGROUND,
} from "~utils/article-background";
import { renderArticleMarkdown } from "~utils/article-theme";
import { renderArticleMarkdown as renderClientArticle } from "~utils/article-theme-client";
import { ARTICLE_THEMES, ARTICLE_THEME_GROUPS, PUBLISHER_THEMES, getArticleThemeGroup } from "~utils/article-themes";
import { renderMarkdownSafely } from "~utils/sanitize";
import en from "../../locales/en/messages.json";
import zh from "../../locales/zh_CN/messages.json";

describe("article themes", () => {
  const markdown = "# 标题\n\n正文 **强调**\n\n> 引用\n\n```js\nconst a = 1;\n```\n\n![图](https://example.com/a.png)";

  it("exports the original preview formatting as standalone inline HTML in both renderers", async () => {
    const source = `${markdown}\n\n- item\n\n| A | B |\n| - | - |\n| 1 | 2 |`;
    const html = await renderArticleMarkdown(source, "original");
    expect(await renderClientArticle(source, "original")).toBe(html);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelector("h1")?.style.fontSize).toBe("28px");
    expect(doc.querySelector("blockquote")?.style.borderLeftColor).toBe("rgb(0, 111, 238)");
    expect(doc.querySelector("ul")?.style.listStyleType).toBe("disc");
    expect(doc.querySelector("td")?.style.borderWidth).toBe("1px");
    expect(doc.querySelector("code")?.textContent).toContain("const a = 1");
    expect(doc.querySelector("section")?.style.color).toBe("rgb(36, 41, 47)");
    expect(html).not.toContain("var(--");
    expect(html).not.toContain("md-preview");
    expect(doc.body.textContent).toBe(
      new DOMParser().parseFromString(renderMarkdownSafely(source), "text/html").body.textContent,
    );
  });

  it("keeps explicit author formatting and sanitization in the original theme", async () => {
    const html = await renderArticleMarkdown(
      '<h2 style="color:#123456;font-size:30px" onclick="alert(1)">Heading</h2>',
      "original",
    );
    const heading = new DOMParser().parseFromString(html, "text/html").querySelector("h2");
    expect(heading?.style.fontSize).toBe("30px");
    expect(heading?.style.color).toBe("rgb(18, 52, 86)");
    expect(heading?.getAttribute("onclick")).toBeNull();
  });

  it("applies distinct inline themes to the article and preserves content", async () => {
    const first = await renderArticleMarkdown(markdown, "default");
    const second = await renderArticleMarkdown(markdown, "orangeheart");
    const doc = new DOMParser().parseFromString(first, "text/html");
    expect(first).not.toBe(second);
    expect(doc.querySelector("h1")?.getAttribute("style")).toBeTruthy();
    expect(doc.querySelector("blockquote")?.getAttribute("style")).toBeTruthy();
    expect(doc.querySelector("pre code")?.textContent?.replace(/\u00a0/g, " ")).toContain("const a = 1");
    expect(doc.querySelector("img")?.getAttribute("src")).toBe("https://example.com/a.png");
  });

  it("sanitizes untrusted Markdown before and after applying styles", async () => {
    const html = await renderArticleMarkdown(
      '<img src="https://example.com/a.png" onerror="alert(1)">\n\n<script>alert(2)</script>',
      "lapis",
    );
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("alert(");
  });

  it.each(ARTICLE_THEMES.filter((theme) => theme !== "original"))("renders the %s template", async (theme) => {
    const html = await renderArticleMarkdown(markdown, theme);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelector("h1")?.getAttribute("style")).toBeTruthy();
    expect(doc.querySelector("p")?.getAttribute("style")).toBeTruthy();
    expect(doc.body.firstElementChild?.getAttribute("style")).toContain("color: rgb(36, 41, 47)");
    const body = doc.querySelector("p");
    const size = Number.parseFloat(body?.style.fontSize || "");
    expect(size).toBeGreaterThanOrEqual(16);
    expect(size).toBeLessThanOrEqual(18);
    expect(Number.parseFloat(body?.style.lineHeight || "")).toBeGreaterThanOrEqual(1.8);
    expect(doc.querySelector("pre code")?.getAttribute("style")).toContain("font-size: 14px");
    expect(html).not.toContain("var(--");
    expect(Array.from(doc.querySelectorAll("img"), (image) => image.getAttribute("src"))).toEqual([
      "https://example.com/a.png",
    ]);
  });

  it("offers localized names and non-empty categories for the whole library", () => {
    for (const locale of [zh, en]) {
      const messages = new Map(Object.entries(locale));
      for (const theme of ARTICLE_THEMES) {
        expect(messages.get(`articleThemeName_${theme.replaceAll("-", "_")}`)?.message).toBeTruthy();
      }
      for (const group of ARTICLE_THEME_GROUPS) {
        expect(ARTICLE_THEMES.some((theme) => getArticleThemeGroup(theme) === group)).toBe(true);
        expect(messages.get(`articleThemeGroup_${group}`)?.message).toBeTruthy();
      }
    }
  });

  it("keeps all new accent colors readable on white and their tinted callout backgrounds", () => {
    const luminance = (hex: string) => {
      const channels =
        hex
          .slice(1)
          .match(/../g)
          ?.map((value) => {
            const channel = Number.parseInt(value, 16) / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          }) || [];
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    for (const theme of Object.values(PUBLISHER_THEMES)) {
      for (const background of ["#ffffff", theme.tint]) {
        expect((luminance(background) + 0.05) / (luminance(theme.accent) + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("uses genuinely different section structures rather than only changing accent colors", async () => {
    const numbered = new DOMParser().parseFromString(
      await renderArticleMarkdown("## A\n\nText\n\n## B", "magazine-cover"),
      "text/html",
    );
    const centered = new DOMParser().parseFromString(
      await renderArticleMarkdown("## A\n\nText", "literary-paper"),
      "text/html",
    );
    const band = new DOMParser().parseFromString(
      await renderArticleMarkdown("## A\n\nText", "brand-cobalt"),
      "text/html",
    );
    expect(Array.from(numbered.querySelectorAll("h2 > span"), (span) => span.textContent)).toEqual(["01", "02"]);
    expect(centered.querySelector("h2")?.style.textAlign).toBe("center");
    expect(centered.querySelector("h2")?.style.borderTopStyle).toBe("solid");
    expect(band.querySelector("h2")?.style.backgroundColor).toBeTruthy();
  });

  it("keeps emphasis and links readable inside a dark brand title block", async () => {
    const doc = new DOMParser().parseFromString(
      await renderArticleMarkdown("# **Brand** and [story](https://example.com)\n\nBody **emphasis**.", "brand-cobalt"),
      "text/html",
    );
    expect(doc.querySelector("h1")?.style.color).toBe("rgb(255, 255, 255)");
    for (const element of doc.querySelectorAll<HTMLElement>("h1 strong,h1 a")) {
      expect(element.style.color).toBe("inherit");
      expect(element.style.backgroundColor).toBe("transparent");
    }
    expect(doc.querySelector("p strong")?.getAttribute("style")).toContain("background-color:");
  });

  it.each(ARTICLE_BACKGROUND_PATTERNS)(
    "renders the %s paper without adding media or changing article content",
    async (pattern) => {
      const paper: ArticleBackground = {
        ...DEFAULT_ARTICLE_BACKGROUND,
        pattern,
        color: "ivory",
        spacing: 32,
        strong: true,
      };
      const html = await renderArticleMarkdown(markdown, "original", paper);
      expect(await renderClientArticle(markdown, "original", paper)).toBe(html);
      const doc = new DOMParser().parseFromString(html, "text/html");
      const root = doc.body.firstElementChild;
      expect(root?.getAttribute("style")).toContain("background-color: rgb(251, 247, 237)");
      expect(root?.getAttribute("style")).toContain(pattern === "none" ? "background-image: none" : "gradient(");
      expect(doc.body.textContent).toBe(
        new DOMParser().parseFromString(renderMarkdownSafely(markdown), "text/html").body.textContent,
      );
      expect(Array.from(doc.querySelectorAll("img"), (image) => image.getAttribute("src"))).toEqual([
        "https://example.com/a.png",
      ]);
      expect(html).not.toContain("url(");
    },
  );

  it("uses recommended notebook paper until an explicit background overrides it", async () => {
    const preset = await renderArticleMarkdown(markdown, "notebook-grid");
    expect(preset).toContain("linear-gradient(");
    expect(await renderClientArticle(markdown, "notebook-grid")).toBe(preset);
    const plain = await renderArticleMarkdown(markdown, "notebook-grid", DEFAULT_ARTICLE_BACKGROUND);
    expect(plain).not.toContain("gradient(");
    const wenyan = new DOMParser().parseFromString(
      await renderArticleMarkdown(markdown, "orangeheart", { ...DEFAULT_ARTICLE_BACKGROUND, pattern: "dots" }),
      "text/html",
    );
    expect(wenyan.body.firstElementChild?.getAttribute("style")).toContain("radial-gradient(");
    expect(wenyan.querySelector<HTMLElement>("#wenyan")?.style.backgroundColor).toBe("transparent");
  });

  it("joins image-only comic slices without gaps, cropping, duplication or reordering", async () => {
    const source =
      "# Story\n\n![a](https://example.com/a.png)\n\n[![b](https://example.com/b.png)](https://example.com)\n\n![c](https://example.com/c.png)\n\nCaption remains.";
    const paper: ArticleBackground = { ...DEFAULT_ARTICLE_BACKGROUND, pattern: "grid" };
    const html = await renderArticleMarkdown(source, "comic-seamless", paper);
    expect(await renderClientArticle(source, "comic-seamless", paper)).toBe(html);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(Array.from(doc.querySelectorAll("img"), (image) => image.src)).toEqual([
      "https://example.com/a.png",
      "https://example.com/b.png",
      "https://example.com/c.png",
    ]);
    for (const paragraph of doc.querySelectorAll<HTMLElement>("p")) {
      if (!paragraph.querySelector("img")) continue;
      expect(paragraph.style.marginBottom).toBe("0px");
      expect(paragraph.style.lineHeight).toBe("0");
      expect(paragraph.style.padding).toBe("0px");
    }
    for (const image of doc.querySelectorAll("img")) {
      expect(image.style.height).toBe("auto");
      expect(image.style.margin).toBe("0px");
      expect(Number.parseFloat(image.style.borderRadius)).toBe(0);
    }
    expect(doc.body.textContent).toContain("Caption remains.");
    expect(doc.body.firstElementChild?.getAttribute("style")).toContain("padding: 0px");
  });

  it.each([
    ["Chinese", zh.articleThemeSample.message],
    ["English", en.articleThemeSample.message],
  ])("renders standard Markdown and common extensions in the %s sample", async (_language, sample) => {
    for (const theme of [
      "original",
      "orangeheart",
      "editorial-ink",
      "magazine-cover",
      "literary-paper",
      "lifestyle-sage",
      "brand-cobalt",
      "knowledge-blue",
      "notebook-memo",
      "comic-seamless",
      "comic-storyboard",
    ] as const) {
      const html = await renderArticleMarkdown(sample.replaceAll("$1", "https://example.com/image.png"), theme);
      const doc = new DOMParser().parseFromString(html, "text/html");
      for (let level = 1; level <= 6; level++) expect(doc.querySelector(`h${level}`)).not.toBeNull();
      expect(doc.querySelectorAll("h1").length).toBeGreaterThanOrEqual(2);
      expect(doc.querySelectorAll("h2").length).toBeGreaterThanOrEqual(2);
      for (const selector of [
        "p",
        "em",
        "strong",
        "code",
        "pre code",
        "blockquote blockquote",
        "ul ul",
        "ol ol",
        "a[href='https://example.com']",
        "a[href^='mailto:']",
        "img[src='https://example.com/image.png']",
        "hr",
        "br",
        "kbd",
        "del",
        "table",
      ])
        expect(doc.querySelector(selector), `${theme}: ${selector}`).not.toBeNull();
      expect(doc.querySelectorAll("pre").length).toBeGreaterThanOrEqual(2);
      expect(doc.querySelectorAll("img").length).toBeGreaterThanOrEqual(2);
      expect(doc.body.textContent).toContain("*");
      expect(doc.body.textContent).toContain("©");
    }
  });
});
