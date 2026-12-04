import { Button, Card, CardBody, CardHeader, Image, Input, Switch, Textarea } from "@heroui/react";
import { BotIcon, Code2, Eye, HandIcon, ImagePlusIcon, RefreshCw, TrashIcon, XIcon } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import ArticlePhonePreview from "~components/Sync/ArticlePhonePreview";
import ArticleThemePicker from "~components/Sync/ArticleThemePicker";
import InfoModal from "~components/Sync/Modals/InfoModal";
import LightModal from "~components/Sync/Modals/LightModal";
import type { FileData, SyncData } from "~sync/common";
import type { ArticleBackground } from "~utils/article-background";
import { checkArticleImages } from "~utils/article-image-check";
import {
  type ArticleCoverCandidate,
  type ArticleImage,
  articleImagePreview,
  getArticleCoverCandidates,
  resolveArticleImages,
} from "~utils/article-images";
import { findReloadArticleCandidates } from "~utils/article-import";
import { renderArticleMarkdown } from "~utils/article-theme-client";
import { type ArticleTheme, getArticleThemeLabel } from "~utils/article-themes";
import { getArticleValidationError } from "~utils/article-validation";
import { logger } from "~utils/logger";
import { openSidebarWithState } from "~utils/sidebar";

const PAGE_SIZE = 15;

const ArticleTab: React.FC<{ selectedPlatforms?: string[] }> = ({ selectedPlatforms = [] }) => {
  const [title, setTitle] = useState<string>("");
  const [digest, setDigest] = useState<string>("");
  // markdown 编辑模式（导入 md 后开启）
  const [mdMode, setMdMode] = useState(false);
  const [mdViewMode, setMdViewMode] = useState<"edit" | "preview">("preview");
  const [mdSource, setMdSource] = useState<string>("");
  const [markdownPath, setMarkdownPath] = useState<string | undefined>();
  const [folderFiles, setFolderFiles] = useState<File[]>([]);
  const [folderChoices, setFolderChoices] = useState<File[] | null>(null);
  const [folderPage, setFolderPage] = useState(0);
  const [theme, setTheme] = useState<ArticleTheme>("original");
  const [background, setBackground] = useState<ArticleBackground>();
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [preview, setPreview] = useState("");
  const [missingImages, setMissingImages] = useState<string[]>([]);
  const [previewSources, setPreviewSources] = useState<string[]>([]);
  const [previewMarkdown, setPreviewMarkdown] = useState("");
  const [brokenImages, setBrokenImages] = useState<Set<number>>(new Set());
  const [slowImages, setSlowImages] = useState<Set<number>>(new Set());
  const [reloadVersion, setReloadVersion] = useState(0);
  const [localImages, setLocalImages] = useState<ArticleImage[]>([]);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [coverImage, setCoverImage] = useState<FileData | null>(null);
  const [coverChoices, setCoverChoices] = useState<ArticleCoverCandidate[] | null>(null);
  const [coverLoading, setCoverLoading] = useState(false);
  const [coverFailures, setCoverFailures] = useState<string[]>([]);
  const [coverError, setCoverError] = useState("");
  const coverInputRef = useRef<HTMLInputElement>(null);
  const articleFolderRef = useRef<HTMLInputElement | null>(null);
  const reloadPathRef = useRef<string | null>(null);
  const imageResultsRef = useRef(new Map<number, "available" | "unavailable">());
  const imageUrlsRef = useRef<string[]>([]);
  const coverUrlsRef = useRef<string[]>([]);
  const [autoPublish, setAutoPublish] = useState(true);
  // 提示弹窗（替代 alert）
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      setTitle(chrome.i18n.getMessage("devEnvironmentTitle") || "开发环境标题");
      setDigest(chrome.i18n.getMessage("devEnvironmentContent") || "开发环境内容");
    }
  }, []);

  useEffect(() => {
    return () => {
      for (const url of imageUrlsRef.current) URL.revokeObjectURL(url);
      for (const url of coverUrlsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    if (!mdMode) return;
    let active = true;
    const controller = new AbortController();
    setRendering(true);
    setRenderError(false);
    renderArticleMarkdown(mdSource, theme, background)
      .then((html) => {
        if (active) {
          const result = resolveArticleImages(html, localImages, markdownPath);
          setPreview(result.html);
          setMissingImages(result.missing);
          setPreviewSources(result.sources);
          setPreviewMarkdown(mdSource);
          setBrokenImages(new Set(result.missingIndexes));
          setSlowImages(new Set());
          imageResultsRef.current = new Map(result.missingIndexes.map((index) => [index, "unavailable"]));
          void checkArticleImages(result.html, controller.signal, (index, status) => {
            if (!active) return;
            if (status === "unavailable" && imageResultsRef.current.get(index) !== "available") {
              imageResultsRef.current.set(index, "unavailable");
              setBrokenImages((current) => new Set(current).add(index));
            }
            if (status === "slow" && !imageResultsRef.current.has(index)) {
              setSlowImages((current) => new Set(current).add(index));
            }
          }).catch((error) => logger.error("检查文章图片失败:", error));
        }
      })
      .catch((error) => {
        logger.error("文章主题渲染失败:", error);
        if (active) setRenderError(true);
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [mdMode, mdSource, theme, background, localImages, markdownPath, reloadVersion]);

  const handleCoverChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";
    if (selectedFile?.type.startsWith("image/")) {
      const newCover: FileData = {
        name: selectedFile.name,
        type: selectedFile.type,
        size: selectedFile.size,
        url: URL.createObjectURL(selectedFile),
      };
      coverUrlsRef.current.push(newCover.url);
      setCoverImage(newCover);
    }
  };

  const openArticleCovers = async () => {
    setCoverLoading(true);
    setCoverChoices([]);
    setCoverFailures([]);
    setCoverError("");
    try {
      const html = await renderArticleMarkdown(mdSource, theme, background);
      const resolved = resolveArticleImages(html, localImages, markdownPath);
      setCoverChoices(getArticleCoverCandidates(resolved.html, localImages));
    } catch (error) {
      logger.error("读取文章图片失败:", error);
      setCoverError(chrome.i18n.getMessage("articleThemeError"));
    } finally {
      setCoverLoading(false);
    }
  };

  const selectArticleCover = async (candidate: ArticleCoverCandidate) => {
    setCoverLoading(true);
    setCoverError("");
    let url: string | undefined;
    try {
      const response = await fetch(candidate.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      url = URL.createObjectURL(blob);
      const image = new window.Image();
      image.src = url;
      await image.decode();
      const extensions: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/webp": "webp",
        "image/avif": "avif",
        "image/bmp": "bmp",
        "image/svg+xml": "svg",
      };
      const extension = extensions[blob.type.toLowerCase()];
      const name = candidate.name || `article-cover${extension ? `.${extension}` : ""}`;
      setCoverImage({ name, type: blob.type || undefined, size: blob.size, url });
      coverUrlsRef.current.push(url);
      setCoverChoices(null);
    } catch (error) {
      if (url) URL.revokeObjectURL(url);
      logger.error("读取文章封面失败:", error);
      setCoverError(chrome.i18n.getMessage("articleCoverReadError"));
    } finally {
      setCoverLoading(false);
    }
  };

  const handleDeleteCover = () => {
    setCoverImage(null);
    setCoverChoices(null);
  };

  const clearArticleImages = () => {
    setLocalImages([]);
    for (const url of imageUrlsRef.current) URL.revokeObjectURL(url);
    imageUrlsRef.current = [];
  };

  // 一键清空文章内容
  const handleClearAll = () => {
    setTitle("");
    setDigest("");
    setMdMode(false);
    setMdViewMode("preview");
    setMdSource("");
    setMarkdownPath(undefined);
    setFolderFiles([]);
    setFolderChoices(null);
    setCoverImage(null);
    clearArticleImages();
    setMissingImages([]);
    setPreviewSources([]);
    setBrokenImages(new Set());
  };

  const handlePublishClick = async () => {
    if (!title.trim()) {
      setInfoMsg(chrome.i18n.getMessage("errorEnterTitle") || "请输入标题");
      return;
    }
    if (selectedPlatforms.includes("ARTICLE_WEIXIN") && !coverImage?.url) {
      setInfoMsg(chrome.i18n.getMessage("articleCoverRequired"));
      return;
    }
    if (!mdMode || !mdSource.trim()) {
      setInfoMsg(chrome.i18n.getMessage("articleBodyRequired"));
      return;
    }

    let htmlContent: string;
    let articleImages: ArticleImage[] = [];
    let imageSources: string[] = [];
    let unavailableImageIndexes: number[] = [];
    try {
      const result = resolveArticleImages(
        await renderArticleMarkdown(mdSource, theme, background),
        localImages,
        markdownPath,
      );
      htmlContent = result.html;
      articleImages = result.images;
      imageSources = result.sources;
      const currentPreview =
        mdSource === previewMarkdown &&
        result.sources.length === previewSources.length &&
        result.sources.every((source, index) => source === previewSources[index]);
      unavailableImageIndexes = [...new Set([...result.missingIndexes, ...(currentPreview ? brokenImages : [])])];
    } catch (error) {
      logger.error("文章主题渲染失败:", error);
      setInfoMsg(chrome.i18n.getMessage("articleThemeError"));
      return;
    }
    const markdownContent = mdSource;

    const article = {
      title,
      digest: digest || "",
      cover: coverImage || null,
      images: articleImages,
      imageSources,
      unavailableImageIndexes,
      markdownContent,
      htmlContent,
    };
    const validationError = getArticleValidationError(article, selectedPlatforms);
    if (validationError) {
      setInfoMsg(chrome.i18n.getMessage(validationError));
      return;
    }
    const data: SyncData = {
      platforms: [],
      data: article,
      isAutoPublish: autoPublish,
    };

    try {
      await openSidebarWithState({ pendingPublishData: { type: "ARTICLE", data } });
    } catch (error) {
      logger.error("打开侧边栏发布时出错:", error);
      setInfoMsg(chrome.i18n.getMessage("sidepanelOpenError"));
    }
  };

  const importMarkdown = async (file: File): Promise<boolean> => {
    try {
      const text = await file.text();
      const headingMatch = text.match(/^#\s+(.+)$/m);
      const mdTitle = headingMatch?.[1]?.trim() || file.name.replace(/\.(md|markdown)$/i, "") || "";

      // 从第一个普通段落提取摘要
      const paragraph = text
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .find(
          (block) =>
            block.length > 0 &&
            !block.startsWith("#") &&
            !/^```/.test(block) &&
            !/^[-*+]\s/.test(block) &&
            !/^\d+\.\s/.test(block),
        );
      const mdDigest = paragraph ? paragraph.replace(/[#*_`>\[\]()!-]/g, "").slice(0, 120) : "";

      setMdMode(true);
      setMdViewMode("preview");
      setMdSource(text);
      setMarkdownPath(file.webkitRelativePath);
      setTitle(mdTitle);
      setDigest(mdDigest);
      setReloadVersion((version) => version + 1);
      return true;
    } catch (error) {
      logger.error("导入 Markdown 失败:", error);
      setInfoMsg(chrome.i18n.getMessage("articleMarkdownImportError"));
      return false;
    }
  };

  const importFolderMarkdown = async (file: File, files: File[]) => {
    if (!(await importMarkdown(file))) return;
    if (files !== folderFiles) {
      clearArticleImages();
      const images = files
        .filter((item) => item.type.startsWith("image/"))
        .map((item) => {
          const url = URL.createObjectURL(item);
          imageUrlsRef.current.push(url);
          return { name: item.name, type: item.type, size: item.size, url, relativePath: item.webkitRelativePath };
        });
      setLocalImages(images);
      setFolderFiles(files);
    }
    setFolderChoices(null);
  };

  const handleArticleFolder = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const reloadPath = reloadPathRef.current;
    reloadPathRef.current = null;
    event.target.value = "";
    if (!files.length) return;
    if (reloadPath) {
      const candidates = findReloadArticleCandidates(files, reloadPath);
      if (candidates.length === 1) {
        void importFolderMarkdown(candidates[0], files);
      } else if (files.some((file) => /\.(md|markdown)$/i.test(file.name))) {
        setFolderPage(0);
        setFolderChoices(files);
      } else {
        setInfoMsg(chrome.i18n.getMessage("articleReloadMissing"));
      }
      return;
    }
    const markdown = files.filter((file) => /\.(md|markdown)$/i.test(file.name));
    if (!markdown.length) {
      setInfoMsg(chrome.i18n.getMessage("articleFolderNoMarkdown"));
    } else if (markdown.length === 1) {
      void importFolderMarkdown(markdown[0], files);
    } else {
      setFolderPage(0);
      setFolderChoices(files);
    }
  };

  const markdownFiles = folderChoices?.filter((file) => /\.(md|markdown)$/i.test(file.name)) || [];
  const totalPages = Math.ceil(markdownFiles.length / PAGE_SIZE);
  const openFolderChoices = () => {
    const files = folderFiles.filter((file) => /\.(md|markdown)$/i.test(file.name));
    const index = files.findIndex((file) => file.webkitRelativePath === markdownPath);
    setFolderPage(index < 0 ? 0 : Math.floor(index / PAGE_SIZE));
    setFolderChoices(folderFiles);
  };

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 w-full">
          <Card id="article-import-section" className="mb-4 shadow-none h-fit bg-default-50">
            <CardBody>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="flat"
                      onPress={() => {
                        reloadPathRef.current = null;
                        articleFolderRef.current?.click();
                      }}>
                      {chrome.i18n.getMessage("articleFolderImport")}
                    </Button>
                    <input
                      ref={(element) => {
                        articleFolderRef.current = element;
                        element?.setAttribute("webkitdirectory", "");
                      }}
                      data-article-source-folder
                      type="file"
                      multiple
                      onChange={handleArticleFolder}
                      className="hidden"
                    />
                  </div>
                  {(title || digest || mdSource || coverImage) && (
                    <Button
                      isIconOnly
                      size="sm"
                      variant="light"
                      color="danger"
                      onPress={handleClearAll}
                      title={chrome.i18n.getMessage("optionsClearAll")}>
                      <TrashIcon className="size-4" />
                    </Button>
                  )}
                </div>
                {markdownPath && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-default-500">
                    <span>{markdownPath}</span>
                    {folderFiles.filter((file) => /\.(md|markdown)$/i.test(file.name)).length > 1 && (
                      <Button size="sm" variant="light" onPress={openFolderChoices}>
                        {chrome.i18n.getMessage("articleFolderSwitchMarkdown")}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          <Card data-article-cover className="mb-4 shadow-none h-fit bg-default-50">
            <CardHeader>
              <h3 className="text-sm font-medium">
                {chrome.i18n.getMessage("optionsCoverImage")}
                {selectedPlatforms.includes("ARTICLE_WEIXIN") && (
                  <span className="ml-1 text-danger">{chrome.i18n.getMessage("articleRequired")}</span>
                )}
              </h3>
            </CardHeader>
            <CardBody>
              <div className="flex flex-col items-center gap-3">
                <input
                  type="file"
                  ref={coverInputRef}
                  accept="image/*"
                  onChange={handleCoverChange}
                  className="hidden"
                />
                {coverImage ? (
                  <div className="relative group">
                    <Image
                      src={coverImage.url}
                      alt={coverImage.name}
                      width={200}
                      height={150}
                      className="object-cover rounded-md"
                    />
                    <Button
                      isIconOnly
                      size="sm"
                      color="danger"
                      className="absolute top-0 right-0 z-50 m-1 opacity-0 transition-opacity group-hover:opacity-100"
                      onPress={handleDeleteCover}>
                      <XIcon className="size-4" />
                    </Button>
                  </div>
                ) : null}
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="light" onPress={() => coverInputRef.current?.click()}>
                    <ImagePlusIcon className="mr-2 w-6 h-6" />
                    {chrome.i18n.getMessage("optionsUploadCover")}
                  </Button>
                  <Button
                    variant="flat"
                    isDisabled={!mdMode || rendering || renderError || coverLoading}
                    onPress={() => void openArticleCovers()}>
                    {chrome.i18n.getMessage("articleCoverChoose")}
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card className="shadow-none h-fit bg-default-50">
            <CardHeader>
              <Input
                label={chrome.i18n.getMessage("articleTitleLabel")}
                placeholder={chrome.i18n.getMessage("optionsEnterArticleTitle")}
                isRequired
                aria-label={chrome.i18n.getMessage("optionsEnterArticleTitle")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full"
              />
            </CardHeader>

            <CardBody>
              <Textarea
                placeholder={chrome.i18n.getMessage("optionsEnterArticleDigest")}
                value={digest}
                onChange={(e) => setDigest(e.target.value)}
                fullWidth
                minRows={5}
                autoFocus
              />
            </CardBody>
          </Card>

          <Card className="shadow-none bg-default-50">
            <CardHeader className="flex items-center justify-between">
              <h3 className="text-sm font-medium">
                {chrome.i18n.getMessage("optionsEditorTitle")}
                <span className="ml-1 text-danger">{chrome.i18n.getMessage("articleRequired")}</span>
              </h3>
              {mdMode && (
                <Switch
                  size="sm"
                  isSelected={mdViewMode === "preview"}
                  onValueChange={(value) => setMdViewMode(value ? "preview" : "edit")}
                  startContent={<Code2 className="size-3.5" />}
                  endContent={<Eye className="size-3.5" />}>
                  {chrome.i18n.getMessage("optionsMdPreview")}
                </Switch>
              )}
            </CardHeader>
            <CardBody>
              {mdMode ? (
                <>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Button data-article-theme size="sm" variant="flat" onPress={() => setThemePickerOpen(true)}>
                      {chrome.i18n.getMessage("articleThemeLabel")} · {getArticleThemeLabel(theme)}
                    </Button>
                    <Button
                      data-article-reload
                      size="sm"
                      variant="flat"
                      isDisabled={rendering}
                      startContent={<RefreshCw className="size-3.5" />}
                      title={chrome.i18n.getMessage("articleReloadHint")}
                      onPress={() => {
                        reloadPathRef.current = markdownPath || null;
                        articleFolderRef.current?.click();
                      }}>
                      {chrome.i18n.getMessage("articleReload")}
                    </Button>
                    {localImages.length > 0 && (
                      <span className="text-xs text-default-500">
                        {chrome.i18n.getMessage("articleImagesImported", [String(localImages.length)])}
                      </span>
                    )}
                  </div>
                  {slowImages.size > 0 && (
                    <output className="mb-3 block text-xs text-default-500">
                      {chrome.i18n.getMessage("articleImageSlow", [String(slowImages.size)])}
                    </output>
                  )}
                  {missingImages.length > 0 && (
                    <p role="alert" className="mb-3 text-sm text-warning">
                      {chrome.i18n.getMessage("articleImageMissing")} {missingImages.join(", ")}
                    </p>
                  )}
                  {brokenImages.size > 0 && (
                    <div className="mb-3 flex flex-wrap items-center gap-2" role="alert">
                      <span className="text-sm text-warning">
                        {chrome.i18n.getMessage("articleImageBrokenCount", [String(brokenImages.size)])}
                      </span>
                      <span className="text-xs text-default-500">
                        {chrome.i18n.getMessage("articleImageRemoveHint")}
                      </span>
                    </div>
                  )}
                  {mdViewMode === "edit" ? (
                    <Textarea
                      value={mdSource}
                      onChange={(e) => setMdSource(e.target.value)}
                      placeholder={chrome.i18n.getMessage("optionsEnterMarkdown")}
                      minRows={8}
                      className="w-full font-mono"
                    />
                  ) : renderError ? (
                    <p role="alert" className="text-danger">
                      {chrome.i18n.getMessage("articleThemeError")}
                    </p>
                  ) : rendering ? (
                    <p>{chrome.i18n.getMessage("articleThemeLoading")}</p>
                  ) : (
                    <ArticlePhonePreview
                      html={articleImagePreview(
                        preview,
                        previewSources,
                        brokenImages,
                        chrome.i18n.getMessage("articleImageBroken"),
                      )}
                      original={theme === "original"}
                      onImageLoad={(event) => {
                        if (!(event.target instanceof HTMLImageElement)) return;
                        const value = event.target.getAttribute("data-article-image-index");
                        if (value === null) return;
                        const index = Number(value);
                        imageResultsRef.current.set(index, "available");
                        setSlowImages((current) => {
                          if (!current.has(index)) return current;
                          const next = new Set(current);
                          next.delete(index);
                          return next;
                        });
                      }}
                      onImageError={(event) => {
                        if (!(event.target instanceof HTMLImageElement)) return;
                        const index = event.target.getAttribute("data-article-image-index");
                        if (index === null) return;
                        imageResultsRef.current.set(Number(index), "unavailable");
                        setSlowImages((current) => {
                          const next = new Set(current);
                          next.delete(Number(index));
                          return next;
                        });
                        setBrokenImages((current) => new Set(current).add(Number(index)));
                      }}
                    />
                  )}
                </>
              ) : (
                <p className="text-sm text-default-400">{chrome.i18n.getMessage("optionsArticleContentEmpty")}</p>
              )}
            </CardBody>
          </Card>

          <div className="sticky bottom-0 z-50 flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/90">
            <Switch
              isSelected={autoPublish}
              onValueChange={(value) => setAutoPublish(value)}
              startContent={<BotIcon className="size-4" />}
              endContent={<HandIcon className="size-4" />}>
              {autoPublish
                ? chrome.i18n.getMessage("optionsAutoPublish")
                : chrome.i18n.getMessage("optionsManualPublish")}
            </Switch>
            <Button onPress={handlePublishClick} color="primary" className="px-6 font-bold">
              {chrome.i18n.getMessage("optionsSyncArticle")}
            </Button>
          </div>
        </div>
      </div>

      <InfoModal isOpen={!!infoMsg} message={infoMsg || ""} onClose={() => setInfoMsg(null)} />
      <LightModal
        isOpen={coverChoices !== null}
        onClose={() => {
          if (!coverLoading) setCoverChoices(null);
        }}
        title={chrome.i18n.getMessage("articleCoverChoose")}
        maxWidth="max-w-2xl"
        footer={
          <Button variant="light" isDisabled={coverLoading} onPress={() => setCoverChoices(null)}>
            {chrome.i18n.getMessage("optionsCancel")}
          </Button>
        }>
        {coverError && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {coverError}
          </p>
        )}
        {coverLoading && (
          <output className="mb-3 block text-sm">{chrome.i18n.getMessage("articleCoverLoading")}</output>
        )}
        {!coverLoading && !coverError && coverChoices?.length === 0 ? (
          <p className="text-sm text-default-500">{chrome.i18n.getMessage("articleCoverNoImages")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {coverChoices?.map((candidate, index) => (
              <button
                type="button"
                key={candidate.url}
                data-article-cover-choice={index}
                disabled={coverLoading}
                className="flex min-w-0 flex-col gap-2 rounded-xl border border-default-200 p-2 text-left hover:border-primary focus-visible:outline focus-visible:outline-primary disabled:opacity-50"
                onClick={() => void selectArticleCover(candidate)}>
                <img
                  src={candidate.url}
                  alt=""
                  className="h-28 w-full rounded-lg bg-default-100 object-contain"
                  onError={() => setCoverFailures((previous) => [...new Set([...previous, candidate.url])])}
                />
                <span className="w-full break-all text-sm">
                  {candidate.label || chrome.i18n.getMessage("articleCoverItem", [String(index + 1)])}
                </span>
                {coverFailures.includes(candidate.url) && (
                  <span className="text-xs text-danger">{chrome.i18n.getMessage("articleCoverPreviewError")}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </LightModal>
      <LightModal
        isOpen={folderChoices !== null}
        onClose={() => setFolderChoices(null)}
        title={chrome.i18n.getMessage("articleFolderChooseMarkdown")}
        footer={
          totalPages > 1 && (
            <div className="flex w-full items-center justify-between gap-2">
              <Button
                size="sm"
                variant="flat"
                isDisabled={folderPage === 0}
                onPress={() => setFolderPage(folderPage - 1)}>
                {chrome.i18n.getMessage("articleFolderPreviousPage")}
              </Button>
              <span className="text-sm" aria-live="polite">
                {chrome.i18n.getMessage("articleFolderPage", [String(folderPage + 1), String(totalPages)])}
              </span>
              <Button
                size="sm"
                variant="flat"
                isDisabled={folderPage >= totalPages - 1}
                onPress={() => setFolderPage(folderPage + 1)}>
                {chrome.i18n.getMessage("articleFolderNextPage")}
              </Button>
            </div>
          )
        }>
        <div className="flex flex-col gap-2">
          {folderChoices === folderFiles && (
            <p className="text-sm text-warning">{chrome.i18n.getMessage("articleFolderSwitchWarning")}</p>
          )}
          {markdownFiles.slice(folderPage * PAGE_SIZE, (folderPage + 1) * PAGE_SIZE).map((file) => (
            <Button
              key={file.webkitRelativePath}
              ref={(element) => {
                if (element && folderChoices === folderFiles && file.webkitRelativePath === markdownPath) {
                  element.scrollIntoView({ block: "nearest" });
                }
              }}
              data-article-choice
              aria-current={
                folderChoices === folderFiles && file.webkitRelativePath === markdownPath ? "true" : undefined
              }
              color={folderChoices === folderFiles && file.webkitRelativePath === markdownPath ? "primary" : "default"}
              variant="flat"
              className="h-auto min-h-10 justify-start whitespace-normal break-all py-2 text-left"
              onPress={() => {
                if (folderChoices) void importFolderMarkdown(file, folderChoices);
              }}>
              {file.webkitRelativePath}
            </Button>
          ))}
        </div>
      </LightModal>
      {themePickerOpen && (
        <ArticleThemePicker
          selected={theme}
          selectedBackground={background}
          onClose={() => setThemePickerOpen(false)}
          onSelect={(value, paper) => {
            setTheme(value);
            setBackground(paper);
            setThemePickerOpen(false);
          }}
        />
      )}
    </>
  );
};

export default ArticleTab;
