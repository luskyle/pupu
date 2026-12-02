import { afterEach, expect, it, vi } from "vitest";
import { isFirefox } from "./browser";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("detects Firefox content scripts where getBrowserInfo is unavailable", () => {
  vi.stubGlobal("browser", { runtime: { sendMessage: vi.fn() } });
  vi.stubGlobal("chrome", { runtime: { getURL: () => "moz-extension://test/" } });
  expect(isFirefox()).toBe(true);
});

it("does not mistake Chromium content scripts for Firefox", () => {
  vi.stubGlobal("browser", undefined);
  vi.stubGlobal("chrome", { runtime: { getURL: () => "chrome-extension://test/" } });
  expect(isFirefox()).toBe(false);
});
