export type ArticleImageStatus = "available" | "unavailable" | "slow";

export async function checkArticleImages(
  html: string,
  signal: AbortSignal,
  onResult: (index: number, status: ArticleImageStatus) => void,
): Promise<void> {
  const images = Array.from(new DOMParser().parseFromString(html, "text/html").querySelectorAll("img"));
  const queue = new Map<string, number[]>();
  for (const [index, image] of images.entries()) {
    const src = image.getAttribute("src");
    if (!src || !/^(https?:|\/\/)/i.test(src)) continue;
    const url = src.startsWith("//") ? `https:${src}` : src;
    queue.set(url, [...(queue.get(url) || []), index]);
  }
  const entries = [...queue];
  const pending = new Set(queue.keys());
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) controller.abort();
  const timeout = setTimeout(() => {
    if (!signal.aborted) {
      for (const [url, indexes] of entries) {
        if (pending.has(url)) for (const index of indexes) onResult(index, "slow");
      }
    }
    controller.abort();
  }, 8000);
  let next = 0;
  const worker = async () => {
    while (!controller.signal.aborted && next < entries.length) {
      const [url, indexes] = entries[next++];
      let objectUrl: string | undefined;
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
          if (!signal.aborted) for (const index of indexes) onResult(index, "unavailable");
          continue;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) throw controller.signal.reason;
        objectUrl = URL.createObjectURL(blob);
        const image = new Image();
        image.src = objectUrl;
        await Promise.race([
          image.decode(),
          new Promise<never>((_, reject) => {
            if (controller.signal.aborted) reject(controller.signal.reason);
            else controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true });
          }),
        ]);
        if (!signal.aborted) for (const index of indexes) onResult(index, "available");
      } catch {
        if (!controller.signal.aborted) {
          for (const index of indexes) onResult(index, "unavailable");
        }
      } finally {
        pending.delete(url);
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(6, entries.length) }, worker));
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
