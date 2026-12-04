// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { findReloadArticleCandidates } from "./article-import";

function file(path: string): File {
  const result = new File(["# Article"], path.split("/").pop() || "", { type: "text/markdown" });
  Object.defineProperty(result, "webkitRelativePath", { value: path });
  return result;
}

describe("article reload folder matching", () => {
  it("finds the current article when a parent or child folder is selected", () => {
    const original = file("research/posts/article.md");
    const parent = file("workspace/research/posts/article.md");
    const child = file("posts/article.md");
    expect(findReloadArticleCandidates([parent], original.webkitRelativePath)).toEqual([parent]);
    expect(findReloadArticleCandidates([child], original.webkitRelativePath)).toEqual([child]);
  });

  it("prefers an exact path and then the longest matching directory suffix", () => {
    const exact = file("root/posts/article.md");
    const movedRoot = file("new-root/posts/article.md");
    const unrelated = file("new-root/other/article.md");
    expect(findReloadArticleCandidates([unrelated, movedRoot, exact], exact.webkitRelativePath)).toEqual([exact]);
    expect(findReloadArticleCandidates([unrelated, movedRoot], exact.webkitRelativePath)).toEqual([movedRoot]);
  });

  it("does not arbitrarily pick between equally matching filenames", () => {
    const files = [file("new/one/article.md"), file("new/two/article.md")];
    expect(findReloadArticleCandidates(files, "root/article.md")).toEqual(files);
    expect(findReloadArticleCandidates(files, "root/missing.md")).toEqual([]);
  });

  it("handles changed directory roots, separators, and Unicode normalization", () => {
    const current = file("renamed/café.md");
    expect(findReloadArticleCandidates([current], "old\\cafe\u0301.md")).toEqual([current]);
  });
});
