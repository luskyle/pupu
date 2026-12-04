import type { ArticleData } from "~sync/common";

export function getArticleValidationError(article: ArticleData, platforms: string[]): string | null {
  if (!article.title?.trim()) return "errorEnterTitle";
  const content = article.htmlContent || "";
  const text = content
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .trim();
  if (!text && !/<(?:img|video|audio)\b/i.test(content)) return "articleBodyRequired";
  if (platforms.includes("ARTICLE_WEIXIN") && !article.cover?.url) return "articleCoverRequired";
  return null;
}
