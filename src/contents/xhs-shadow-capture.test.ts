// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

vi.mock("~utils/logger", () => ({ logger: { debug: vi.fn() } }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("发布桥接区分禁用按钮和实际点击，并且只派发一次 click", async () => {
  await import("./xhs-shadow-capture");
  const button = document.createElement("button");
  button.textContent = "发布";
  button.disabled = true;
  document.body.appendChild(button);
  const click = vi.fn();
  button.addEventListener("click", click);
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});

  window.dispatchEvent(new MessageEvent("message", { data: { type: "XHS_CLICK_PUBLISH", requestId: "disabled" } }));
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({ requestId: "disabled", found: true, clicked: false, disabled: true }),
    "*",
  );
  expect(click).not.toHaveBeenCalled();

  button.disabled = false;
  window.dispatchEvent(new MessageEvent("message", { data: { type: "XHS_CLICK_PUBLISH", requestId: "enabled" } }));
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({ requestId: "enabled", found: true, clicked: true, disabled: false }),
    "*",
  );
  expect(click).toHaveBeenCalledTimes(1);
});

it("仅在全部图片上传完成时返回成功，失败时明确报告", async () => {
  await import("./xhs-shadow-capture");
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  const check = () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "XHS_IS_UPLOAD_DONE", requestId: "upload", expectedCount: 2 },
      }),
    );
    return post.mock.lastCall?.[0];
  };
  document.body.innerHTML = `
    <img class="avatar">
    <div class="img-container"><img class="img preview"><button class="edit-btn">编辑</button></div>
    <div class="img-container"><img class="img preview"><div class="mask uploading"></div></div>
  `;
  expect(check()).toMatchObject({ done: false, failed: false });
  document.querySelector(".mask.uploading")?.classList.replace("uploading", "failed");
  expect(check()).toMatchObject({ done: false, failed: true });
  document.querySelector(".mask.failed")?.remove();
  document
    .querySelectorAll(".img-container")[1]
    .insertAdjacentHTML("beforeend", '<button class="edit-btn">编辑</button>');
  expect(check()).toMatchObject({ done: true, failed: false });
  document.querySelector(".img-container")?.remove();
  expect(check()).toMatchObject({ done: false, failed: false });
});

it("在页面环境重建图片文件并触发上传", async () => {
  await import("./xhs-shadow-capture");
  class TestDataTransfer {
    files: File[] = [];
    items = { add: (file: File) => this.files.push(file) };
  }
  vi.stubGlobal("DataTransfer", TestDataTransfer);
  document.body.innerHTML = '<input type="file">';
  const input = document.querySelector("input");
  if (!input) throw new Error("test input missing");
  Object.defineProperty(input, "files", { writable: true, value: [] });
  const change = vi.fn();
  input.addEventListener("change", change);
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  window.dispatchEvent(
    new MessageEvent("message", {
      data: {
        type: "XHS_UPLOAD_IMAGES",
        requestId: "upload-file",
        files: [{ name: "test.png", type: "image/png", bytes: new Uint8Array([1, 2, 3]).buffer }],
      },
    }),
  );
  expect(post).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: "XHS_UPLOAD_IMAGES_RESULT", requestId: "upload-file", ok: true }),
    "*",
  );
  expect(input.files?.[0]).toMatchObject({ name: "test.png", type: "image/png", size: 3 });
  expect(change).toHaveBeenCalledOnce();
});
