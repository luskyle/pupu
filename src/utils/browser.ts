export function isFirefox(): boolean {
  const browser = (globalThis as typeof globalThis & { browser?: { runtime?: { getBrowserInfo?: unknown } } }).browser;
  if (typeof browser?.runtime?.getBrowserInfo === "function") return true;
  return typeof chrome !== "undefined" && chrome.runtime?.getURL?.("").startsWith("moz-extension://") === true;
}
