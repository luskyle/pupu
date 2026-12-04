import { applyArticleTypography } from "~utils/article-typography";
import { renderMarkdownSafely } from "~utils/sanitize";

const styles: [string, string][] = [
  ["h1, h2, h3, h4, h5, h6", "font-weight:700;line-height:1.3;margin:0.9em 0 0.5em"],
  ["h1", "font-size:28px"],
  ["h2", "font-size:24px"],
  ["h3", "font-size:20px"],
  ["h4", "font-size:17.6px"],
  ["h5", "font-size:16px"],
  ["h6", "font-size:16px"],
  ["p", "margin:0.5em 0"],
  ["ul", "list-style-type:disc;margin:0.5em 0;padding-left:1.5em"],
  ["ol", "list-style-type:decimal;margin:0.5em 0;padding-left:1.5em"],
  ["li", "margin:0.25em 0"],
  [
    "blockquote",
    "margin:0.75em 0;border-left:3px solid #006fee;border-radius:0 8px 8px 0;padding:0.25em 1em;background:#f1f5f9;color:#475569",
  ],
  [
    "pre",
    "margin:0.75em 0;padding:0.75em 1em;border-radius:8px;background:#f1f5f9;overflow-x:auto;font-size:0.85em;white-space:pre",
  ],
  ["code", "font-family:monospace;padding:0.15em 0.4em;border-radius:4.8px;background:#f1f5f9;font-size:0.9em"],
  ["pre code", "padding:0;background:transparent"],
  ["a", "color:#006fee;text-decoration:underline"],
  ["img", "max-width:100%;height:auto;border-radius:8px"],
  ["hr", "margin:1em 0;border:0;border-top:1px solid #e4e4e7"],
  ["table", "border-collapse:collapse;margin:0.75em 0"],
  ["th, td", "border:1px solid #e4e4e7;padding:0.4em 0.75em"],
  ["th, strong", "font-weight:700"],
  ["em", "font-style:italic"],
  ["del", "text-decoration:line-through"],
];

export function renderOriginalArticle(markdown: string): string {
  const root = document.createElement("section");
  root.style.cssText = "font-family:system-ui,sans-serif;color:#24292f;word-break:break-word";
  root.innerHTML = renderMarkdownSafely(markdown);
  const existing = new Map(
    Array.from(root.querySelectorAll<HTMLElement>("[style]"), (element) => [element, element.style.cssText]),
  );
  for (const [selector, css] of styles) {
    for (const element of root.querySelectorAll<HTMLElement>(selector)) {
      element.style.cssText += `;${css}`;
    }
  }
  for (const [element, css] of existing) element.style.cssText += `;${css}`;
  applyArticleTypography(root);
  return root.outerHTML;
}
