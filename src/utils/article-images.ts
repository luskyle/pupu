import type { FileData } from "~sync/common";

export interface ArticleImage extends FileData {
  relativePath?: string;
}

export interface ArticleCoverCandidate {
  url: string;
  label: string;
  name?: string;
}

export function getArticleCoverCandidates(html: string, files: ArticleImage[]): ArticleCoverCandidate[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const seen = new Set<string>();
  const candidates: ArticleCoverCandidate[] = [];
  for (const image of doc.querySelectorAll("img")) {
    const src = image.getAttribute("src");
    if (!src || !/^(https?:|data:image\/|blob:|\/\/)/i.test(src)) continue;
    const url = src.startsWith("//") ? `https:${src}` : src;
    if (seen.has(url)) continue;
    seen.add(url);
    const file = files.find((item) => item.url === src);
    candidates.push({ url, name: file?.name, label: image.getAttribute("alt")?.trim() || file?.name || "" });
  }
  return candidates;
}

export function resolveArticleImages(
  html: string,
  files: ArticleImage[],
  markdownPath?: string,
): { html: string; missing: string[]; images: ArticleImage[]; sources: string[]; missingIndexes: number[] } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const missing = new Set<string>();
  const used = new Set<ArticleImage>();
  const sources: string[] = [];
  const missingIndexes: number[] = [];

  for (const image of doc.querySelectorAll("img")) {
    const src = image.getAttribute("src");
    const index = sources.push(src || "") - 1;
    if (!src) {
      missing.add(image.getAttribute("alt") || "(missing src)");
      missingIndexes.push(index);
      continue;
    }
    if (/^(https?:|data:|blob:|\/\/)/i.test(src)) continue;
    let path: string;
    try {
      path = decodeURIComponent(src.split(/[?#]/, 1)[0])
        .replace(/\\/g, "/")
        .replace(/^(\.\/)+/, "");
    } catch {
      missing.add(src);
      missingIndexes.push(index);
      image.removeAttribute("src");
      continue;
    }
    const name = path.slice(path.lastIndexOf("/") + 1);
    const candidates = files.filter((item) => item.name === name);
    let matches: ArticleImage[];
    if (markdownPath) {
      const base = markdownPath.replace(/\\/g, "/").split("/").slice(0, -1);
      let valid = !path.startsWith("/");
      for (const part of path.split("/")) {
        if (part === "..") {
          if (base.length <= 1) valid = false;
          else base.pop();
        } else if (part && part !== ".") base.push(part);
      }
      const resolved = base.join("/");
      matches = valid ? candidates.filter((item) => item.relativePath?.replace(/\\/g, "/") === resolved) : [];
      if (valid && matches.length === 0) matches = candidates.filter((item) => !item.relativePath);
    } else {
      matches = candidates.filter((item) => {
        const filePath = item.relativePath?.replace(/\\/g, "/");
        return filePath && (filePath === path || filePath.endsWith(`/${path}`) || path.endsWith(`/${filePath}`));
      });
    }
    const file =
      matches.length === 1
        ? matches[0]
        : !markdownPath && matches.length === 0 && candidates.length === 1
          ? candidates[0]
          : null;
    if (file) {
      image.setAttribute("src", file.url);
      used.add(file);
    } else {
      missing.add(path);
      missingIndexes.push(index);
      image.removeAttribute("src");
    }
  }

  return { html: doc.body.innerHTML, missing: [...missing], images: [...used], sources, missingIndexes };
}

export function articleImagePreview(
  html: string,
  sources: string[],
  broken: ReadonlySet<number>,
  label: string,
): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const [index, image] of Array.from(doc.querySelectorAll("img")).entries()) {
    if (!broken.has(index)) {
      image.setAttribute("data-article-image-index", String(index));
      image.setAttribute("loading", "eager");
      continue;
    }
    const placeholder = doc.createElement("span");
    placeholder.className = "article-broken-image";
    placeholder.setAttribute("data-article-broken-image", String(index));
    placeholder.setAttribute("role", "img");
    const source = sources[index]?.split(/[?#]/, 1)[0] || "";
    const detail = image.getAttribute("alt") || source;
    placeholder.textContent = `${label} ${index + 1}${detail ? `：${detail}` : ""}`;
    image.replaceWith(placeholder);
  }
  return doc.body.innerHTML;
}
