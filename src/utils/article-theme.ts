import type { createWenyanCore } from "@wenyan-md/core";
import { type ArticleBackground, applyArticleBackground } from "~utils/article-background";
import { renderOriginalArticle } from "~utils/article-original";
import { renderPublisherArticle } from "~utils/article-publisher-theme";
import { type ArticleTheme, getArticleThemeBackground, isPublisherTheme } from "~utils/article-themes";
import { applyArticleTypography } from "~utils/article-typography";
import { sanitizeHtml } from "~utils/sanitize";

let wenyanCore: Awaited<ReturnType<typeof createWenyanCore>> | undefined;

async function renderTheme(markdown: string, theme: ArticleTheme): Promise<string> {
  if (theme === "original") return renderOriginalArticle(markdown);
  if (isPublisherTheme(theme)) return renderPublisherArticle(markdown, theme);

  const { createWenyanCore } = await import("@wenyan-md/core");
  const core = wenyanCore ?? (await createWenyanCore({ isConvertMathJax: false, isWechat: true }));
  wenyanCore = core;
  const container = document.createElement("div");
  container.style.color = "#24292f";
  // Wenyan's CSS selectors need #wenyan to be a descendant of the element passed to its applier.
  const content = document.createElement("section");
  content.id = "wenyan";
  content.innerHTML = sanitizeHtml(await core.renderMarkdown(markdown));
  container.append(content);
  const html = sanitizeHtml(
    await core.applyStylesWithTheme(container, {
      themeId: theme,
      isMacStyle: false,
      isAddFootnote: false,
    }),
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.body.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error("Article theme produced no content");
  applyArticleTypography(root, 16);
  return root.outerHTML;
}

export async function renderArticleMarkdown(
  markdown: string,
  theme: ArticleTheme,
  background?: ArticleBackground,
): Promise<string> {
  return applyArticleBackground(
    await renderTheme(markdown, theme),
    background ?? getArticleThemeBackground(theme),
    theme === "comic-seamless",
  );
}
