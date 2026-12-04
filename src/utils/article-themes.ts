export const WENYAN_THEMES = [
  "original",
  "default",
  "orangeheart",
  "rainbow",
  "lapis",
  "pie",
  "maize",
  "purple",
  "phycat",
] as const;

export const ARTICLE_THEME_GROUPS = [
  "editorial",
  "magazine",
  "notebook",
  "comics",
  "literary",
  "lifestyle",
  "brand",
  "knowledge",
  "wenyan",
] as const;
export type ArticleThemeGroup = (typeof ARTICLE_THEME_GROUPS)[number];
type HeadingTreatment = "rule" | "number" | "band" | "frame" | "center" | "side" | "underline" | "topline";

interface PublisherTheme {
  group: Exclude<ArticleThemeGroup, "wenyan">;
  accent: string;
  tint: string;
  heading: HeadingTreatment;
  size: 17 | 18;
}

export const PUBLISHER_THEMES = {
  "editorial-ink": { group: "editorial", accent: "#252d3a", tint: "#f2f4f6", heading: "rule", size: 17 },
  "editorial-report": { group: "editorial", accent: "#1d4b68", tint: "#eef4f7", heading: "number", size: 17 },
  "editorial-brief": { group: "editorial", accent: "#873f36", tint: "#fbf1ee", heading: "side", size: 17 },
  "editorial-focus": { group: "editorial", accent: "#55502f", tint: "#f6f4ea", heading: "topline", size: 17 },
  "magazine-cover": { group: "magazine", accent: "#9b3434", tint: "#fbefee", heading: "number", size: 17 },
  "magazine-serif": { group: "magazine", accent: "#453831", tint: "#f6f2ec", heading: "center", size: 18 },
  "magazine-mono": { group: "magazine", accent: "#222222", tint: "#f2f2f2", heading: "frame", size: 17 },
  "magazine-arts": { group: "magazine", accent: "#65456e", tint: "#f5f0f7", heading: "band", size: 17 },
  "literary-paper": { group: "literary", accent: "#65513e", tint: "#f8f3eb", heading: "center", size: 18 },
  "literary-forest": { group: "literary", accent: "#35604c", tint: "#eff5ef", heading: "underline", size: 18 },
  "literary-dusk": { group: "literary", accent: "#67516c", tint: "#f5f0f6", heading: "rule", size: 18 },
  "literary-letter": { group: "literary", accent: "#795544", tint: "#faf3ed", heading: "topline", size: 18 },
  "lifestyle-sage": { group: "lifestyle", accent: "#3d6651", tint: "#eef5ee", heading: "band", size: 17 },
  "lifestyle-tea": { group: "lifestyle", accent: "#866036", tint: "#faf4e9", heading: "frame", size: 17 },
  "lifestyle-travel": { group: "lifestyle", accent: "#2c6372", tint: "#edf5f7", heading: "side", size: 17 },
  "lifestyle-food": { group: "lifestyle", accent: "#a04730", tint: "#fcf1e9", heading: "underline", size: 17 },
  "brand-cobalt": { group: "brand", accent: "#2553a0", tint: "#eef3fc", heading: "band", size: 17 },
  "brand-graphite": { group: "brand", accent: "#354052", tint: "#f0f2f6", heading: "number", size: 17 },
  "brand-jade": { group: "brand", accent: "#246558", tint: "#edf6f2", heading: "frame", size: 17 },
  "brand-rose": { group: "brand", accent: "#93445b", tint: "#fbf0f4", heading: "topline", size: 17 },
  "knowledge-blue": { group: "knowledge", accent: "#255c85", tint: "#eef5fa", heading: "number", size: 17 },
  "knowledge-ochre": { group: "knowledge", accent: "#7d5929", tint: "#faf5e8", heading: "side", size: 17 },
  "knowledge-teal": { group: "knowledge", accent: "#26665f", tint: "#edf6f4", heading: "band", size: 17 },
  "knowledge-study": { group: "knowledge", accent: "#4b508a", tint: "#f0f1fa", heading: "rule", size: 17 },
  "editorial-column": { group: "editorial", accent: "#343e48", tint: "#f2f3f5", heading: "topline", size: 17 },
  "editorial-letterpress": { group: "editorial", accent: "#604638", tint: "#f8f2eb", heading: "rule", size: 18 },
  "magazine-gallery": { group: "magazine", accent: "#3d544f", tint: "#f0f4f2", heading: "side", size: 17 },
  "magazine-minimal": { group: "magazine", accent: "#262626", tint: "#f4f4f4", heading: "topline", size: 17 },
  "literary-poetry": { group: "literary", accent: "#65526a", tint: "#f7f3f8", heading: "center", size: 18 },
  "lifestyle-postcard": { group: "lifestyle", accent: "#845543", tint: "#fcf3eb", heading: "frame", size: 17 },
  "brand-studio": { group: "brand", accent: "#314e69", tint: "#f0f4f8", heading: "rule", size: 17 },
  "knowledge-flashcards": { group: "knowledge", accent: "#65502d", tint: "#faf5e9", heading: "number", size: 17 },
  "notebook-grid": { group: "notebook", accent: "#3b5671", tint: "#eef4fb", heading: "side", size: 17 },
  "notebook-dots": { group: "notebook", accent: "#4f6551", tint: "#f0f6ee", heading: "underline", size: 17 },
  "notebook-margin": { group: "notebook", accent: "#8a4853", tint: "#fcf1f3", heading: "rule", size: 17 },
  "notebook-blueprint": { group: "notebook", accent: "#305f86", tint: "#edf4fa", heading: "frame", size: 17 },
  "notebook-cream": { group: "notebook", accent: "#735639", tint: "#f9f2e6", heading: "center", size: 18 },
  "notebook-memo": { group: "notebook", accent: "#655386", tint: "#f5f1fb", heading: "band", size: 17 },
  "comic-seamless": { group: "comics", accent: "#303947", tint: "#f2f4f7", heading: "center", size: 17 },
  "comic-panel": { group: "comics", accent: "#292d35", tint: "#f4f4f4", heading: "frame", size: 17 },
  "comic-bubble": { group: "comics", accent: "#345f78", tint: "#eef6fa", heading: "band", size: 17 },
  "comic-storyboard": { group: "comics", accent: "#704b37", tint: "#fbf3eb", heading: "number", size: 17 },
  "comic-pastel": { group: "comics", accent: "#76546d", tint: "#faf0f7", heading: "underline", size: 17 },
  "comic-bold": { group: "comics", accent: "#34302a", tint: "#fff3c9", heading: "band", size: 17 },
} as const satisfies Record<string, PublisherTheme>;

export type PublisherThemeId = keyof typeof PUBLISHER_THEMES;
export const ARTICLE_THEMES = [...(Object.keys(PUBLISHER_THEMES) as PublisherThemeId[]), ...WENYAN_THEMES] as const;
export type ArticleTheme = (typeof ARTICLE_THEMES)[number];

export function isPublisherTheme(theme: ArticleTheme): theme is PublisherThemeId {
  return Object.hasOwn(PUBLISHER_THEMES, theme);
}

export function getArticleThemeGroup(theme: ArticleTheme): ArticleThemeGroup {
  return isPublisherTheme(theme) ? PUBLISHER_THEMES[theme].group : "wenyan";
}

export function getArticleThemeLabel(theme: ArticleTheme): string {
  return chrome.i18n.getMessage(`articleThemeName_${theme.replaceAll("-", "_")}`);
}

export function getArticleThemeBackground(theme: ArticleTheme): ArticleBackground {
  const presets: Partial<Record<ArticleTheme, Partial<ArticleBackground>>> = {
    "notebook-grid": { pattern: "grid", color: "blue" },
    "notebook-dots": { pattern: "dots", color: "ivory" },
    "notebook-margin": { pattern: "ruled", color: "rose", spacing: 32 },
    "notebook-blueprint": { pattern: "engineering", color: "blue", spacing: 16 },
    "notebook-cream": { color: "ivory" },
    "notebook-memo": { pattern: "diagonal", color: "lavender" },
    "editorial-letterpress": { color: "ivory" },
    "lifestyle-postcard": { color: "ivory" },
    "comic-pastel": { color: "rose" },
    "comic-bold": { color: "ivory" },
  };
  return { ...DEFAULT_ARTICLE_BACKGROUND, ...presets[theme] };
}
import { type ArticleBackground, DEFAULT_ARTICLE_BACKGROUND } from "~utils/article-background";
