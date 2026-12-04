import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const testTab: chrome.tabs.Tab = {
  id: 3,
  index: 0,
  pinned: false,
  highlighted: true,
  windowId: 1,
  active: true,
  incognito: false,
  selected: true,
  discarded: false,
  autoDiscardable: true,
  groupId: -1,
};

function mockBrowser(
  options: {
    grouping?: boolean;
    firefox?: boolean;
    loadResults?: Array<{ result?: unknown; error?: unknown }>;
    results?: Array<{ result?: unknown; error?: unknown }>;
  } = {},
) {
  const create = vi.fn(async ({ url }: { url: string }) => ({
    id: create.mock.calls.length,
    url,
    status: "complete",
  }));
  const execute = vi.fn(async (details: { files?: string[] }) =>
    details.files ? (options.loadResults ?? [{ result: undefined }]) : (options.results ?? [{ result: undefined }]),
  );
  const group = vi.fn(async () => 1);
  const updateGroup = vi.fn(async () => ({}));
  const get = vi.fn(async () => ({ status: "complete", url: "https://example.com/edit" }));
  const sendMessage = vi.fn(async () => ({ ok: true }));
  const listeners = new Set<(tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => void>();
  vi.stubGlobal("browser", options.firefox ? { runtime: { getBrowserInfo: vi.fn() } } : undefined);
  vi.stubGlobal("chrome", {
    i18n: { getMessage: (key: string) => key },
    runtime: { getURL: (file: string) => file, getManifest: () => ({ manifest_version: 3 }) },
    storage: { local: { get: async () => ({}) }, onChanged: { addListener: vi.fn() } },
    tabs: {
      create,
      get,
      sendMessage,
      update: vi.fn(async () => ({})),
      ...(options.grouping === false ? {} : { group }),
      onUpdated: {
        addListener: (listener: (tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => void) =>
          listeners.add(listener),
        removeListener: (
          listener: (tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => void,
        ) => listeners.delete(listener),
      },
    },
    ...(options.grouping === false ? {} : { tabGroups: { update: updateGroup } }),
    scripting: { executeScript: execute },
  });
  return { create, execute, get, group, listeners, sendMessage, updateGroup };
}

describe("dynamic platforms", () => {
  it("only exposes the retained dynamic platforms without removing other publishing types", async () => {
    mockBrowser();
    const { getPlatformInfos, getRawPlatformInfo } = await import("./common");
    const platforms = await getPlatformInfos("DYNAMIC");
    expect(platforms.map((platform) => platform.name)).toEqual([
      "DYNAMIC_WEIBO",
      "DYNAMIC_REDNOTE",
      "DYNAMIC_ZHIHU",
      "DYNAMIC_X",
      "DYNAMIC_FACEBOOK",
    ]);
    expect(getRawPlatformInfo("DYNAMIC_DOUYIN")).toBeFalsy();
    expect(getRawPlatformInfo("VIDEO_DOUYIN")).toBeTruthy();
    expect(getRawPlatformInfo("ARTICLE_WEIXIN")).toBeTruthy();
  });

  describe("video platforms", () => {
    it("only exposes the nine retained video platforms without removing article platforms", async () => {
      mockBrowser();
      const { getPlatformInfos, getRawPlatformInfo } = await import("./common");
      const platforms = await getPlatformInfos("VIDEO");
      expect(platforms.map((platform) => platform.name).sort()).toEqual(
        [
          "VIDEO_DOUYIN",
          "VIDEO_TIKTOK",
          "VIDEO_KUAISHOU",
          "VIDEO_BILIBILI",
          "VIDEO_REDNOTE",
          "VIDEO_ZHIHU",
          "VIDEO_WEIBO",
          "VIDEO_YOUTUBE",
          "VIDEO_WEIXINCHANNEL",
        ].sort(),
      );
      expect(getRawPlatformInfo("VIDEO_BAIJIAHAO")).toBeFalsy();
      expect(getRawPlatformInfo("ARTICLE_ZHIHU")).toBeTruthy();
    });

    it("rejects removed video platforms before opening any tabs", async () => {
      const { create } = mockBrowser();
      const { createTabsForPlatforms } = await import("./common");
      await expect(
        createTabsForPlatforms({
          platforms: [
            { name: "VIDEO_DOUYIN" },
            { name: "VIDEO_BAIJIAHAO", extraConfig: { customInjectUrls: ["https://example.com/"] } },
          ],
          isAutoPublish: false,
          data: { title: "", content: "", video: { name: "video.mp4", url: "blob:video", type: "video/mp4" } },
        }),
      ).rejects.toThrow("未找到平台适配器：VIDEO_BAIJIAHAO");
      expect(create).not.toHaveBeenCalled();
    });
  });

  it("rejects removed platforms before opening any tabs, even with a custom URL", async () => {
    const { create } = mockBrowser();
    const { createTabsForPlatforms } = await import("./common");
    await expect(
      createTabsForPlatforms({
        platforms: [
          { name: "DYNAMIC_WEIBO" },
          { name: "DYNAMIC_WEBHOOK", extraConfig: { customInjectUrls: ["https://example.com/"] } },
        ],
        isAutoPublish: false,
        data: { title: "", content: "", images: [], videos: [] },
      }),
    ).rejects.toThrow("未找到平台适配器：DYNAMIC_WEBHOOK");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("article platforms", () => {
  it("only exposes the retained article platforms without removing other publishing types", async () => {
    mockBrowser();
    const { getPlatformInfos, getRawPlatformInfo } = await import("./common");
    const platforms = await getPlatformInfos("ARTICLE");
    expect(platforms.map((platform) => platform.name).sort()).toEqual(
      [
        "ARTICLE_WEIXIN",
        "ARTICLE_ZHIHU",
        "ARTICLE_CSDN",
        "ARTICLE_51CTO",
        "ARTICLE_JIANSHU",
        "ARTICLE_SSPAI",
        "ARTICLE_ZSXQ",
        "ARTICLE_JUEJIN",
        "ARTICLE_INFOQ",
      ].sort(),
    );
    expect(getRawPlatformInfo("ARTICLE_BAIJIAHAO")).toBeFalsy();
    expect(getRawPlatformInfo("ARTICLE_JIANPIAN")).toBeFalsy();
    expect(getRawPlatformInfo("DYNAMIC_WEIBO")).toBeTruthy();
    expect(getRawPlatformInfo("VIDEO_DOUYIN")).toBeTruthy();
  });

  it("rejects removed article platforms before opening any tabs, even with a custom URL", async () => {
    const { create } = mockBrowser();
    const { createTabsForPlatforms } = await import("./common");
    await expect(
      createTabsForPlatforms({
        platforms: [
          { name: "ARTICLE_WEIXIN" },
          { name: "ARTICLE_WORDPRESS", extraConfig: { customInjectUrls: ["https://example.com/"] } },
        ],
        isAutoPublish: false,
        data: { title: "", digest: "", htmlContent: "", markdownContent: "", cover: null },
      }),
    ).rejects.toThrow("未找到平台适配器：ARTICLE_WORDPRESS");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("platform tab creation", () => {
  it.each([false, true])(
    "keeps Weibo image injection pending beyond the outer deadline (Firefox: %s)",
    async (firefox) => {
      vi.useFakeTimers();
      const { execute } = mockBrowser({ firefox });
      const { injectScriptsToTabs } = await import("./common");
      let complete: (value: Array<{ result: undefined }>) => void = () => {};
      const injection = new Promise<Array<{ result: undefined }>>((resolve) => {
        complete = resolve;
      });
      execute.mockImplementation(async (details) => (details.files ? [{ result: undefined }] : injection));
      let finished = false;
      const pending = injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "DYNAMIC_WEIBO" } }], {
        platforms: [],
        isAutoPublish: false,
        data: {
          title: "",
          content: "",
          images: [{ name: "slow.png", url: "blob:slow", type: "image/png" }],
          videos: [],
        },
      }).then((outcomes) => {
        finished = true;
        return outcomes;
      });
      await vi.advanceTimersByTimeAsync(180_000);
      expect(finished).toBe(false);
      complete([{ result: undefined }]);
      expect((await pending)[0].status).toBe("filled");
    },
  );

  it.each([false, true])("keeps article filling pending without a deadline (Firefox: %s)", async (firefox) => {
    vi.useFakeTimers();
    const { execute } = mockBrowser({ firefox });
    const { injectScriptsToTabs } = await import("./common");
    let complete: (value: Array<{ result: undefined }>) => void = () => {};
    const injection = new Promise<Array<{ result: undefined }>>((resolve) => {
      complete = resolve;
    });
    execute.mockImplementation(async (details) => (details.files ? [{ result: undefined }] : injection));
    let finished = false;
    const pending = injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "ARTICLE_WEIXIN" } }], {
      platforms: [],
      isAutoPublish: false,
      data: { title: "", digest: "", htmlContent: "", markdownContent: "", images: [], cover: null },
    }).then((result) => {
      finished = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(360_000);
    expect(finished).toBe(false);
    complete([{ result: undefined }]);
    expect((await pending)[0].status).toBe("filled");
  });

  it("keeps Rednote filling pending without a deadline", async () => {
    vi.useFakeTimers();
    const { sendMessage } = mockBrowser();
    const { injectScriptsToTabs } = await import("./common");
    let complete: (value: { ok: boolean }) => void = () => {};
    sendMessage.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    let finished = false;
    const pending = injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "DYNAMIC_REDNOTE" } }], {
      platforms: [],
      isAutoPublish: false,
      data: { title: "", content: "", images: [], videos: [] },
    }).then((result) => {
      finished = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(360_000);
    expect(finished).toBe(false);
    complete({ ok: true });
    expect((await pending)[0].status).toBe("filled");
  });

  it("registers and injects every custom URL instead of silently creating unused tabs", async () => {
    vi.useFakeTimers();
    const { execute, group, updateGroup } = mockBrowser();
    const { createTabsForPlatforms } = await import("./common");
    const data = {
      platforms: [
        {
          name: "ARTICLE_JIANSHU",
          extraConfig: { customInjectUrls: ["https://one.example/edit", "https://two.example/edit"] },
        },
      ],
      isAutoPublish: false,
      data: { title: "test", digest: "", htmlContent: "<p>test</p>", markdownContent: "test", cover: null },
    };
    const pending = createTabsForPlatforms(data);
    await vi.runAllTimersAsync();
    const result = await pending;
    expect(result.tabs.map((item) => item.platformInfo.injectUrl)).toEqual([
      "https://one.example/edit",
      "https://two.example/edit",
    ]);
    expect(result.injections).toHaveLength(2);
    expect((await Promise.all(result.injections)).flat().map((outcome) => outcome.status)).toEqual([
      "filled",
      "filled",
    ]);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(group).toHaveBeenCalledTimes(2);
    expect(updateGroup).toHaveBeenCalledOnce();
    expect(data.platforms[0]).not.toHaveProperty("injectUrl");
  });

  it("opens and injects tabs when browser tab groups are unavailable", async () => {
    vi.useFakeTimers();
    const { execute, group } = mockBrowser({ grouping: false, firefox: true });
    const { createTabsForPlatforms } = await import("./common");
    const pending = createTabsForPlatforms({
      platforms: [{ name: "ARTICLE_JIANSHU", injectUrl: "https://example.com/edit" }],
      isAutoPublish: false,
      data: { title: "test", digest: "", htmlContent: "", markdownContent: "", cover: null },
    });
    await vi.runAllTimersAsync();
    const result = await pending;
    expect(result.tabs).toHaveLength(1);
    expect((await result.injections[0])[0].status).toBe("filled");
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute.mock.calls[0][0]).toMatchObject({ files: ["firefox-adapters.js"], target: { tabId: 1 } });
    expect(execute.mock.calls[1][0]).toMatchObject({ args: ["ARTICLE_JIANSHU", expect.any(Object)] });
    expect(group).not.toHaveBeenCalled();
  });

  it.each([
    [[{ error: "script threw" }], "script threw"],
    [[], "没有页面执行填充脚本"],
  ])("reports Firefox execution errors instead of claiming a fill succeeded", async (results, message) => {
    mockBrowser({ grouping: false, firefox: true, results });
    const { injectScriptsToTabs } = await import("./common");
    const outcomes = await injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "ARTICLE_JIANSHU" } }], {
      platforms: [],
      isAutoPublish: false,
      data: { title: "test", digest: "", htmlContent: "", markdownContent: "", cover: null },
    });
    expect(outcomes[0]).toMatchObject({ status: "failed", error: expect.stringContaining(message) });
  });

  it("reports failure to load the Firefox adapter bundle", async () => {
    const { execute } = mockBrowser({ firefox: true, loadResults: [{ error: "adapter file missing" }] });
    const { injectScriptsToTabs } = await import("./common");
    const outcomes = await injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "ARTICLE_JIANSHU" } }], {
      platforms: [],
      isAutoPublish: false,
      data: { title: "test", digest: "", htmlContent: "", markdownContent: "", cover: null },
    });
    expect(outcomes[0]).toMatchObject({ status: "failed", error: "adapter file missing" });
    expect(execute).toHaveBeenCalledOnce();
  });

  it("does not inject into Firefox's initial completed about:blank document", async () => {
    const { execute, get, listeners } = mockBrowser({ firefox: true });
    get.mockResolvedValue({ status: "complete", url: "about:blank" });
    const { injectScriptsToTabs } = await import("./common");
    const pending = injectScriptsToTabs([{ tab: testTab, platformInfo: { name: "ARTICLE_JIANSHU" } }], {
      platforms: [],
      isAutoPublish: false,
      data: { title: "test", digest: "", htmlContent: "", markdownContent: "", cover: null },
    });

    await vi.waitFor(() => expect(listeners.size).toBe(1));
    for (const listener of listeners) {
      listener(3, { status: "complete" }, { ...testTab, status: "complete", url: "about:blank" });
    }
    expect(execute).not.toHaveBeenCalled();
    for (const listener of listeners) {
      listener(3, { status: "complete" }, { ...testTab, status: "complete", url: "https://example.com/edit" });
    }
    expect((await pending)[0].status).toBe("filled");
    expect(execute).toHaveBeenCalledTimes(2);
    expect(listeners.size).toBe(0);
  });
});
