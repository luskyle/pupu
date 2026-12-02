import type { PlatformInfo } from "./common";
import { DynamicFacebook } from "./dynamic/facebook";
import { DynamicRednote } from "./dynamic/rednote";
import { DynamicWeibo } from "./dynamic/weibo";
import { DynamicX } from "./dynamic/x";
import { DynamicZhihu } from "./dynamic/zhihu";

export const DynamicInfoMap: Record<string, PlatformInfo> = {
  DYNAMIC_X: {
    type: "DYNAMIC",
    name: "DYNAMIC_X",
    homeUrl: "https://x.com/home",
    faviconUrl: chrome.runtime.getURL("assets/platforms/x.png"),
    platformName: chrome.i18n.getMessage("platformX"),
    injectUrl: "https://x.com/home",
    injectFunction: DynamicX,
    tags: ["International"],
    accountKey: "x",
  },
  DYNAMIC_REDNOTE: {
    type: "DYNAMIC",
    name: "DYNAMIC_REDNOTE",
    homeUrl: "https://creator.xiaohongshu.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/rednote.ico"),
    platformName: chrome.i18n.getMessage("platformRednote"),
    injectUrl: "https://creator.xiaohongshu.com/publish/publish?target=image",
    injectFunction: DynamicRednote,
    tags: ["CN"],
    accountKey: "rednote",
  },
  DYNAMIC_WEIBO: {
    type: "DYNAMIC",
    name: "DYNAMIC_WEIBO",
    homeUrl: "https://weibo.com",
    faviconUrl: chrome.runtime.getURL("assets/platforms/weibo.ico"),
    platformName: chrome.i18n.getMessage("platformWeibo"),
    injectUrl: "https://weibo.com",
    injectFunction: DynamicWeibo,
    tags: ["CN"],
    accountKey: "weibo",
  },
  DYNAMIC_ZHIHU: {
    type: "DYNAMIC",
    name: "DYNAMIC_ZHIHU",
    homeUrl: "https://www.zhihu.com",
    faviconUrl: chrome.runtime.getURL("assets/platforms/zhihu.ico"),
    platformName: chrome.i18n.getMessage("platformZhihu"),
    injectUrl: "https://www.zhihu.com",
    injectFunction: DynamicZhihu,
    tags: ["CN"],
    accountKey: "zhihu",
  },
  DYNAMIC_FACEBOOK: {
    type: "DYNAMIC",
    name: "DYNAMIC_FACEBOOK",
    homeUrl: "https://www.facebook.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/facebook.svg"),
    platformName: chrome.i18n.getMessage("platformFacebook"),
    injectUrl: "https://www.facebook.com/",
    injectFunction: DynamicFacebook,
    tags: ["International"],
    accountKey: "facebook",
  },
};
