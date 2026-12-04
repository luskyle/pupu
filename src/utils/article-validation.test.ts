import { describe, expect, it } from "vitest";
import type { ArticleData } from "~sync/common";
import { getArticleValidationError } from "./article-validation";

describe("article validation", () => {
  const article: ArticleData = {
    title: "title",
    digest: "",
    htmlContent: "<p>text</p>",
    markdownContent: "text",
    cover: null,
  };

  it("requires a nonblank title and body", () => {
    expect(getArticleValidationError({ ...article, title: "  " }, [])).toBe("errorEnterTitle");
    expect(getArticleValidationError({ ...article, htmlContent: "<p>&nbsp; </p>" }, [])).toBe("articleBodyRequired");
    expect(getArticleValidationError({ ...article, htmlContent: '<p><img src="x"></p>' }, [])).toBeNull();
  });

  it("requires a cover only when publishing to WeChat", () => {
    expect(getArticleValidationError(article, ["ARTICLE_WEIXIN"])).toBe("articleCoverRequired");
    expect(getArticleValidationError(article, ["ARTICLE_ZHIHU"])).toBeNull();
    expect(
      getArticleValidationError({ ...article, cover: { name: "cover", url: "blob:cover" } }, ["ARTICLE_WEIXIN"]),
    ).toBeNull();
  });
});
