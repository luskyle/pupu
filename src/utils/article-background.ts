export const ARTICLE_BACKGROUND_PATTERNS = ["none", "grid", "dots", "ruled", "engineering", "diagonal"] as const;
export const ARTICLE_PAPER_COLORS = ["white", "ivory", "mint", "blue", "rose", "lavender"] as const;
export const ARTICLE_GRID_SPACING = [16, 24, 32] as const;
export type ArticleBackground = {
  pattern: (typeof ARTICLE_BACKGROUND_PATTERNS)[number];
  color: (typeof ARTICLE_PAPER_COLORS)[number];
  spacing: (typeof ARTICLE_GRID_SPACING)[number];
  strong: boolean;
};

export const PAPER_COLORS = {
  white: "#ffffff",
  ivory: "#fbf7ed",
  mint: "#f1f7f2",
  blue: "#f1f6fc",
  rose: "#fcf3f4",
  lavender: "#f5f2fa",
} as const;

export const DEFAULT_ARTICLE_BACKGROUND: ArticleBackground = {
  pattern: "none",
  color: "white",
  spacing: 24,
  strong: false,
};

export function getArticleBackgroundStyle(background: ArticleBackground): Partial<CSSStyleDeclaration> {
  const { pattern, color, spacing, strong } = background;
  const ink = `rgba(71, 85, 105, ${strong ? 0.18 : 0.09})`;
  const line = `linear-gradient(${ink} 1px, transparent 1px)`;
  const vertical = `linear-gradient(90deg, ${ink} 1px, transparent 1px)`;
  let backgroundImage = "none";
  let backgroundSize = `${spacing}px ${spacing}px`;
  switch (pattern) {
    case "grid":
      backgroundImage = `${line}, ${vertical}`;
      break;
    case "dots":
      backgroundImage = `radial-gradient(circle, ${ink} 1px, transparent 1.2px)`;
      break;
    case "ruled":
      backgroundImage = line;
      break;
    case "engineering":
      backgroundImage = `${line}, ${vertical}, linear-gradient(rgba(71,85,105,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(71,85,105,0.04) 1px, transparent 1px)`;
      backgroundSize = `${spacing * 4}px ${spacing * 4}px, ${spacing * 4}px ${spacing * 4}px, ${spacing}px ${spacing}px, ${spacing}px ${spacing}px`;
      break;
    case "diagonal":
      backgroundImage = `repeating-linear-gradient(135deg, transparent, transparent ${spacing - 1}px, ${ink} ${spacing - 1}px, ${ink} ${spacing}px)`;
      backgroundSize = "auto";
      break;
  }
  return {
    backgroundColor: PAPER_COLORS[color],
    backgroundImage,
    backgroundSize,
    backgroundRepeat: "repeat",
    backgroundPosition: "0 0",
  };
}

export function applyArticleBackground(html: string, background: ArticleBackground, seamless = false): string {
  if (background.pattern === "none" && background.color === "white") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.body.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error("Article background has no content");
  Object.assign(root.style, getArticleBackgroundStyle(background));
  root.style.padding = seamless ? "0" : "24px 16px";
  root.style.boxSizing = "border-box";
  const wenyan = root.querySelector<HTMLElement>("#wenyan");
  if (wenyan) wenyan.style.backgroundColor = "transparent";
  return root.outerHTML;
}
