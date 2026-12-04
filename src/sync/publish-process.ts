import { removeBrokenArticleImages } from "~utils/article-image-removal";
import { getArticleValidationError } from "~utils/article-validation";
import { logger } from "~utils/logger";
import type { ArticleData, DynamicData, FileData, PodcastData, SyncData, VideoData } from "./common";

/**
 * 发布前的内容处理（原 tabs/publish.tsx 的 processXxx 迁移到共享模块，
 * 去掉 React state 依赖）。侧边栏在确认发布时调用：把图片/封面等 blob URL
 * 重新打包为当前上下文可用的 blob URL，再交给 background 创建平台标签注入。
 */

function assertImageBlob(blob: Blob): void {
  const type = blob.type.toLowerCase();
  if (!blob.size || (type && !type.startsWith("image/") && type !== "application/octet-stream")) {
    throw new Error("返回的内容不是可用图片");
  }
}

async function processFile(file: FileData, errorContext?: string): Promise<FileData> {
  try {
    const response = await fetch(file.url);
    if (errorContext && !response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    if (errorContext) assertImageBlob(blob);
    const blobUrl = URL.createObjectURL(blob);
    return {
      ...file,
      url: blobUrl,
    };
  } catch (error) {
    logger.error("处理文件时出错:", error, file.name);
    if (errorContext) throw new Error(`${errorContext}：${error instanceof Error ? error.message : String(error)}`);
    return file;
  }
}

export async function processArticle(data: SyncData): Promise<SyncData> {
  const article = data.data as ArticleData;
  const { imageSources, unavailableImageIndexes = [], ...articleContent } = article;
  const { htmlContent, markdownContent, images, cover } = articleContent;
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, "text/html");
  const originalDoc = parser.parseFromString(htmlContent, "text/html");
  const imgElements = Array.from(doc.getElementsByTagName("img"));
  const originalImages = Array.from(originalDoc.getElementsByTagName("img"));

  const processedImages: FileData[] = [];
  const createdUrls: string[] = [];
  const skipped = new Set<number>();
  const skippedDescriptions: string[] = [];
  const replacements: { originalUrl: string; blobUrl: string }[] = [];
  let processedCoverImage: FileData | null = null;

  if (unavailableImageIndexes.some((index) => !Number.isInteger(index) || index < 0 || index >= imgElements.length)) {
    throw new Error("无法安全定位失效图片，请返回文章预览重新同步");
  }
  for (const [index, img] of imgElements.entries()) {
    const skip = (message: string) => {
      const source = (imageSources?.[index] || img.getAttribute("src") || "").split(/[?#]/, 1)[0];
      const safeSource = source.startsWith("blob:") ? "" : source.replace(/^(https?:\/\/)[^/@]*@/i, "$1");
      const description = `第 ${index + 1} 张图片${safeSource ? `（${safeSource}）` : ""}：${message}`;
      logger.warn("跳过无法读取的正文图片:", description);
      skipped.add(index);
      skippedDescriptions.push(description);
      img.remove();
      originalImages[index].remove();
    };
    if (unavailableImageIndexes.includes(index)) {
      skip("预览无法显示");
      continue;
    }
    const originalUrl = img.src;
    if (!originalUrl) {
      skip("图片地址为空");
      continue;
    }
    let blob: Blob;
    try {
      const response = await fetch(originalUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      blob = await response.blob();
      assertImageBlob(blob);
    } catch (error) {
      skip(error instanceof Error ? error.message : String(error));
      continue;
    }
    if (originalUrl.startsWith("blob:")) {
      const existing = images?.find((image) => image.url === originalUrl);
      if (existing) processedImages.push(existing);
      continue;
    }
    let blobUrl: string;
    try {
      blobUrl = URL.createObjectURL(blob);
    } catch (error) {
      for (const url of createdUrls) URL.revokeObjectURL(url);
      throw error;
    }
    createdUrls.push(blobUrl);
    img.src = blobUrl;
    processedImages.push({
      name: images?.find((image) => image.url === originalUrl)?.name || originalUrl.split("/").pop() || blobUrl,
      url: blobUrl,
      type: blob.type,
      size: blob.size,
    });
    replacements.push({ originalUrl, blobUrl });
  }

  let originalMarkdown = markdownContent;
  if (skipped.size) {
    try {
      const sources = imageSources ?? originalImages.map((image) => image.getAttribute("src") || "");
      originalMarkdown = removeBrokenArticleImages(markdownContent, sources, skipped);
    } catch (error) {
      for (const url of createdUrls) URL.revokeObjectURL(url);
      logger.error("无法安全定位待跳过的正文图片:", error);
      throw new Error("无法安全定位失效图片，请返回文章编辑模式检查后重新同步");
    }
  }
  let processedMarkdownContent = originalMarkdown;
  for (const { originalUrl, blobUrl } of replacements) {
    const escapedUrl = originalUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const imgRegex = new RegExp(`!\\[.*?\\]\\(${escapedUrl}\\)`, "g");
    processedMarkdownContent = processedMarkdownContent.replace(imgRegex, (match) =>
      match.replace(originalUrl, blobUrl),
    );
  }

  if (
    skipped.size &&
    getArticleValidationError({ ...article, htmlContent: doc.body.innerHTML }, []) === "articleBodyRequired"
  ) {
    for (const url of createdUrls) URL.revokeObjectURL(url);
    throw new Error("跳过失效图片后正文为空，请补充正文");
  }

  if (cover) {
    try {
      processedCoverImage = await processFile(cover, "读取文章封面失败，请重新选择封面或检查网络");
    } catch (error) {
      for (const url of createdUrls) URL.revokeObjectURL(url);
      throw error;
    }
  }

  const remainingSources = new Set(Array.from(originalDoc.getElementsByTagName("img"), (img) => img.src));

  return {
    ...data,
    skippedArticleImages: skippedDescriptions,
    origin: skipped.size
      ? {
          ...articleContent,
          htmlContent: originalDoc.documentElement.outerHTML,
          markdownContent: originalMarkdown,
          images: images?.filter((image) => remainingSources.has(image.url)),
        }
      : data.origin && data.origin !== article
        ? data.origin
        : articleContent,
    data: {
      ...articleContent,
      htmlContent: doc.documentElement.outerHTML,
      markdownContent: processedMarkdownContent,
      images: processedImages,
      cover: processedCoverImage || cover,
    },
  };
}

export async function processDynamic(data: SyncData): Promise<SyncData> {
  const { images = [], videos = [] } = data.data as DynamicData;

  const processedImages: FileData[] = [];
  const processedVideos: FileData[] = [];

  if (Array.isArray(images) && images.length > 0) {
    for (const image of images) {
      processedImages.push(await processFile(image));
    }
  } else {
    logger.warn("images 不是一个数组或可迭代对象", images);
  }

  if (Array.isArray(videos) && videos.length > 0) {
    for (const video of videos) {
      processedVideos.push(await processFile(video));
    }
  } else {
    logger.warn("videos 不是一个数组或可迭代对象", videos);
  }

  return {
    ...data,
    data: {
      ...data.data,
      images: processedImages,
      videos: processedVideos,
    },
  };
}

export async function processPodcast(data: SyncData): Promise<SyncData> {
  const { audio } = data.data as PodcastData;

  if (!audio) {
    logger.warn("音频数据不存在");
    return data;
  }

  const processedAudio = await processFile(audio);
  return {
    ...data,
    data: {
      ...data.data,
      audio: processedAudio,
    },
  };
}

export async function processVideo(data: SyncData): Promise<SyncData> {
  const { video, cover, verticalCover, horizontalCover, scheduledPublishTime } = data.data as VideoData;

  if (!video) {
    logger.warn("视频数据不存在");
    return data;
  }

  const processedVideo = await processFile(video);
  let processedCover: FileData | null = null;
  if (cover) {
    processedCover = await processFile(cover);
  }
  let processedVerticalCover: FileData | null = null;
  if (verticalCover) {
    processedVerticalCover = await processFile(verticalCover);
  }
  let processedHorizontalCover: FileData | null = null;
  if (horizontalCover) {
    processedHorizontalCover = await processFile(horizontalCover);
  }

  return {
    ...data,
    data: {
      ...data.data,
      video: processedVideo,
      cover: processedCover || cover,
      verticalCover: processedVerticalCover || verticalCover,
      horizontalCover: processedHorizontalCover || horizontalCover,
      scheduledPublishTime: scheduledPublishTime || 0,
    },
  };
}

/**
 * 根据所选平台类型对待发布数据做对应的内容处理（原发布进度窗口做的事）。
 */
export async function processContentForPublish(data: SyncData): Promise<SyncData> {
  let processedData = data;
  processedData.origin = data.data;

  if (data?.platforms.some((platform) => platform.name.includes("ARTICLE"))) {
    processedData = await processArticle(data);
  }
  if (data?.platforms.some((platform) => platform.name.includes("DYNAMIC"))) {
    processedData = await processDynamic(data);
  }
  if (data?.platforms.some((platform) => platform.name.includes("VIDEO"))) {
    processedData = await processVideo(data);
  }
  if (data?.platforms.some((platform) => platform.name.includes("PODCAST"))) {
    processedData = await processPodcast(data);
  }
  return processedData;
}
