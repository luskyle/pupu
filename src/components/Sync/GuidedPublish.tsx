import { Button, Spinner, Tab, Tabs } from "@heroui/react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, LockKeyhole, RefreshCw } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { PlatformLogin, WorkflowType } from "~background/services/publish-workflow";
import { type PlatformInfo, getPlatformInfos } from "~sync/common";
import { logger } from "~utils/logger";
import { requestPublishWorkflow } from "~utils/publish-workflow";
import LoginCardBody from "./LoginCardBody";
import PlatformCheckbox from "./PlatformCheckbox";

const TYPE_LABELS: Record<WorkflowType, string> = { DYNAMIC: "动态", VIDEO: "视频", ARTICLE: "文章" };
const STORAGE_KEYS: Record<WorkflowType, string> = {
  DYNAMIC: "dynamicPlatforms",
  VIDEO: "videoPlatforms",
  ARTICLE: "articlePlatforms",
};
type Step = "platforms" | "login" | "editor";

export default function GuidedPublish({
  initialType,
  renderEditor,
  active = true,
}: {
  initialType: WorkflowType;
  renderEditor: (type: WorkflowType, selected: string[]) => ReactNode;
  active?: boolean;
}) {
  const [type, setType] = useState(initialType);
  const [step, setStep] = useState<Step>("platforms");
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [logins, setLogins] = useState<PlatformLogin[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mountedTypes, setMountedTypes] = useState<WorkflowType[]>([]);
  const checking = useRef<Promise<{ configured: boolean; logins: PlatformLogin[] }> | null>(null);
  useEffect(() => {
    void chrome.storage.local
      .set({ activePublishTab: active && step === "editor" ? type.toLowerCase() : "about" })
      .catch((error) => logger.error("更新发布流程视图失败:", error));
  }, [active, step, type]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    void Promise.allSettled([getPlatformInfos(type), requestPublishWorkflow("read")]).then(
      ([platformResult, workflowResult]) => {
        if (!alive) return;
        if (platformResult.status === "rejected") {
          setError(
            platformResult.reason instanceof Error ? platformResult.reason.message : String(platformResult.reason),
          );
          setLoading(false);
          return;
        }
        const infos = platformResult.value;
        setPlatforms(infos);
        if (workflowResult.status === "rejected") {
          setError(
            workflowResult.reason instanceof Error ? workflowResult.reason.message : String(workflowResult.reason),
          );
          setSelected([]);
          setLoading(false);
          return;
        }
        const response = workflowResult.value;
        const saved = response.workflow?.type === type ? response.workflow.platformNames : [];
        setSelected(saved.filter((name) => infos.some((info) => info.name === name)));
        setLoading(false);
      },
      (error) => {
        if (!alive) return;
        setError(error instanceof Error ? error.message : String(error));
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [type]);

  const refreshLogins = useCallback(() => {
    if (checking.current) return checking.current;
    const pending = requestPublishWorkflow("configure")
      .then((response) => {
        if (!response.workflow || !response.logins) throw new Error("登录校验结果不完整");
        if (
          response.workflow.type !== type ||
          response.workflow.platformNames.length !== selected.length ||
          response.workflow.platformNames.some((name) => !selected.includes(name))
        )
          throw new Error("发布平台已在其他页面变更，请返回第一步重新选择");
        setLogins(response.logins);
        return { configured: response.workflow.configured, logins: response.logins };
      })
      .finally(() => {
        if (checking.current === pending) checking.current = null;
      });
    checking.current = pending;
    return pending;
  }, [type, selected]);

  useEffect(() => {
    if (step !== "login") return;
    let alive = true;
    const check = async () => {
      try {
        await refreshLogins();
      } catch (error) {
        if (alive) setError(error instanceof Error ? error.message : String(error));
      }
    };
    const timer = setInterval(() => void check(), 10_000);
    void check();
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [step, refreshLogins]);

  useEffect(() => {
    if (step !== "editor") return;
    let alive = true;
    const check = async () => {
      try {
        if (!(await refreshLogins()).configured && alive) {
          setError("登录已失效，请重新完成登录配置；编辑内容已保留");
          setStep("login");
          await chrome.storage.local.set({ activePublishTab: "about" });
        }
      } catch (error) {
        if (alive) {
          setError(error instanceof Error ? error.message : String(error));
          setStep("login");
        }
      }
    };
    const changed = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === "local" && changes.publishWorkflow?.newValue?.configured === false) {
        setLogins([]);
        setError("发布配置或登录状态已变更，请重新完成登录配置；编辑内容已保留");
        setStep("login");
      }
    };
    const timer = setInterval(() => void check(), 60_000);
    window.addEventListener("focus", check);
    chrome.storage.onChanged.addListener(changed);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      chrome.storage.onChanged.removeListener(changed);
    };
  }, [step, refreshLogins]);

  const beginLogin = async () => {
    setBusy(true);
    setError("");
    try {
      await requestPublishWorkflow("select", { type, names: selected });
      checking.current = null;
      localStorage.setItem(STORAGE_KEYS[type], JSON.stringify(selected));
      setLogins([]);
      setStep("login");
      await refreshLogins();
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const enterEditor = async () => {
    setBusy(true);
    setError("");
    try {
      if (!(await refreshLogins()).configured) throw new Error("所有所选平台都通过真实登录校验后，才能进入编辑");
      await chrome.storage.local.set({ activePublishTab: type.toLowerCase() });
      setMountedTypes((previous) => (previous.includes(type) ? previous : [...previous, type]));
      setStep("editor");
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const backToPlatforms = async () => {
    setBusy(true);
    try {
      await requestPublishWorkflow("select", { type, names: selected });
      checking.current = null;
      setStep("platforms");
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const ready = logins.length > 0 && logins.every((login) => login.status === "authenticated");
  const authenticatedCount = logins.filter((login) => login.status === "authenticated").length;

  return (
    <div className="flex flex-col gap-6" data-workflow-step={step}>
      <ol aria-label="发布流程" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm sm:gap-x-5">
        {(["platforms", "login", "editor"] as const).map((item, index, steps) => (
          <li
            key={item}
            aria-current={step === item ? "step" : undefined}
            className={`flex items-center gap-2 ${step === item ? "font-semibold text-primary" : "text-slate-500 dark:text-slate-400"}`}>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                step === item
                  ? "bg-primary text-white"
                  : index < steps.indexOf(step)
                    ? "bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-200"
                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}>
              {index < steps.indexOf(step) ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
            </span>
            {["选择平台", "登录配置", "编辑发布"][index]}
            {index < steps.length - 1 && <span className="ml-1 h-px w-4 bg-slate-200 dark:bg-slate-700 sm:w-8" />}
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="rounded-lg border border-danger p-3 text-danger">
          {error}
        </p>
      )}
      {step === "platforms" && (
        <section className="flex flex-col gap-4" aria-label="选择发布平台">
          <h2 className="text-xl font-semibold">先选择发布平台</h2>
          <p className="text-sm text-default-500">下一步完成所选平台的登录配置；未登录时不能编辑或发布内容。</p>
          <Tabs
            aria-label="发布类型"
            selectedKey={type}
            onSelectionChange={(key) => {
              if (key === "DYNAMIC" || key === "VIDEO" || key === "ARTICLE") {
                setType(key);
                setSelected([]);
                setLogins([]);
              }
            }}>
            {Object.entries(TYPE_LABELS).map(([key, title]) => (
              <Tab key={key} title={title} />
            ))}
          </Tabs>
          {loading ? (
            <Spinner />
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {platforms.map((platform) => (
                <PlatformCheckbox
                  key={platform.name}
                  platformInfo={platform}
                  isSelected={selected.includes(platform.name)}
                  isDisabled={busy}
                  onChange={(name, checked) =>
                    setSelected((previous) =>
                      checked ? [...previous, name] : previous.filter((value) => value !== name),
                    )
                  }
                />
              ))}
            </div>
          )}
          <Button
            color="primary"
            isDisabled={loading || !selected.length || busy}
            isLoading={busy}
            onPress={beginLogin}>
            下一步：登录配置
          </Button>
        </section>
      )}
      {step === "login" && (
        <section className="flex flex-col gap-6" aria-label="平台登录配置">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-widest text-primary">STEP 02 / 登录配置</p>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                连接你的发布平台
              </h2>
              <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                登录所选平台，完成验证后即可开始创作。
              </p>
            </div>
            <div
              aria-live="polite"
              className="rounded-full border border-slate-200 bg-white/70 px-4 py-2 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
              {logins.length ? `已验证 ${authenticatedCount} / ${logins.length}` : "正在检查登录状态"}
            </div>
          </div>

          {!logins.length && (
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/70 p-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400">
              {error ? (
                "未能获取登录状态，请重新检查。"
              ) : (
                <>
                  <Spinner size="sm" /> 正在检查所选平台，请稍候…
                </>
              )}
            </div>
          )}
          <div className={logins.length > 1 ? "grid gap-4 lg:grid-cols-2" : "max-w-3xl"}>
            {logins.map((login) => {
              const platform = platforms.find((item) => item.accountKey === login.accountKey);
              const authenticated = login.status === "authenticated";
              const statusLabel =
                login.status === "authenticated"
                  ? "已连接"
                  : login.status === "unsupported"
                    ? "暂不支持验证"
                    : login.status === "error"
                      ? "验证遇到问题"
                      : "等待登录";
              return (
                <article
                  key={login.accountKey}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white p-2 dark:border-slate-700">
                        {platform?.faviconUrl ? (
                          <img src={platform.faviconUrl} alt="" className="h-full w-full object-contain" />
                        ) : (
                          <LockKeyhole className="h-5 w-5 text-slate-500" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {login.platformName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">平台登录</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                        authenticated
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : login.status === "unauthenticated"
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400"
                      }`}>
                      {statusLabel}
                    </span>
                  </div>

                  {authenticated ? (
                    <div className="flex items-start gap-4 px-5 py-6">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-slate-800 dark:text-slate-100">已登录并通过实时校验</p>
                        <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                          当前浏览器的登录状态有效，无需重复登录。
                        </p>
                      </div>
                    </div>
                  ) : (
                    <LoginCardBody login={login} busy={busy} refreshLogins={refreshLogins} />
                  )}
                </article>
              );
            })}
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-6">登录状态由平台实时验证。登录信息保留在浏览器中，失效后可重新登录。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-5 dark:border-slate-800">
            <Button
              variant="light"
              isDisabled={busy}
              onPress={backToPlatforms}
              startContent={<ArrowLeft className="h-4 w-4" />}>
              返回选择平台
            </Button>
            <Button
              variant="flat"
              isDisabled={busy}
              startContent={<RefreshCw className="h-4 w-4" />}
              onPress={async () => {
                setBusy(true);
                setError("");
                try {
                  await refreshLogins();
                } catch (error) {
                  setError(error instanceof Error ? error.message : String(error));
                } finally {
                  setBusy(false);
                }
              }}>
              重新检查登录状态
            </Button>
            <Button
              color="primary"
              className="sm:ml-auto"
              isDisabled={!ready || busy}
              isLoading={busy}
              endContent={ready ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              onPress={enterEditor}>
              下一步：编辑发布
            </Button>
          </div>
        </section>
      )}
      {step === "editor" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            发布到：
            {platforms
              .filter((platform) => selected.includes(platform.name))
              .map((platform) => platform.platformName)
              .join("、")}
          </p>
          <Button variant="light" onPress={backToPlatforms} isDisabled={busy}>
            重新选择平台 / 配置登录
          </Button>
        </div>
      )}
      {mountedTypes.map((editorType) => (
        <div
          key={editorType}
          className={step === "editor" && editorType === type ? "" : "hidden"}
          data-publish-type={editorType.toLowerCase()}>
          {renderEditor(editorType, editorType === type ? selected : [])}
        </div>
      ))}
    </div>
  );
}
