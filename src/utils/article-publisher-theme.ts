import { renderOriginalArticle } from "~utils/article-original";
import { PUBLISHER_THEMES, type PublisherThemeId } from "~utils/article-themes";
import { applyArticleTypography } from "~utils/article-typography";

const sans = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
const serif = '"Songti SC","Noto Serif CJK SC",SimSun,serif';

function addReadingCards(root: HTMLElement, accent: string, tint: string): void {
  let card: HTMLElement | undefined;
  for (const node of Array.from(root.childNodes)) {
    if (node instanceof HTMLElement && /^(H1|H2|HR)$/.test(node.tagName)) card = undefined;
    if (node instanceof HTMLElement && node.tagName === "H2") {
      card = root.ownerDocument.createElement("section");
      card.setAttribute("data-article-card", "");
      card.style.cssText = `margin:30px 0;padding:20px 18px;border:1px solid ${tint};border-left:3px solid ${accent};border-radius:8px;background:#ffffff`;
      root.insertBefore(card, node);
      node.style.marginTop = "0";
    }
    if (card) card.append(node);
  }
}

function styleComicArticle(root: HTMLElement, themeId: PublisherThemeId, accent: string, tint: string): void {
  const seamless = themeId === "comic-seamless";
  root.style.padding = seamless ? "0" : "12px 4px";
  for (const image of root.querySelectorAll<HTMLImageElement>("img")) {
    image.style.width = "100%";
    image.style.height = "auto";
    image.style.margin = "0";
    image.style.borderRadius = "0";
    image.style.objectFit = "contain";
  }
  for (const paragraph of root.querySelectorAll<HTMLElement>("p")) {
    if (paragraph.textContent?.trim() || !paragraph.querySelector("img")) continue;
    paragraph.style.cssText = `margin:0 0 ${seamless ? 0 : 32}px;padding:0;line-height:0;font-size:0`;
    for (const link of paragraph.querySelectorAll<HTMLElement>("a")) link.style.display = "block";
    if (themeId === "comic-panel" || themeId === "comic-bold") {
      paragraph.style.border = `2px solid ${accent}`;
      paragraph.style.boxShadow = `4px 4px 0 ${themeId === "comic-bold" ? accent : tint}`;
    } else if (themeId === "comic-pastel" || themeId === "comic-bubble") {
      paragraph.style.padding = "8px";
      paragraph.style.backgroundColor = "#fff";
      paragraph.style.border = `1px solid ${tint}`;
      paragraph.style.borderRadius = "18px";
    }
  }
  for (const [index, quote] of Array.from(root.querySelectorAll<HTMLElement>("blockquote")).entries()) {
    quote.style.cssText = `margin:24px 12px 36px;padding:18px 20px;border:1px solid ${accent};background:#fff;border-radius:20px 20px 20px 4px;color:#303947`;
    if (themeId === "comic-bubble" && index % 2) {
      quote.style.borderRadius = "20px 20px 4px 20px";
      quote.style.marginLeft = "32px";
      quote.style.marginRight = "0";
    }
    if (themeId === "comic-bold") {
      quote.style.backgroundColor = tint;
      quote.style.borderWidth = "2px";
      quote.style.borderRadius = "4px";
    }
  }
  for (const heading of root.querySelectorAll<HTMLElement>("h1,h2")) {
    if (seamless) {
      heading.style.marginLeft = "16px";
      heading.style.marginRight = "16px";
    }
    if (themeId === "comic-bold") {
      heading.style.backgroundColor = tint;
      heading.style.border = `2px solid ${accent}`;
      heading.style.padding = "16px";
    }
  }
  for (const rule of root.querySelectorAll<HTMLElement>("hr")) {
    rule.style.cssText = "border:0;height:32px;margin:0;background:transparent";
  }
}

export function renderPublisherArticle(markdown: string, themeId: PublisherThemeId): string {
  const theme = PUBLISHER_THEMES[themeId];
  const doc = new DOMParser().parseFromString(renderOriginalArticle(markdown), "text/html");
  const root = doc.body.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error("Article theme produced no content");
  const literary = theme.group === "literary";
  const magazine = theme.group === "magazine";
  root.style.fontFamily =
    literary || themeId === "magazine-serif" || themeId === "editorial-letterpress" ? serif : sans;
  root.style.color = "#24292f";
  root.style.padding = "16px 8px";
  for (const heading of root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6")) {
    const level = Number(heading.tagName.slice(1));
    heading.style.cssText = `font-size:${[30, 22, 20, 18, 17, 16][level - 1]}px;font-weight:700;line-height:1.5;margin:40px 0 18px;color:${theme.accent};overflow-wrap:break-word`;
    heading.style.fontFamily = magazine || literary ? serif : sans;
  }
  for (const title of root.querySelectorAll<HTMLElement>("h1")) {
    title.style.margin = "12px 0 28px";
    title.style.paddingBottom = "20px";
    title.style.letterSpacing = "0.02em";
    if (magazine) {
      title.style.fontSize = "32px";
      title.style.borderBottom = `3px double ${theme.accent}`;
    } else if (literary) {
      title.style.textAlign = "center";
      title.style.fontSize = "28px";
      title.style.padding = "20px 0";
    } else if (theme.group === "brand") {
      title.style.cssText += `;padding:28px 20px;background:${theme.accent};color:#fff;border:0;border-radius:6px`;
    } else {
      title.style.borderBottom = `1px solid ${theme.accent}`;
    }
  }
  for (const [index, heading] of Array.from(root.querySelectorAll<HTMLElement>("h2")).entries()) {
    switch (theme.heading) {
      case "rule":
        heading.style.borderBottom = `2px solid ${theme.accent}`;
        heading.style.paddingBottom = "12px";
        break;
      case "number": {
        const number = doc.createElement("span");
        number.textContent = String(index + 1).padStart(2, "0");
        number.style.cssText = `display:block;font-family:${sans};font-size:36px;line-height:1.2;font-weight:700;color:${theme.accent};margin-bottom:8px`;
        heading.prepend(number);
        break;
      }
      case "band":
        heading.style.backgroundColor = theme.tint;
        heading.style.padding = "12px 16px";
        heading.style.borderRadius = theme.group === "lifestyle" ? "14px 14px 14px 0" : "4px";
        break;
      case "frame":
        heading.style.border = `1px solid ${theme.accent}`;
        heading.style.padding = "12px 16px";
        heading.style.textAlign = "center";
        break;
      case "center":
        heading.style.textAlign = "center";
        heading.style.padding = "16px 0";
        heading.style.borderTop = `1px solid ${theme.accent}`;
        heading.style.borderBottom = `1px solid ${theme.accent}`;
        break;
      case "side":
        heading.style.borderLeft = `5px solid ${theme.accent}`;
        heading.style.paddingLeft = "14px";
        break;
      case "underline":
        heading.style.textDecoration = "underline";
        heading.style.textUnderlineOffset = "8px";
        heading.style.textDecorationColor = theme.accent;
        break;
      case "topline":
        heading.style.borderTop = `3px solid ${theme.accent}`;
        heading.style.paddingTop = "14px";
        break;
    }
  }
  for (const quote of root.querySelectorAll<HTMLElement>("blockquote")) {
    quote.style.cssText = `margin:24px 0;padding:18px 20px;background:${theme.tint};border-left:3px solid ${theme.accent};border-radius:0;color:#404854`;
    if (literary || magazine) {
      quote.style.borderLeft = "0";
      quote.style.borderTop = `1px solid ${theme.accent}`;
      quote.style.borderBottom = `1px solid ${theme.accent}`;
      quote.style.fontFamily = serif;
      quote.style.backgroundColor = literary ? "transparent" : theme.tint;
    } else if (theme.group === "brand" || theme.group === "lifestyle") {
      quote.style.borderRadius = "12px";
    }
  }
  for (const emphasis of root.querySelectorAll<HTMLElement>("strong,a")) emphasis.style.color = theme.accent;
  if (theme.group === "brand" || theme.group === "knowledge") {
    for (const emphasis of root.querySelectorAll<HTMLElement>("strong")) {
      emphasis.style.backgroundColor = theme.tint;
      emphasis.style.padding = "0 2px";
    }
  }
  if (theme.group === "brand") {
    for (const element of root.querySelectorAll<HTMLElement>("h1 *")) {
      element.style.color = "inherit";
      element.style.backgroundColor = "transparent";
    }
  }
  for (const image of root.querySelectorAll<HTMLElement>("img")) {
    image.style.borderRadius = theme.group === "lifestyle" ? "12px" : "0";
    image.style.display = "block";
    image.style.margin = "24px auto";
  }
  for (const cell of root.querySelectorAll<HTMLElement>("th")) {
    cell.style.backgroundColor = theme.tint;
    cell.style.color = theme.accent;
  }
  for (const rule of root.querySelectorAll<HTMLElement>("hr")) {
    rule.style.cssText = `border:0;border-top:1px ${literary ? "dashed" : "solid"} ${theme.accent};margin:36px 0`;
  }
  applyArticleTypography(root, theme.size, literary ? 1.95 : 1.85);
  const lead = root.querySelector<HTMLElement>(":scope > p");
  if (lead && !lead.querySelector("img")) {
    lead.style.fontSize = "18px";
    lead.style.lineHeight = "1.9";
    lead.style.color = "#475569";
    lead.style.marginBottom = "28px";
    if (magazine) lead.style.fontFamily = serif;
    if (theme.group === "editorial") {
      lead.style.borderLeft = `2px solid ${theme.accent}`;
      lead.style.paddingLeft = "14px";
    }
  }
  for (const paragraph of root.querySelectorAll<HTMLElement>("blockquote > p:last-child")) {
    paragraph.style.marginBottom = "0";
  }
  if (theme.group === "knowledge" || themeId === "notebook-memo" || themeId === "comic-storyboard") {
    addReadingCards(root, theme.accent, theme.tint);
  }
  if (theme.group === "notebook") {
    for (const heading of root.querySelectorAll<HTMLElement>("h1")) {
      heading.style.borderBottom = `1px dashed ${theme.accent}`;
      heading.style.fontSize = "28px";
    }
    for (const quote of root.querySelectorAll<HTMLElement>("blockquote")) {
      quote.style.border = `1px dashed ${theme.accent}`;
      quote.style.backgroundColor = "#ffffff";
      quote.style.borderRadius = "6px";
    }
  }
  if (themeId === "magazine-gallery" || themeId === "magazine-minimal") {
    for (const heading of root.querySelectorAll<HTMLElement>("h1")) {
      heading.style.border = "0";
      heading.style.fontFamily = sans;
      heading.style.fontSize = "34px";
      heading.style.fontWeight = "800";
      heading.style.color = "#24292f";
    }
  }
  if (themeId === "lifestyle-postcard") {
    root.style.border = `1px solid ${theme.accent}`;
    root.style.padding = "24px 18px";
    for (const image of root.querySelectorAll<HTMLElement>("img")) {
      image.style.border = "6px solid #fff";
      image.style.boxSizing = "border-box";
      image.style.boxShadow = "0 2px 8px #34302a18";
    }
  }
  if (themeId === "literary-poetry") {
    for (const paragraph of root.querySelectorAll<HTMLElement>("p")) {
      if (paragraph.closest("li,table")) continue;
      paragraph.style.textAlign = "center";
      paragraph.style.lineHeight = "2.1";
      paragraph.style.marginBottom = "2em";
    }
  }
  if (theme.group === "comics") styleComicArticle(root, themeId, theme.accent, theme.tint);
  return root.outerHTML;
}
