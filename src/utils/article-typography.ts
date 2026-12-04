export function applyArticleTypography(root: HTMLElement, size = 17, lineHeight = 1.85): void {
  root.style.fontSize = `${size}px`;
  root.style.lineHeight = String(lineHeight);
  root.style.letterSpacing = "0";
  root.style.textAlign = "left";
  root.style.overflowWrap = "break-word";
  for (const element of root.querySelectorAll<HTMLElement>("p, li, blockquote")) {
    if (element.closest("pre, table")) continue;
    element.style.fontSize = `${size}px`;
    element.style.lineHeight = String(lineHeight);
    element.style.letterSpacing = "0";
    element.style.textAlign = "left";
  }
  for (const paragraph of root.querySelectorAll<HTMLElement>("p")) paragraph.style.margin = "0 0 1.15em";
  for (const item of root.querySelectorAll<HTMLElement>("li")) item.style.marginBottom = "0.5em";
  for (const element of root.querySelectorAll<HTMLElement>("pre, pre code")) {
    element.style.fontSize = "14px";
    element.style.lineHeight = "1.7";
    element.style.letterSpacing = "0";
  }
  for (const element of root.querySelectorAll<HTMLElement>("pre code *")) {
    element.style.fontSize = "inherit";
    element.style.lineHeight = "inherit";
  }
  for (const element of root.querySelectorAll<HTMLElement>("p > code, li > code")) element.style.fontSize = "0.9em";
}
