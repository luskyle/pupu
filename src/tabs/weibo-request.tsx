import "~style.css";
import { useEffect, useRef, useState } from "react";
import type { WeiboRequestReport } from "~background/services/weibo-request";
import { requestPublishWorkflow } from "~utils/publish-workflow";

export default function WeiboRequestExperiment() {
  const [image, setImage] = useState<File | null>(null);
  const [report, setReport] = useState<WeiboRequestReport | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [content, setContent] = useState("");
  const [imageId, setImageId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const attemptId = useRef(crypto.randomUUID());
  const [configured, setConfigured] = useState(false);
  const [checkingWorkflow, setCheckingWorkflow] = useState(true);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const saved = (await requestPublishWorkflow("read")).workflow;
      if (
        !saved?.configured ||
        saved.type !== "DYNAMIC" ||
        saved.platformNames.length !== 1 ||
        saved.platformNames[0] !== "DYNAMIC_WEIBO"
      )
        throw new Error("请先在扩展首页选择微博动态并完成登录配置");
      const result = await requestPublishWorkflow("configure");
      if (!result.workflow?.configured) throw new Error("微博登录已失效，请返回首页重新配置");
      if (alive) setConfigured(true);
    })()
      .catch((error) => {
        if (alive) setError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (alive) setCheckingWorkflow(false);
      });
    const changed = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (
        area === "local" &&
        changes.publishWorkflow &&
        (!changes.publishWorkflow.newValue?.configured ||
          changes.publishWorkflow.newValue?.platformNames?.length !== 1 ||
          changes.publishWorkflow.newValue?.platformNames?.[0] !== "DYNAMIC_WEIBO")
      ) {
        setConfigured(false);
        setError("发布配置已变更，请返回首页重新选择微博并完成登录配置");
      }
    };
    chrome.storage.onChanged.addListener(changed);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(changed);
    };
  }, []);

  if (!configured)
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-5 p-8">
        <h1 className="text-2xl font-semibold">微博后台请求实验</h1>
        {checkingWorkflow ? <output>正在校验发布流程……</output> : <p role="alert">{error}</p>}
        <a href={chrome.runtime.getURL("options.html")}>返回首页：选择平台 → 配置登录 → 编辑发布</a>
      </main>
    );

  const run = async (operation: "inspect" | "upload" | "publish" | "verify") => {
    setRunning(true);
    setError("");
    setReport(null);
    let blobUrl: string | undefined;
    try {
      if (operation === "upload") {
        if (!image) throw new Error("请先选择一张测试图片");
        blobUrl = URL.createObjectURL(image);
      }
      const response = await chrome.runtime.sendMessage({
        action: "PUPU_WEIBO_REQUEST_EXPERIMENT",
        operation,
        blobUrl,
        content,
        imageId,
        confirmed,
        attemptId: attemptId.current,
      });
      if (!response?.ok) throw new Error(response?.error || "扩展后台没有返回实验结果");
      setReport(response.report);
      if (response.report.uploaded) setImageId(response.report.uploaded.imageId);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      setRunning(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 p-8">
      <h1 className="text-2xl font-semibold">微博后台请求实验</h1>
      <p>后台直接请求真实微博页面、发布配置、图片上传和发送接口，不打开平台标签页，不注入或点击平台页面。</p>
      <p>复用当前 Firefox 的微博登录态，登录失效时明确报错。本实验尚不包含内嵌扫码登录。只有明确确认后才会公开发送。</p>
      <button className="rounded border p-3" disabled={running} onClick={() => void run("inspect")}>
        检查登录态与真实发布页面
      </button>
      <label className="flex flex-col gap-2">
        测试图片（最多 20 MB）
        <input
          type="file"
          accept="image/*"
          disabled={running || submitAttempted}
          onChange={(event) => {
            setImage(event.target.files?.[0] || null);
            setImageId("");
            setConfirmed(false);
            setReport(null);
          }}
        />
      </label>
      <button
        className="rounded border p-3"
        disabled={running || !image || submitAttempted}
        onClick={() => void run("upload")}>
        通过后台上传图片（不发送微博）
      </button>
      <label className="flex flex-col gap-2">
        公开微博正文（实验限 140 字）
        <textarea
          className="min-h-24 rounded border p-3"
          value={content}
          maxLength={140}
          disabled={running || submitAttempted}
          onChange={(event) => {
            setContent(event.target.value);
            setConfirmed(false);
          }}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={confirmed}
          disabled={running || submitAttempted}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        我确认将以上正文和已上传图片公开发送到当前微博账号
      </label>
      <button
        className="rounded border p-3"
        disabled={running || !confirmed || !content.trim() || !imageId || submitAttempted}
        onClick={() => {
          setSubmitAttempted(true);
          void run("publish");
        }}>
        公开发送并核验结果
      </button>
      <button className="rounded border p-3" disabled={running} onClick={() => void run("verify")}>
        仅重新核验上次提交（不重发）
      </button>
      {running && <output>正在请求微博，请稍候……</output>}
      {error && <p role="alert">{error}</p>}
      {report && (
        <output className="flex flex-col gap-2 rounded border p-4">
          <p>
            已验证登录态；真实页面 HTTP {report.pageStatus}，发布配置 HTTP {report.composerStatus}。
          </p>
          {report.uploaded && (
            <p>
              图片已上传，HTTP {report.uploaded.status}，素材 ID：{report.uploaded.imageId}
            </p>
          )}
          {report.publication ? (
            <>
              <p>
                {report.publication.verified
                  ? "公开发布已核验：正文一致、图片一致、公开可见。"
                  : "微博已接收提交，但公开内容核验尚未通过；请勿重复发送，可重新核验。"}
              </p>
              <p>
                提交 HTTP {report.publication.submitStatus}，回读 HTTP {report.publication.readbackStatus}。
              </p>
              <a href={report.publication.url} target="_blank" rel="noreferrer">
                查看已提交微博
              </a>
            </>
          ) : (
            <p>本次操作未发送微博。</p>
          )}
        </output>
      )}
    </main>
  );
}
