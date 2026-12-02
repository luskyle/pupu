import { Button, Spinner } from "@heroui/react";
import { ExternalLink, QrCode, RefreshCw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import type { LoginQr, PlatformLogin } from "~background/services/publish-workflow";
import { logger } from "~utils/logger";
import { requestPublishWorkflow } from "~utils/publish-workflow";

export default function LoginCardBody({
  login,
  busy,
  refreshLogins,
}: {
  login: PlatformLogin;
  busy: boolean;
  refreshLogins: () => Promise<{ configured: boolean; logins: PlatformLogin[] }>;
}) {
  const [qr, setQr] = useState<LoginQr | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!login.qrSupported) return;
    let active = true;
    let flowId: string | undefined;
    setQr(null);
    setLoading(true);
    setUnavailable(false);
    setStatus("");
    const cancel = (id: string) =>
      void requestPublishWorkflow("cancel-qr", { flowId: id }).catch((error) =>
        logger.error("取消登录二维码失败:", error),
      );
    void requestPublishWorkflow("qr", { accountKey: login.accountKey })
      .then((response) => {
        if (!response.qr || (!response.qr.imageUrl && !response.qr.qrUrl)) throw new Error("平台未返回二维码");
        flowId = response.qr.flowId;
        if (!active) {
          cancel(flowId);
          return;
        }
        setQr(response.qr);
        setStatus(`请使用${login.platformName}手机 App 扫码，并在手机上确认登录`);
      })
      .catch((error) => {
        if (active) setStatus(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (flowId) cancel(flowId);
    };
  }, [login.accountKey, login.platformName, login.qrSupported, version]);

  useEffect(() => {
    if (!qr) return;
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
            setStatus("已扫码，请在手机上确认登录");
            break;
          case "expired":
            active = false;
            setUnavailable(true);
            setStatus("二维码已过期，请刷新二维码");
            break;
          case "authenticated":
            await refreshLogins();
            active = false;
            break;
          case "verification-required":
            setUnavailable(true);
            setStatus("扫码已确认，但会话尚未验证，请使用官方登录入口完成安全验证");
            await refreshLogins();
            active = false;
            break;
          default:
            throw new Error("登录二维码状态不完整");
        }
      } catch (error) {
        if (active) {
          setUnavailable(true);
          setStatus(error instanceof Error ? error.message : String(error));
        }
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
    };
  }, [qr, refreshLogins]);

  return (
    <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
      {login.qrSupported && (
        <div className="relative flex h-44 w-44 shrink-0 items-center justify-center self-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700">
          {qr && !unavailable ? (
            qr.qrUrl ? (
              <QRCodeSVG
                value={qr.qrUrl}
                size={160}
                marginSize={4}
                role="img"
                aria-label={`${login.platformName}官方登录二维码`}
              />
            ) : (
              <img
                src={qr.imageUrl}
                width={160}
                height={160}
                alt={`${login.platformName}官方登录二维码`}
                className="h-full w-full object-contain"
                onError={() => {
                  setUnavailable(true);
                  setStatus("官方二维码图片加载失败，请刷新或使用官方登录入口");
                }}
              />
            )
          ) : (
            <div className="flex flex-col items-center gap-2 text-center text-xs text-slate-500">
              {loading ? <Spinner size="sm" /> : <QrCode className="h-8 w-8 text-slate-400" aria-hidden="true" />}
              {loading ? "正在获取官方二维码" : "二维码暂不可用"}
            </div>
          )}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1">
          <p className="font-medium text-slate-800 dark:text-slate-100">
            {login.status === "unsupported"
              ? "暂不能验证此平台"
              : login.qrSupported
                ? `使用${login.platformName} App 扫码登录`
                : "前往平台完成登录"}
          </p>
          <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
            {login.status === "unsupported"
              ? "此平台尚未接入实时登录验证，暂时无法继续发布。"
              : login.qrSupported
                ? `二维码由${login.platformName}官方提供。`
                : "请通过官方入口登录，完成后返回这里检查状态。"}
          </p>
          {login.message && (
            <p aria-live="polite" className="break-words text-sm leading-6 text-amber-700 dark:text-amber-400">
              {login.message}
            </p>
          )}
          {login.qrSupported && status && (
            <p
              data-qr-status
              aria-live="polite"
              className="break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
              {status}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {login.qrSupported && (
            <Button
              size="sm"
              variant="flat"
              isDisabled={busy || loading}
              startContent={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onPress={() => setVersion((value) => value + 1)}>
              刷新{login.platformName}登录二维码
            </Button>
          )}
          <Button
            as="a"
            href={login.loginUrl}
            target="_blank"
            rel="noreferrer"
            size="sm"
            variant="bordered"
            endContent={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}>
            打开{login.platformName}官方登录
          </Button>
        </div>
      </div>
    </div>
  );
}
