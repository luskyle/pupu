import { Article51CTO } from "./article/51cto";
import { ArticleCSDN } from "./article/csdn";
import { ArticleInfoQ } from "./article/infoq";
import { ArticleJianshu } from "./article/jianshu";
import { ArticleJuejin } from "./article/juejin";
import { ArticleSSPai } from "./article/sspai";
import { ArticleWeixin } from "./article/weixin";
import { ArticleZhihu } from "./article/zhihu";
import { ArticleZsxq } from "./article/zsxq";
import type { PlatformInfo } from "./common";

export const ArticleInfoMap: Record<string, PlatformInfo> = {
  ARTICLE_CSDN: {
    type: "ARTICLE",
    name: "ARTICLE_CSDN",
    homeUrl: "https://mp.csdn.net/mp_blog/creation/editor",
    faviconUrl: chrome.runtime.getURL("assets/platforms/csdn.ico"),
    platformName: chrome.i18n.getMessage("platformCSDN"),
    injectUrl: "https://mp.csdn.net/mp_blog/creation/editor",
    injectFunction: ArticleCSDN,
    tags: ["CN"],
    accountKey: "csdn",
  },
  ARTICLE_ZHIHU: {
    type: "ARTICLE",
    name: "ARTICLE_ZHIHU",
    homeUrl: "https://zhuanlan.zhihu.com/write",
    faviconUrl: chrome.runtime.getURL("assets/platforms/zhihu.ico"),
    platformName: chrome.i18n.getMessage("platformZhihu"),
    injectUrl: "https://zhuanlan.zhihu.com/write",
    injectFunction: ArticleZhihu,
    tags: ["CN"],
    accountKey: "zhihu",
  },
  ARTICLE_JUEJIN: {
    type: "ARTICLE",
    name: "ARTICLE_JUEJIN",
    homeUrl: "https://juejin.cn/editor/drafts/new?v=2",
    faviconUrl: chrome.runtime.getURL("assets/platforms/juejin.ico"),
    platformName: chrome.i18n.getMessage("platformJuejin"),
    injectUrl: "https://juejin.cn/editor/drafts/new?v=2",
    injectFunction: ArticleJuejin,
    tags: ["CN"],
    accountKey: "juejin",
  },
  ARTICLE_JIANSHU: {
    type: "ARTICLE",
    name: "ARTICLE_JIANSHU",
    homeUrl: "https://www.jianshu.com/writer",
    faviconUrl: chrome.runtime.getURL("assets/platforms/jianshu.ico"),
    platformName: chrome.i18n.getMessage("platformJianshu"),
    injectUrl: "https://www.jianshu.com/writer",
    injectFunction: ArticleJianshu,
    tags: ["CN"],
    accountKey: "jianshu",
  },
  ARTICLE_WEIXIN: {
    type: "ARTICLE",
    name: "ARTICLE_WEIXIN",
    homeUrl: "https://mp.weixin.qq.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/weixin.png"),
    platformName: chrome.i18n.getMessage("platformWeixin"),
    injectUrl: "https://mp.weixin.qq.com/",
    injectFunction: ArticleWeixin,
    tags: ["CN"],
    accountKey: "weixin",
  },
  ARTICLE_SSPAI: {
    type: "ARTICLE",
    name: "ARTICLE_SSPAI",
    homeUrl: "https://sspai.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/sspai.ico"),
    platformName: chrome.i18n.getMessage("platformSSPai"),
    injectUrl: "https://sspai.com/write",
    injectFunction: ArticleSSPai,
    tags: ["CN"],
    accountKey: "sspai",
  },
  ARTICLE_51CTO: {
    type: "ARTICLE",
    name: "ARTICLE_51CTO",
    homeUrl: "https://www.51cto.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/51cto.ico"),
    platformName: chrome.i18n.getMessage("platform51CTO"),
    injectUrl: "https://blog.51cto.com/blogger/publish?old=1",
    injectFunction: Article51CTO,
    tags: ["CN"],
    accountKey: "51cto",
  },
  ARTICLE_INFOQ: {
    type: "ARTICLE",
    name: "ARTICLE_INFOQ",
    homeUrl: "https://www.infoq.cn/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/infoq.png"),
    platformName: chrome.i18n.getMessage("platformInfoQ"),
    injectUrl: "https://xie.infoq.cn/",
    injectFunction: ArticleInfoQ,
    tags: ["CN"],
    accountKey: "infoq",
  },
  // experimental(待线上验证):Zsxq ARTICLE DOM 路径
  ARTICLE_ZSXQ: {
    type: "ARTICLE",
    name: "ARTICLE_ZSXQ",
    homeUrl: "https://wx.zsxq.com/",
    faviconUrl: chrome.runtime.getURL("assets/platforms/zsxq.ico"),
    platformName: chrome.i18n.getMessage("platformZSXQ"),
    injectUrl: "https://wx.zsxq.com/",
    injectFunction: ArticleZsxq,
    tags: ["CN"],
    accountKey: "zsxq",
  },
};
