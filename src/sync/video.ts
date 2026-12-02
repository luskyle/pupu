import type { PlatformInfo } from "./common";
import { VideoBilibili } from "./video/bilibili";
import { VideoDouyin } from "./video/douyin";
import { VideoKuaishou } from "./video/kuaishou";
import { VideoRednote } from "./video/rednote";
import { VideoTiktok } from "./video/tiktok";
import { VideoWeibo } from "./video/weibo";
import { VideoWeiXinChannel } from "./video/weixinchannel";
import { VideoYoutube } from "./video/youtube";
import { VideoZhihu } from "./video/zhihu";

export const VideoInfoMap: Record<string, PlatformInfo> = {
  VIDEO_BILIBILI: {
    type: "VIDEO",
    name: "VIDEO_BILIBILI",
    homeUrl: "https://member.bilibili.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/bilibili.ico"),
    platformName: chrome.i18n.getMessage("platformBilibili"),
    injectUrl: "https://member.bilibili.com/platform/upload/video/frame",
    injectFunction: VideoBilibili,
    tags: ["CN"],
    accountKey: "bilibili",
  },
  VIDEO_DOUYIN: {
    type: "VIDEO",
    name: "VIDEO_DOUYIN",
    homeUrl: "https://creator.douyin.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/douyin.ico"),
    platformName: chrome.i18n.getMessage("platformDouyin"),
    injectUrl: "https://creator.douyin.com/creator-micro/content/upload",
    injectFunction: VideoDouyin,
    tags: ["CN"],
    accountKey: "douyin",
  },
  VIDEO_YOUTUBE: {
    type: "VIDEO",
    name: "VIDEO_YOUTUBE",
    homeUrl: "https://studio.youtube.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/youtube.svg"),
    platformName: chrome.i18n.getMessage("platformYoutube"),
    injectUrl: "https://studio.youtube.com/",
    injectFunction: VideoYoutube,
    tags: ["International"],
    accountKey: "youtube",
  },
  VIDEO_REDNOTE: {
    type: "VIDEO",
    name: "VIDEO_REDNOTE",
    homeUrl: "https://creator.xiaohongshu.com",
    faviconUrl: chrome.runtime.getURL("assets/platforms/rednote.ico"),
    platformName: chrome.i18n.getMessage("platformRednote"),
    injectUrl: "https://creator.xiaohongshu.com/publish/publish?target=video",
    injectFunction: VideoRednote,
    tags: ["CN"],
    accountKey: "rednote",
  },
  VIDEO_TIKTOK: {
    type: "VIDEO",
    name: "VIDEO_TIKTOK",
    homeUrl: "https://www.tiktok.com/tiktokstudio",
    faviconUrl: chrome.runtime.getURL("assets/platforms/tiktok.png"),
    platformName: chrome.i18n.getMessage("platformTiktok"),
    injectUrl: "https://www.tiktok.com/tiktokstudio/upload",
    injectFunction: VideoTiktok,
    tags: ["International"],
    accountKey: "tiktok",
  },
  VIDEO_WEIXINCHANNEL: {
    type: "VIDEO",
    name: "VIDEO_WEIXINCHANNEL",
    homeUrl: "https://channels.weixin.qq.com/platform",
    faviconUrl: chrome.runtime.getURL("assets/platforms/weixinchannel.png"),
    platformName: chrome.i18n.getMessage("platformWeiXinVideo"),
    injectUrl: "https://channels.weixin.qq.com/platform/post/create",
    injectFunction: VideoWeiXinChannel,
    tags: ["CN"],
    accountKey: "weixinchannel",
  },
  VIDEO_KUAISHOU: {
    type: "VIDEO",
    name: "VIDEO_KUAISHOU",
    homeUrl: "https://cp.kuaishou.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/kuaishou.ico"),
    platformName: chrome.i18n.getMessage("platformKuaishou"),
    injectUrl: "https://cp.kuaishou.com/article/publish/video",
    injectFunction: VideoKuaishou,
    tags: ["CN"],
    accountKey: "kuaishou",
  },
  VIDEO_WEIBO: {
    type: "VIDEO",
    name: "VIDEO_WEIBO",
    homeUrl: "https://weibo.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/weibo.ico"),
    platformName: chrome.i18n.getMessage("platformWeibo"),
    injectUrl: "https://weibo.com/upload/channel",
    injectFunction: VideoWeibo,
    tags: ["CN"],
    accountKey: "weibo",
  },
  VIDEO_ZHIHU: {
    type: "VIDEO",
    name: "VIDEO_ZHIHU",
    homeUrl: "https://www.zhihu.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/zhihu.ico"),
    platformName: chrome.i18n.getMessage("platformZhihu"),
    injectUrl: "https://www.zhihu.com/zvideo/upload-video",
    injectFunction: VideoZhihu,
    tags: ["CN"],
    accountKey: "zhihu",
  },
};
