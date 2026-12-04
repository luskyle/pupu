import { Button } from "@heroui/react";
import { useCallback, useEffect, useState } from "react";
import ArticlePhonePreview from "~components/Sync/ArticlePhonePreview";
import LightModal from "~components/Sync/Modals/LightModal";
import {
  ARTICLE_BACKGROUND_PATTERNS,
  ARTICLE_GRID_SPACING,
  ARTICLE_PAPER_COLORS,
  type ArticleBackground,
} from "~utils/article-background";
import { renderArticleMarkdown } from "~utils/article-theme-client";
import {
  ARTICLE_THEMES,
  ARTICLE_THEME_GROUPS,
  type ArticleTheme,
  getArticleThemeBackground,
  getArticleThemeGroup,
  getArticleThemeLabel,
} from "~utils/article-themes";
import { logger } from "~utils/logger";

const illustration =
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300"><rect width="600" height="300" fill="#e8f1f3"/><circle cx="460" cy="80" r="36" fill="#f3c782"/><path d="M0 260L150 110l115 125 85-85 160 150H0" fill="#87b5b1"/><path d="M200 300l150-160 165 160" fill="#568b8c"/></svg>';

const comicIllustrations = ["#e8f1f3", "#fbf0df", "#f0eafa"].map(
  (color, index) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="700" viewBox="0 0 600 700"><rect width="600" height="700" fill="${color}"/><circle cx="${110 + index * 160}" cy="130" r="55" fill="#f3cb78"/><path d="M0 540Q150 440 300 540T600 540V700H0" fill="#aac7bb"/><rect x="260" y="350" width="100" height="160" rx="45" fill="#657f9a"/><circle cx="310" cy="325" r="65" fill="#fbf8ef"/><circle cx="290" cy="320" r="5" fill="#303947"/><circle cx="330" cy="320" r="5" fill="#303947"/><path d="M295 345Q310 358 325 345" fill="none" stroke="#303947" stroke-width="4"/><rect x="335" y="195" width="210" height="70" rx="30" fill="#fff"/><text x="440" y="240" text-anchor="middle" font-family="sans-serif" font-size="26" fill="#303947">${["A new day.", "Take a pause.", "Here we go!"][index]}</text><text x="35" y="650" font-family="sans-serif" font-size="40" fill="#405565">0${index + 1}</text></svg>`)}`,
);

export default function ArticleThemePicker({
  selected,
  selectedBackground,
  onSelect,
  onClose,
}: {
  selected: ArticleTheme;
  selectedBackground?: ArticleBackground;
  onSelect: (theme: ArticleTheme, background?: ArticleBackground) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(selected);
  const [background, setBackground] = useState(selectedBackground);
  const [group, setGroup] = useState(getArticleThemeGroup(selected));
  const [preview, setPreview] = useState<{ theme: ArticleTheme; background?: ArticleBackground; html: string } | null>(
    null,
  );
  const [errorTheme, setErrorTheme] = useState<ArticleTheme | null>(null);
  const [imageError, setImageError] = useState(false);
  const revealChoice = useCallback(
    (element: HTMLButtonElement | null) => element?.scrollIntoView({ block: "nearest" }),
    [],
  );

  useEffect(() => {
    let active = true;
    setErrorTheme(null);
    setImageError(false);
    const image = `data:image/svg+xml,${encodeURIComponent(illustration)}`;
    const story =
      getArticleThemeGroup(choice) === "comics"
        ? chrome.i18n.getMessage("articleThemeComicSample", comicIllustrations)
        : chrome.i18n.getMessage("articleThemeEditorialSample", [image]);
    const sample = `${story}\n\n${chrome.i18n.getMessage("articleThemeSample", [image])}`;
    void renderArticleMarkdown(sample, choice, background)
      .then((html) => {
        if (active) setPreview({ theme: choice, background, html });
      })
      .catch((error) => {
        logger.error(`主题预览失败: ${choice}`, error);
        if (active) setErrorTheme(choice);
      });
    return () => {
      active = false;
    };
  }, [choice, background]);

  const paper = background ?? getArticleThemeBackground(choice);
  const ready = preview?.theme === choice && preview.background === background && errorTheme !== choice;
  return (
    <LightModal
      isOpen
      onClose={onClose}
      title={chrome.i18n.getMessage("articleThemePickerTitle")}
      maxWidth="max-w-4xl"
      footer={
        <>
          <Button variant="light" onPress={onClose}>
            {chrome.i18n.getMessage("optionsCancel")}
          </Button>
          <Button color="primary" isDisabled={!ready} onPress={() => onSelect(choice, background)}>
            {chrome.i18n.getMessage("articleThemeApply")}
          </Button>
        </>
      }>
      <div className="article-theme-picker">
        <div
          className="article-theme-groups"
          role="tablist"
          aria-orientation="vertical"
          aria-label={chrome.i18n.getMessage("articleThemeGroups")}>
          {ARTICLE_THEME_GROUPS.map((category, index) => (
            <button
              type="button"
              role="tab"
              key={category}
              ref={group === category ? revealChoice : undefined}
              id={`article-theme-group-${category}`}
              aria-controls={`article-theme-panel-${category}`}
              aria-selected={group === category}
              tabIndex={group === category ? 0 : -1}
              data-theme-group={category}
              className="article-theme-group"
              onClick={() => {
                if (group === category) return;
                setGroup(category);
                setChoice(ARTICLE_THEMES.find((theme) => getArticleThemeGroup(theme) === category) || selected);
              }}
              onKeyDown={(event) => {
                const next =
                  event.key === "ArrowDown"
                    ? (index + 1) % ARTICLE_THEME_GROUPS.length
                    : event.key === "ArrowUp"
                      ? (index - 1 + ARTICLE_THEME_GROUPS.length) % ARTICLE_THEME_GROUPS.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? ARTICLE_THEME_GROUPS.length - 1
                          : -1;
                if (next < 0) return;
                event.preventDefault();
                const tab = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                  `[data-theme-group="${ARTICLE_THEME_GROUPS[next]}"]`,
                );
                tab?.focus();
                tab?.click();
              }}>
              <span>{chrome.i18n.getMessage(`articleThemeGroup_${category}`)}</span>
              <span className="text-[10px] opacity-60">
                {ARTICLE_THEMES.filter((theme) => getArticleThemeGroup(theme) === category).length}
              </span>
            </button>
          ))}
        </div>
        <div
          className="article-theme-list"
          role="tabpanel"
          id={`article-theme-panel-${group}`}
          aria-labelledby={`article-theme-group-${group}`}>
          <p className="mb-1 text-xs leading-relaxed text-default-500">
            {chrome.i18n.getMessage(`articleThemeGroupHint_${group}`)}
          </p>
          {ARTICLE_THEMES.filter((theme) => getArticleThemeGroup(theme) === group).map((theme) => (
            <Button
              key={theme}
              ref={choice === theme ? revealChoice : undefined}
              data-theme-choice={theme}
              aria-pressed={choice === theme}
              variant={choice === theme ? "solid" : "flat"}
              color={choice === theme ? "primary" : "default"}
              className="h-auto min-h-12 w-full justify-start whitespace-normal py-3 text-left"
              onPress={() => setChoice(theme)}>
              {getArticleThemeLabel(theme)}
            </Button>
          ))}
          <fieldset className="article-paper-controls">
            <legend>{chrome.i18n.getMessage("articleBackgroundTitle")}</legend>
            <label>
              {chrome.i18n.getMessage("articleBackgroundPattern")}
              <select
                data-article-background-pattern
                value={paper.pattern}
                onChange={(event) =>
                  setBackground({ ...paper, pattern: ARTICLE_BACKGROUND_PATTERNS[event.currentTarget.selectedIndex] })
                }>
                {ARTICLE_BACKGROUND_PATTERNS.map((pattern) => (
                  <option key={pattern} value={pattern}>
                    {chrome.i18n.getMessage(`articleBackground_${pattern}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {chrome.i18n.getMessage("articleBackgroundColor")}
              <select
                data-article-background-color
                value={paper.color}
                onChange={(event) =>
                  setBackground({ ...paper, color: ARTICLE_PAPER_COLORS[event.currentTarget.selectedIndex] })
                }>
                {ARTICLE_PAPER_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {chrome.i18n.getMessage(`articlePaper_${color}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {chrome.i18n.getMessage("articleBackgroundSpacing")}
              <select
                data-article-background-spacing
                disabled={paper.pattern === "none"}
                value={paper.spacing}
                onChange={(event) =>
                  setBackground({ ...paper, spacing: ARTICLE_GRID_SPACING[event.currentTarget.selectedIndex] })
                }>
                {ARTICLE_GRID_SPACING.map((spacing) => (
                  <option key={spacing} value={spacing}>
                    {spacing}px
                  </option>
                ))}
              </select>
            </label>
            <label className="article-paper-strength">
              <input
                type="checkbox"
                checked={paper.strong}
                disabled={paper.pattern === "none"}
                onChange={(event) => setBackground({ ...paper, strong: event.currentTarget.checked })}
              />
              {chrome.i18n.getMessage("articleBackgroundStrong")}
            </label>
            <Button
              size="sm"
              variant="bordered"
              className="h-auto min-h-8 w-full min-w-0 whitespace-normal py-2 text-center"
              isDisabled={!background}
              data-article-background-reset
              onPress={() => setBackground(undefined)}>
              {chrome.i18n.getMessage("articleBackgroundReset")}
            </Button>
            <p>{chrome.i18n.getMessage("articleBackgroundHint")}</p>
          </fieldset>
        </div>
        <div
          className="article-theme-preview"
          data-theme-sample={choice}
          onClickCapture={(event) => {
            if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
          }}>
          <div className="article-theme-preview-heading">
            <strong>{getArticleThemeLabel(choice)}</strong>
            <span>{chrome.i18n.getMessage("articleThemeReadingSpec")}</span>
          </div>
          {errorTheme === choice ? (
            <p role="alert" className="text-sm text-danger">
              {chrome.i18n.getMessage("articleThemeError")}
            </p>
          ) : !ready ? (
            <p>{chrome.i18n.getMessage("articleThemeLoading")}</p>
          ) : (
            <>
              {imageError && (
                <p role="alert" className="text-sm text-danger">
                  {chrome.i18n.getMessage("articleImageLoadError")}
                </p>
              )}
              <ArticlePhonePreview
                html={preview.html}
                original={choice === "original"}
                onImageError={() => setImageError(true)}
                compact
              />
            </>
          )}
        </div>
      </div>
    </LightModal>
  );
}
