import type { DynamicData, SyncData } from "../common";

export async function DynamicWeibo(data: SyncData) {
  // executeScript 序列化函数时不会携带模块导入，日志工具需在函数内定义。
  const logger = {
    debug: (...args: unknown[]) => {
      if (
        (typeof process !== "undefined" && process.env.NODE_ENV === "development") ||
        (globalThis as { __PUPU_DEBUG__?: boolean }).__PUPU_DEBUG__ === true
      ) {
        console.log(...args);
      }
    },
    error: (...args: unknown[]) => console.error(...args),
  };
  const { content, images, title } = data.data as DynamicData;

  function waitForElement(selector: string, timeout = 10000): Promise<Element> {
    return new Promise((resolve, reject) => {
      const element = document.querySelector(selector);
      if (element) {
        resolve(element);
        return;
      }

      const observer = new MutationObserver(() => {
        const element = document.querySelector(selector);
        if (element) {
          resolve(element);
          observer.disconnect();
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });

      setTimeout(() => {
        observer.disconnect();
        reject(new Error(`Element with selector "${selector}" not found within ${timeout}ms`));
      }, timeout);
    });
  }

  // 微博上传尚未完成时也可能启用发送按钮，必须核对每张远程缩略图。
  function waitForUploadsToComplete(startUpload: () => void): Promise<void> {
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let settled = false;
      const errorSelector = '.woo-toast-main[aria-hidden="false"] .woo-toast-body';
      const previousErrors = new Map(
        Array.from(document.querySelectorAll(errorSelector)).map((toast) => [toast, toast.textContent?.trim()]),
      );
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        observer.disconnect();
        if (error) reject(error);
        else resolve();
      };
      const checkUploadError = () => {
        for (const [toast, message] of previousErrors) {
          if (!toast.matches(errorSelector) || !toast.isConnected || toast.textContent?.trim() !== message) {
            previousErrors.delete(toast);
          }
        }
        for (const toast of document.querySelectorAll(errorSelector)) {
          const message = toast.textContent?.trim();
          if (message?.startsWith("上传图片失败:") && !previousErrors.has(toast)) {
            finish(new Error(message));
            return;
          }
        }
      };
      // 官网上传失败会删除图片卡片并短暂显示 toast，须在触发上传前开始监听。
      const observer = new MutationObserver(checkUploadError);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-hidden"],
      });

      const checkStatus = () => {
        checkUploadError();
        if (settled) return;
        // 上传中遮罩（兼容旧 class 与可能的变体）
        const loadingElements = document.querySelectorAll(
          '.Image_loading_1lfUB, [class*="Image_loading"], [class*="woo-pic-loading"]',
        );

        // 图片缩略图：每张图带"删除"按钮，其容器内的 img
        const deleteIcons = document.querySelectorAll('i[title="删除"]');
        const thumbImgs = Array.from(deleteIcons)
          .map((icon) => {
            const holder = icon.closest("li, div, span") || icon.parentElement;
            return holder?.querySelector("img");
          })
          .filter(Boolean) as HTMLImageElement[];
        if (thumbImgs.some((im) => im.src.startsWith("http") && im.complete && im.naturalWidth === 0)) {
          finish(new Error("微博图片无法加载，请检查微博页面"));
          return;
        }
        const allThumbsLoaded =
          deleteIcons.length >= images.length &&
          thumbImgs.length >= deleteIcons.length &&
          thumbImgs.every((im) => im.complete && im.naturalWidth > 0 && im.src.startsWith("http"));

        if (loadingElements.length === 0 && allThumbsLoaded) {
          logger.debug("所有图片上传已完成。");
          finish();
          return;
        }

        timer = setTimeout(checkStatus, 500);
      };

      try {
        startUpload();
        timer = setTimeout(checkStatus, 100);
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  // 辅助函数：上传文件
  async function uploadFiles() {
    const fileInput = (await waitForElement('input[type="file"]')) as HTMLInputElement;
    if (!fileInput) {
      logger.error("未找到文件输入元素");
      return;
    }

    // Firefox 页面无法读取扩展隔离域创建的 File，连同构造参数一起使用页面域。
    const pageWindow = (window as Window & { wrappedJSObject?: Window & typeof globalThis }).wrappedJSObject;
    const dataTransfer = pageWindow ? new pageWindow.DataTransfer() : new DataTransfer();

    for (const file of images) {
      const response = await fetch(file.url);
      if (!response.ok) throw new Error(`读取图片失败: ${file.name} (${response.status})`);
      const blob = await response.blob();
      const imageFile = pageWindow
        ? new pageWindow.File(
            new pageWindow.Array(blob),
            file.name,
            Object.assign(new pageWindow.Object(), { type: file.type }),
          )
        : new File([blob], file.name, { type: file.type });
      logger.debug(`文件: ${imageFile.name} ${imageFile.type} ${imageFile.size}`);
      dataTransfer.items.add(imageFile);
    }

    if (dataTransfer.files.length > 0) {
      await waitForUploadsToComplete(() => {
        fileInput.files = dataTransfer.files;
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      });
      logger.debug("文件上传操作完成");
    } else {
      logger.error("没有成功添加任何文件");
    }
  }

  try {
    // 使用 findElementByText 函数查找输入元素
    const inputElement = (await waitForElement(
      'textarea[placeholder="有什么新鲜事想分享给大家？"]',
    )) as HTMLTextAreaElement;

    if (!inputElement) {
      throw new Error("未找到微博输入框");
    }

    // 组合正文、tags(#tag# 是微博话题写法)；动态已去掉独立标题，title 为空时不再前置换行
    const { tags } = data.data as DynamicData;
    const tagSuffix = tags?.length ? ` ${tags.map((t) => `#${t}#`).join(" ")}` : "";
    const fullContent = title ? `${title}\n${content}${tagSuffix}` : `${content}${tagSuffix}`;

    // 填写内容
    inputElement.value = fullContent;
    inputElement.dispatchEvent(new Event("input", { bubbles: true }));

    logger.debug("成功填入微博内容");

    // 处理图片上传
    if (images && images.length > 0) {
      await uploadFiles();
    }

    logger.debug("成功填入微博内容和图片");

    // 处理自动发布
    if (data.isAutoPublish) {
      const sendButtons = document.querySelectorAll("span.woo-button-content");
      const sendButton = Array.from(sendButtons).find((button) => button.textContent?.includes("发送"));

      if (sendButton) {
        logger.debug("点击发送按钮");
        await new Promise((resolve) => setTimeout(resolve, 10000));
        (sendButton as HTMLElement).click();
        await new Promise((resolve) => setTimeout(resolve, 3000));
        window.location.reload();
      } else {
        logger.debug("未找到'发送'按钮");
      }
    }
  } catch (error) {
    logger.error("填入微博内容或上传图片时出错:", error);
    throw error;
  }
}
