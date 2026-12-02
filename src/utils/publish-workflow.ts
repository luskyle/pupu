import type { LoginQr, PlatformLogin, PublishWorkflow, WorkflowType } from "~background/services/publish-workflow";

export interface WorkflowResponse {
  ok: true;
  workflow?: PublishWorkflow;
  logins?: PlatformLogin[];
  qr?: LoginQr;
  status?: "pending" | "scanned" | "expired" | "authenticated" | "verification-required";
}

export async function requestPublishWorkflow(
  operation: "read" | "select" | "configure" | "qr" | "poll" | "cancel-qr",
  data?: { type?: WorkflowType; names?: string[]; flowId?: string; accountKey?: string },
): Promise<WorkflowResponse> {
  const response = await chrome.runtime.sendMessage({ action: "PUPU_PUBLISH_WORKFLOW", operation, ...data });
  if (!response?.ok) throw new Error(response?.error || "扩展后台没有返回发布流程结果");
  return response;
}
