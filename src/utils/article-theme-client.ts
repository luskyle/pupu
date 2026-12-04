import { renderOriginalArticle } from "~utils/article-original";
import { renderPublisherArticle } from "~utils/article-publisher-theme";
import { type ArticleTheme, getArticleThemeBackground, isPublisherTheme } from "~utils/article-themes";

type ThemeRenderer = (markdown: string, theme: ArticleTheme) => Promise<string>;

declare global {
  interface Window {
    pupuRenderArticleMarkdown?: ThemeRenderer;
  }
}

let rendererPromise: Promise<ThemeRenderer> | undefined;

function loadRenderer(): Promise<ThemeRenderer> {
  if (rendererPromise) return rendererPromise;
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = chrome.runtime.getURL("tabs/article-theme-renderer.html");
  rendererPromise = new Promise<ThemeRenderer>((resolve, reject) => {
    const timeout = window.setTimeout(() => fail(new Error("Article theme renderer timed out")), 30000);
    const fail = (error: Error) => {
      window.clearTimeout(timeout);
      frame.remove();
      reject(error);
    };
    frame.onerror = () => fail(new Error("Could not load article theme renderer"));
    frame.onload = () => {
      const render = frame.contentWindow?.pupuRenderArticleMarkdown;
      if (!render) {
        fail(new Error("Article theme renderer is unavailable"));
        return;
      }
      window.clearTimeout(timeout);
      resolve(render);
    };
    document.body.append(frame);
  }).catch((error) => {
    rendererPromise = undefined;
    throw error;
  });
  return rendererPromise;
}

export async function renderArticleMarkdown(
  markdown: string,
  theme: ArticleTheme,
  background?: ArticleBackground,
): Promise<string> {
  const html =
    theme === "original"
      ? renderOriginalArticle(markdown)
      : isPublisherTheme(theme)
        ? renderPublisherArticle(markdown, theme)
        : await (await loadRenderer())(markdown, theme);
  return applyArticleBackground(html, background ?? getArticleThemeBackground(theme), theme === "comic-seamless");
}
import { type ArticleBackground, applyArticleBackground } from "~utils/article-background";
