import { Button, Spinner, Tab, Tabs } from "@heroui/react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { LoginQr, PlatformLogin, WorkflowType } from "~background/services/publish-workflow";
import { type PlatformInfo, getPlatformInfos } from "~sync/common";
import { logger } from "~utils/logger";
import { requestPublishWorkflow } from "~utils/publish-workflow";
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
  renderEditor: (type: WorkflowType) => ReactNode;
  active?: boolean;
}) {
  const [type, setType] = useState(initialType);
  const [step, setStep] = useState<Step>("platforms");
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [logins, setLogins] = useState<PlatformLogin[]>([]);
  const [qr, setQr] = useState<LoginQr | null>(null);
  const [qrStatus, setQrStatus] = useState("");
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

  const generateQr = useCallback(async () => {
    setQrStatus("");
    try {
      const response = await requestPublishWorkflow("qr");
      if (!response.qr) throw new Error("微博未返回二维码");
      setQr(response.qr);
      setQrStatus("请使用微博手机 App 扫码，并在手机上确认登录");
    } catch (error) {
      setQrStatus(error instanceof Error ? error.message : String(error));
    }
  }, []);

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
    if (step !== "login" || !qr) return;
    let active = true;
    let polling = false;
    const poll = async () => {
      if (!active || polling) return;
      polling = true;
      try {
        const result = await requestPublishWorkflow("poll", { flowId: qr.flowId });
        if (!active) return;
        switch (result.status) {
          case "pending":
            break;
          case "scanned":
            setQrStatus("已扫码，请在手机上确认登录");
            break;
          case "expired":
            active = false;
            setQrStatus("二维码已过期，请刷新二维码");
            break;
          case "authenticated":
            active = false;
            setQrStatus("微博登录已验证");
            await refreshLogins();
            break;
          case "verification-required":
            active = false;
            setQrStatus("扫码已确认，但会话尚未验证，请使用官方登录入口完成安全验证");
            await refreshLogins();
            break;
          default:
            throw new Error("登录二维码状态不完整");
        }
      } catch (error) {
        if (active) setQrStatus(error instanceof Error ? error.message : String(error));
        active = false;
      } finally {
        polling = false;
      }
    };
    const timer = setInterval(() => void poll(), 3000);
    void poll();
    return () => {
      active = false;
      clearInterval(timer);
      void requestPublishWorkflow("cancel-qr", { flowId: qr.flowId }).catch((error) =>
        logger.error("取消登录二维码失败:", error),
      );
    };
  }, [step, qr, refreshLogins]);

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
      setStep("login");
      const result = await refreshLogins();
      if (result.logins.some((login) => login.accountKey === "weibo" && login.status !== "authenticated"))
        await generateQr();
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
      setQr(null);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const ready = logins.length > 0 && logins.every((login) => login.status === "authenticated");

  return (
    <div className="flex flex-col gap-6" data-workflow-step={step}>
      <ol aria-label="发布流程" className="flex flex-wrap gap-3 text-sm">
        {(["platforms", "login", "editor"] as const).map((item, index) => (
          <li
            key={item}
            aria-current={step === item ? "step" : undefined}
            className={step === item ? "font-semibold text-primary" : "text-default-500"}>
            {index + 1}. {["选择平台", "登录配置", "编辑发布"][index]}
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
        <section className="flex flex-col gap-4" aria-label="平台登录配置">
          <h2 className="text-xl font-semibold">配置所选平台登录</h2>
          <p className="text-sm text-default-500">
            已有有效登录态会直接通过校验。仅支持已接入的官方二维码；其他平台使用官方登录入口，不生成替代码。
          </p>
          {logins.map((login) => (
            <div key={login.accountKey} className="flex flex-col gap-3 rounded-xl border border-default-200 p-4">
              <h3 className="font-semibold">{login.platformName}</h3>
              <p>{login.status === "authenticated" ? "已登录并通过实时校验" : login.message || "尚未登录"}</p>
              {login.qrSupported && login.status !== "authenticated" && (
                <>
                  {qr && (
                    <img
                      src={qr.imageUrl}
                      width={180}
                      height={180}
                      alt="微博官方登录二维码"
                      onError={() => setQrStatus("官方二维码图片加载失败，请刷新或使用官方登录入口")}
                    />
                  )}
                  <p className="text-sm">{qrStatus}</p>
                  <Button variant="flat" isDisabled={busy} onPress={() => void generateQr()}>
                    刷新微博登录二维码
                  </Button>
                </>
              )}
              {login.status !== "authenticated" && (
                <Button as="a" href={login.loginUrl} target="_blank" rel="noreferrer" variant="bordered">
                  打开{login.platformName}官方登录
                </Button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="light" isDisabled={busy} onPress={backToPlatforms}>
              返回选择平台
            </Button>
            <Button
              variant="flat"
              isDisabled={busy}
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
            <Button color="primary" isDisabled={!ready || busy} isLoading={busy} onPress={enterEditor}>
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
          {renderEditor(editorType)}
        </div>
      ))}
    </div>
  );
}
