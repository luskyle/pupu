import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { sanitizeHtml } from "~utils/sanitize";

type Node = ReturnType<typeof fromMarkdown>;

interface ImagePosition {
  source: string;
  start: number;
  end: number;
}

function visit(node: Node | Node["children"][number], callback: (node: Node | Node["children"][number]) => void): void {
  callback(node);
  if ("children" in node) {
    for (const child of node.children) visit(child, callback);
  }
}

export function removeBrokenArticleImages(markdown: string, sources: string[], broken: ReadonlySet<number>): string {
  const tree = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  const definitions = new Map<string, string>();
  visit(tree, (node) => {
    if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });

  const images: ImagePosition[] = [];
  visit(tree, (node) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === "image" || node.type === "imageReference") {
      const source = node.type === "image" ? node.url : definitions.get(node.identifier);
      if (source !== undefined) images.push({ source, start, end });
    } else if (node.type === "html") {
      const tagPattern = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
      const positions: { start: number; end: number }[] = [];
      let cursor = start;
      const annotated = node.value.replace(tagPattern, (tag) => {
        const tagStart = markdown.indexOf(tag, cursor);
        if (tagStart < cursor || tagStart + tag.length > end) {
          throw new Error("Cannot safely locate HTML image in Markdown");
        }
        cursor = tagStart + tag.length;
        const index = positions.push({ start: tagStart, end: cursor }) - 1;
        return tag.replace(/^<img\b/i, `$& data-pupu-source-index="${index}"`);
      });
      const html = new DOMParser().parseFromString(sanitizeHtml(annotated), "text/html");
      for (const image of html.querySelectorAll("img[data-pupu-source-index]")) {
        const position = positions[Number(image.getAttribute("data-pupu-source-index"))];
        if (!position) throw new Error("Cannot safely locate HTML image in Markdown");
        images.push({ source: image.getAttribute("src") || "", ...position });
      }
    }
  });

  if (
    images.length !== sources.length ||
    images.some((image, index) => image.source !== sources[index]) ||
    [...broken].some((index) => !Number.isInteger(index) || index < 0 || index >= images.length)
  ) {
    throw new Error("Cannot safely locate preview images in Markdown");
  }
  let result = markdown;
  for (const index of [...broken].sort((a, b) => b - a)) {
    const image = images[index];
    result = result.slice(0, image.start) + result.slice(image.end);
  }
  return result;
}
