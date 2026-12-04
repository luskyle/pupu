<div align="center">
  <img src="assets/icon.png" width="200" height="200" alt="pupu Logo" />

  # pupu 🐙

  > 多平台内容发布扩展 + 本地 Agent 桌面工作台，一次编辑，减少重复操作。

  [![CI](https://github.com/luskyle/pupu/actions/workflows/ci.yml/badge.svg)](https://github.com/luskyle/pupu/actions/workflows/ci.yml)
  [![Release](https://github.com/luskyle/pupu/actions/workflows/release.yml/badge.svg)](https://github.com/luskyle/pupu/actions/workflows/release.yml)
  [![Deploy Pages](https://github.com/luskyle/pupu/actions/workflows/pages.yml/badge.svg)](https://github.com/luskyle/pupu/actions/workflows/pages.yml)
  [![Latest Release](https://img.shields.io/github/v/release/luskyle/pupu?color=7c5cff)](https://github.com/luskyle/pupu/releases/latest)
  [![Chrome](https://img.shields.io/badge/Chrome%20Extension-MV3-brightgreen)](https://github.com/luskyle/pupu/releases/latest)
  [![Firefox](https://img.shields.io/badge/Firefox%20Extension-MV3-orange)](https://github.com/luskyle/pupu/releases/latest)
  [![License](https://img.shields.io/github/license/luskyle/pupu)](./LICENSE)

   **官网 / 文档**：<https://luskyle.github.io/pupu/> · 📦 **下载**：<https://github.com/luskyle/pupu/releases/latest>
</div>

## 运行演示

![动态、视频和文章发布流程演示](assets/publish-demo.gif)

演示使用模拟登录，仅展示到编辑页面，不会发布内容。

## ✨ 特性

- 🌗 **暗 / 亮主题切换**：默认暗色主题，顶栏一键切换浅色 / 暗色
- 🚀 **自动 / 手动发布**：底部开关一键切换，右侧文字随状态实时显示「自动发布 / 手动发布」；自动发布时填充后直接发布，手动发布则仅填充内容
- 🧭 **受约束发布流程**：扩展首页先选择发布类型和平台，下一页配置登录，通过实时校验后才能编辑发布；桌面工作台保留原布局
- 🖼️ **动态**：支持微博、小红书、知乎、X 和脸书；支持添加图片、导入 **PPT / PDF**（自动逐页转图片随动态发布）；内容工具栏提供 `#` 话题（支持选中文字一键包裹为 `#话题#`）与 **emoji 分类面板（9 类，含颜文字）**；输入框内 `#话题#` 实时蓝色高亮预览。
- 🎬 **视频**：支持抖音、TikTok、快手、bilibili、小红书、知乎、微博、YouTube 和微信视频号。
- 📝 **文章**：支持微信公众号、知乎、CSDN、51CTO、简书、少数派、知识星球、掘金和 InfoQ；使用「导入文章文件夹」选择包含 Markdown 和图片的文件夹，分页选择或切换文章，图片按各文章的相对路径匹配；浏览器不能读取授权目录外的图片。选择文件夹时浏览器提示“上传”表示授权扩展访问所选文件，并不意味着将整个文件夹发送到网络；预览远程图片会请求其所在服务器。模板列表可用手机预览示例后确认应用。同步前需填写标题和正文，微信公众号还需封面，可上传封面或从当前文章图片中选择；发布时公众号草稿会上传封面和正文图片。少数派使用 Markdown，不支持模板和本地图片同步；其他平台可能过滤样式或限制图片，请发布前核对
- 📌 **平台分组**：文章首选微信公众号、知乎、CSDN、51CTO，其余支持的文章平台归入「其它」
- 🗂️ **侧边栏联动**：侧边栏显示当前编辑类型的平台列表，切换 Tab 实时跟随；切到「关于」页时自动关闭侧边栏
- 🖼️ **平台图标离线化**：各平台图标内置本地，国内平台按流量池排序置前
- 🧠 **平台细节适配**：如发布到小红书时自动将 `#话题#` 转为小红书格式 `#话题[话题]#`，标题超过 20 字自动跳过标题
- 💨 **轻量弹窗**：提示 / 确认 / 配置弹窗均为**纯 CSS 轻量弹窗**（淡入缩放 + 退场动画），不依赖重型动画库、不渲染到文档根，弹出跟手流畅不卡顿
- 🎨 **可爱 Logo**：紫色章鱼形象（来自 Twemoji，CC BY 4.0）

### 公众号长文主题

内置 **53 款主题、9 个竖向分类**：深度报道、杂志专栏、纸间笔记、条漫分镜、人文书信、生活美学、品牌传播、知识分享、经典技术。左侧切换分类和主题，右侧使用手机预览；只有点击应用才改变当前文章，重新打开会定位已选主题及背景设置。

- **44 款原创主题**：包括 6 款笔记纸主题、6 款条漫主题，以及杂志、诗笺、明信片、知识卡片等设计。现有主题同时优化导语、章节间距、品牌标题块、知识章节卡片和引用留白，不只是增加配色。另保留基础长文和 8 款文颜模板。
- **独立背景设置**：在「模板与背景」弹窗的主题列表下方，选择无纹理／纯色、方格、点阵、横线、工程网格、细斜纹；可搭配 6 种浅纸色、16／24／32px 间距与两档纹理清晰度。手动背景可跨主题保留；「跟随主题推荐」恢复当前主题建议。取消不应用设置，重载或切换文章不清空本次编辑中的主题和背景。
- **条漫专用排版**：「长卷」消除纯图片段落及链接图片之间的空隙，适合预先切片的连续长图；「黑框」「对白」「序幕」「软糖」「波普」分别强调分镜边框、对白气泡、章节卡片、柔和画框和醒目标题。保留图片顺序、原始宽高比和文字，不自动裁切、拼图或生成漫画。预览使用内置原创分镜示例，并保留完整 Markdown 标记展示。
- **字号与节奏**：基础正文及多数原创主题采用 **17px / 1.85 倍行高**；文学类采用 **18px / 1.95**，宋体杂志采用 **18px / 1.85**；文颜技术主题正文 **16px / 1.85**，所有主题代码块 **14px / 1.7**。原创主题导语采用 18px。字体使用系统字体栈，不请求远程字体，宋体可用性取决于设备。
- **同步机制**：预览与发布共用内联 HTML 样式，不依赖扩展页面的 CSS；微信公众号仍可能过滤部分样式，应以平台草稿和手机预览为准。少数派使用 Markdown，不应用这些模板。
- **背景兼容性**：纹理采用 CSS 渐变，不下载 Goodnotes 纸张或商业素材，不增加正文图片，也不依赖远程背景链接。纸色为独立的纯色底层；平台过滤渐变后通常仅保留纸色，但平台也可能过滤整个背景。背景覆盖正文内容区域，不控制公众号页面外侧留白。隔离测试检查请求中的样式保留，不能代替真实公众号手机预览。

研究依据：[USWDS Typography](https://designsystem.digital.gov/components/typography/) 建议正文有效字号至少约 16px、长文行高至少 1.5；[USWDS 行高指南](https://designsystem.digital.gov/design-tokens/typesetting/line-height/) 提供约 1.62 的长阅读参考。这些并非专门针对中文公众号的“最佳字号”。结合手机中文阅读，我们选择上述 16–18px 的分档，而非宣称存在统一最优值。[WCAG 文本间距](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) 讨论的是用户调整间距后不丢失内容，不强制默认采用某个字号或行距。

设计参考 [135 编辑器公开界面](https://www.135editor.com/beautify_editor.html) 中的编号、框线、底色标题及留白等通用排版手法；新增主题为原创实现，不复制商业模板或品牌视觉素材。预览保留完整 Markdown 标记示例，并增加适合自媒体长文的叙事样例。

本轮设计调研与取舍：

| 资料 | 采用的原则 | 实现取舍 |
| --- | --- | --- |
| [Goodnotes：Cornell 笔记](https://www.goodnotes.com/blog/cornell-notes) | 通过页面分区区分正文、提示和总结 | 采用纸张底色与章节卡片；手机上保留单栏，不冒充完整 Cornell 双栏模板，不复刻 Goodnotes 素材 |
| [NN/g：视觉层级](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) | 用尺度、对比、邻近和共同区域建立层级，避免处处抢眼 | 品牌标题块、安静的正文、卡片化知识章节、减少文学引用的底色装饰 |
| [CLIP STUDIO：竖向条漫](https://www.clipstudio.net/how-to-draw/archives/157055) | 纵向画面顺序、画间留白和对白位置控制阅读节奏 | 分镜主题保留停顿；无缝主题另供已经画好留白的切片长图使用，避免二次加缝 |
| [135 模板中心](https://www.135editor.com/moban.html) | 简约、文艺、漫画、拼贴等按内容场景区分，而非只换颜色 | 新增诗笺、视觉志、明信片、笔记和条漫，不复制付费模板及其插画 |
| [MDN：CSS 渐变](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Images/Using_gradients) | 用可缩放的渐变图案替代纹理图片 | 网格和点阵使用内联背景；不依赖伪元素、脚本或外链字体，接受平台过滤的限制 |

## ⏸️ 暂时屏蔽的功能

以下功能由于效果 / 稳定性暂不理想，已从界面中暂时屏蔽（相关代码与依赖保留，便于后续恢复）：

- 🎬 **动态发视频**：动态 Tab 的「添加视频」入口已屏蔽（动态视频发布流程尚不稳定），仅保留图片
- 📄 **Word/WPS 导入**：动态导入 Word/WPS 转图片功能已屏蔽（渲染效果不佳），PPT / PDF 导入保留
- 😆 **在线表情包（GIF）**：动态的在线 GIF 表情包搜索 / 插入功能已屏蔽（在线源稳定性不足），emoji 面板与颜文字保留
- 🔗 **插入链接**：动态内容工具栏的「插入链接」功能已屏蔽，`#` 话题与 emoji 保留

## 📦 安装使用

### Chrome / Edge

1. 到 [Releases](https://github.com/luskyle/pupu/releases/latest) 下载 `pupu-v<version>.zip` 并解压（解压后目录中应能看到 `manifest.json`）
2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择解压出的目录

### Firefox 桌面版 140+

包含 Firefox 产物的新版本会在 Releases 提供 `pupu-firefox-v<version>.zip`，不要使用 Chrome 的 ZIP。

1. 打开 `about:debugging#/runtime/this-firefox`
2. 点击「临时载入附加组件」，选择 Firefox ZIP，或解压后选择其中的 `manifest.json`

此 ZIP 未经 Mozilla 签名，仅供临时安装测试或提交 [Firefox 附加组件](https://addons.mozilla.org/developers/)审核；重启 Firefox 后临时扩展会被移除。普通 Firefox 中持久安装需要 Mozilla 签名后的附加组件，Release 不会自动签名。

#### 微博后台请求实验

Firefox 扩展的「关于」页提供「微博后台请求实验」入口，独立于原来的平台页面填充流程：

1. 在扩展首页选择「动态 → 微博」，在登录配置页扫码或通过官方入口登录，通过实时校验后进入编辑页，再从「关于」打开实验。
2. 选择一张不超过 20 MB 的图片，直接从扩展后台上传；仅检查或上传不会发送微博。
3. 输入不超过 140 字的正文，勾选公开发送确认，再点击「公开发送并核验结果」。
4. 后台提交一次，取得微博 ID 后重新请求正文，核对文字、图片及公开可见性，并提供微博链接。
   微博自动添加的固定不可见正文后缀不计入文字差异。

整个请求流程不创建或操控微博标签页；复用浏览器管理的登录 Cookie，不导出登录凭据。
Firefox 产物新增 `webRequest` / `webRequestBlocking` 权限，仅为本扩展后台访问固定微博实验和官方二维码接口补齐来源请求头，
不修改普通网页请求。微博二维码使用官方生成、轮询和确认接口；遇到平台验证或登录确认未生效时，不自动绕过，需通过明确提供的官方登录入口处理。
提交前持久化尝试记录，重复操作同一次任务只回读；提交超时、回执缺失或核验不通过时不会自动重发。
「仅重新核验上次提交」可以在扩展重载后继续核验已取得 ID 的微博；无 ID 时需先在微博人工核对，不能直接重发。
实验只支持微博单图公开动态，不代替其他平台现有适配器，也不保证网站内部接口长期稳定。

#### 扩展首页的三步约束

1. **选择平台**：先选择动态、视频或文章，以及本次要发布的平台。不能直接通过地址栏跳到编辑。
2. **登录配置**：逐个平台实时检查登录态，已有有效会话不要求再次登录。微博和哔哩哔哩显示官方二维码，支持过期刷新；
   其余平台显示官方登录入口，不生成假二维码。二维码出现或扫码本身不代表已登录，必须取得真实有效会话；
   若扫码后平台要求额外验证或浏览器未保存会话，请通过官方入口完成登录。
3. **编辑发布**：全部所选平台通过校验后才挂载编辑器。侧边栏只确认首页选定的平台，不能临时追加其他平台；
   如需更改平台，返回第一步并重新校验。编辑期间和正式发布前会再次检查登录，失效时回到第二步并保留当前编辑内容。

账号缓存只用于展示，不作为登录凭据。尚未接入实时登录核验的平台会明确标注并阻止进入编辑，不会因为缓存或手动勾选而放行。
微信公众号通过官方登录入口完成登录后，返回登录配置页等待刷新或手动重新检查；登录状态会在发布前再次核验。
这一约束仅应用于浏览器扩展，桌面工作台流程不变。Firefox 官方二维码的生成与等待状态可自动验证；
扫码确认仍需要用户在手机上操作，不能把模拟登录夹具当作真实账号登录验收。

#### Firefox 自动化验证

使用 Node.js 24 和已安装的 Firefox，先运行 `pnpm build:firefox`，再运行：

```bash
FIREFOX_BINARY=/path/to/firefox pnpm verify:firefox
# 仅验证公众号：登录、文章编辑、图片上传、草稿创建及失败处理，使用隔离的本地接口夹具
FIREFOX_BINARY=/path/to/firefox pnpm verify:firefox --weixin
# 真实公众号验证：在独立 Firefox 窗口扫码登录，自动创建测试草稿，不公开发表
FIREFOX_BINARY=/path/to/firefox pnpm verify:firefox --weixin-live
# 可选：额外检查真实微博页面能否访问、是否出现登录提示，不填写或提交真实内容
FIREFOX_BINARY=/path/to/firefox pnpm verify:firefox --check-live
# 可选：显示真实微博官方登录二维码，确认匿名会话不能进入编辑；不扫码、不发送真实微博
FIREFOX_BINARY=/path/to/firefox pnpm verify:firefox --check-login-qr
```

验证器通过 Firefox WebDriver BiDi 启动独立、无头的临时浏览器，不读取或修改日常浏览器配置。
它加载实际构建的扩展，通过真实编辑器和平台确认界面触发后台发布，验证两张图片的跨域传输、
HTTP 上传、自动提交及任务回执；覆盖首页先选平台、未登录不能进入编辑、登录通过后显式进入编辑、确认页不能换平台、
登录失效阻止后台发布，以及手动模式、自动模式和上传失败不提交。
登录成功场景仅在独立测试浏览器内通过请求拦截使用本地登录夹具，不在扩展代码中添加测试放行开关。
为便于自动化访问，平台确认页使用同一个侧边栏页面的普通扩展标签页。
发布目标使用本地微博结构夹具，不会向真实微博提交内容，也不等同于真实账号发布验收。
公众号专项验证同样使用本地夹具，不会连接真实账号；它验证登录失效、正文和封面上传、裁剪、草稿创建及正文图片上传失败时不创建草稿。真实公众号兼容性仍须使用已登录账号验证。
`--weixin-live` 则使用独立 Firefox 会话和真实公众号接口，需要扫码登录，会上传测试图片并创建可删除的测试草稿；它不会点击发表。
微博图片必须全部加载远程缩略图后才回报已填充；微博明确提示上传失败或远程图片加载失败时会报错并停止，不会继续自动发送。扩展不再对平台填充设置总时限；平台自身的网络限制和适配器对页面元素的等待限制仍然生效。

文章预览会在原位置标记无法显示的正文图片；同步时会跳过无法读取的正文图片并提示，保留编辑内容和原 Markdown 文件。网络或权限问题也可能导致图片暂时不可用；封面仍需正常读取，跳过图片后正文为空时不会发布。Firefox 的本地文章图片会在发布任务存续期间由后台保留，删除任务后释放。
在磁盘上修改文章后，点击「重载文章」并重新选择包含文章及图片的文件夹，可自动重读当前文章及图片，保留模板与封面（替换当前未保存的编辑）。选择父目录或子目录时会按文件名和目录后缀重新定位；无法唯一定位时显示文章列表供选择，不会直接替换成另一篇同名文章。Firefox 不提供扩展持续访问本地目录的权限，仍需浏览器的文件夹选择授权；所选范围外的图片不能读取。远程图片会并发检查；8 秒内未完成的检查仅提示加载较慢，不因此判定失效或跳过，浏览器仍会继续加载预览图片。
文章预览与同步共用带内联样式的 HTML（包括默认「原文样式」），不依赖插件页面的 CSS；微信公众号直接提交 HTML 正文创建草稿，不会将其转换成纯文本。公众号仍可能过滤不支持的标签和样式，请以实际草稿为准。
报告、网络状态、控制台错误和填充截图位于 `build/firefox-verification/`。Linux 默认寻找 `/usr/bin/firefox-nightly`；
其他安装位置请设置 `FIREFOX_BINARY`。验证结束后关闭测试浏览器。

Firefox 使用浏览器原生侧边栏；由于浏览器的限制，空闲侧边栏需要手动关闭，发布标签不使用 Chromium 的标签分组。发布内容会发送到所选平台，Firefox 安装时也会显示相应的数据使用声明。

> **为什么没有 `.crx`？** 自签名 CRX **无法**通过拖拽或普通安装流程安装：Chromium 会校验 CRX 里的
> proof 是否由 Chrome 应用商店的私钥签名，否则报 `CRX_REQUIRED_PROOF_MISSING`（依据见 Chromium
> `crx_verifier.cc`：off-store 的 CRX 按 `CRX3_WITH_PUBLISHER_PROOF` 校验）。这与我们怎么打包无关，
> 加 manifest 的 `key` 字段或 `update_url` 都不解决。唯一可用的 CRX 路径是**机器级强制企业策略**
> （`ExtensionInstallAllowlist` + `ExtensionInstallSources`），普通用户请用上面的 zip 方式；
> 想彻底摆脱「开发者模式」，唯一途径是上架 Chrome Web Store / Edge 加载项商店。

> - Chromium 扩展 ID：**`nffpajdealkjpdmjjboneelajanbboig`**（由签名密钥决定；将来上架商店需沿用同一密钥）；Firefox ID：**`pupu@luskyle.github.io`**
> - Edge 与 Chrome 同为 Chromium，使用同一份 `.zip`，无需分别下载
> - Chromium 加载未签名扩展需要开启「开发者模式」
> - Safari 暂不支持：Safari 扩展必须由 Xcode 打包成 App 分发，且本扩展依赖的 `sidePanel` / `tabGroups` 在 Safari 上并不存在

> 更详细的安装、使用与常见问题见 **在线文档**：<https://luskyle.github.io/pupu/guide.html>

## 🚀 快速开始

### 桌面 Agent 实验版

**v0.3.1 起默认打开多平台桌面工作台；原小红书 Agent 试点仍可通过 `--agent` 单独启动。**

源码运行 `pnpm desktop:dev` 默认打开统一工作台，复用插件的动态、视频、Markdown 文章编辑器、
图片/PPTX/PDF 导入、话题与表情、平台选择、自动/手动模式和任务结果列表。
平台适配器按完整模块打包，复用现有图文、视频和文章平台列表，不再复制一套平台逻辑。

- **单窗口**：平台页面位于顶部标签中，批量发布后台执行，不创建独立弹窗、不抢焦点。点击平台标签或「登录 / 查看」时才展示对应页面。
- **登录隔离**：保留桌面平台登录状态，不继承系统浏览器 Cookie。小红书继续使用原桌面登录分区；其他平台使用桌面专用分区。
- **结果与重试**：「已填充」不是平台发布成功。普通适配器自动模式显示「待确认」；有提交可能或任务仍执行时拒绝重载重发。先查看平台实际结果。
- **素材**：页面间的 `blob:` URL 转为受限本地素材协议，分块传输，支持图片、视频和封面。单素材上限 512 MB、当前会话总量上限 2 GB；正常退出清理临时素材。图片/视频和编辑内容不跨重启恢复，平台选择及账号缓存会保存。
- **边界**：原插件适配器仍可能因平台页面变化失效。当前验证覆盖实际 Electron 中的界面发布链路、微博/雪球/小红书模拟页面、视频素材、Markdown 导入和 PPTX/PDF 真实转图，**没有对所有真实平台逐一验收或执行真实内容发布**。
- **模型**：多平台迁移不要求安装模型，也不会调用模型。原小红书 Agent 仍可通过 `pnpm desktop:agent` 或可执行入口 `--agent` 使用。

Linux x64 用户可直接从 [Releases](https://github.com/luskyle/pupu/releases/latest) 下载
`pupu-desktop-v<version>-linux-x64.tar.gz`，解压完整目录后运行 `pupu-linux-x64/pupu`。
Ollama 和模型需要单独安装，不包含在归档内。Windows/macOS 尚未提供发行包。
本次版本详情见 [v0.3.2 更新说明](docs/releases/v0.3.2.md)。

#### 原小红书 Agent 试点（`--agent`）

除多平台工作台外，原独立 Agent 提供本地草稿、图片选择、隔离的小红书登录窗口、
Ollama 标题候选决策、自动上传、受控填写、回读核验、自动提交与成功回执检查。
不需要加载浏览器扩展。**Agent 仅试点小红书图文，不代表其他平台已完成真实发布验收。**

日常使用只需：**写标题和正文 → 添加图片 → 在平台窗口登录并确认账号 →
点击「让 Agent 自动发布」→ 确认本次任务**。观察字段和本地模型设置已收进内部流程/高级设置。
确认后 Agent 自动执行，不需要再到网页点击发布。遇到登录、验证码、编辑器或发布入口不明确时暂停，
停止无法撤销已经提交的内容；提交后结果不明时不会自动重发，需在平台内容管理核对。
自动发布按钮只在执行任务时禁用；缺少标题、正文、图片或本地模型时，点击会显示具体原因，
按钮下方也显示准备提示。图片选择目前不持久化，重启应用后需重新添加，草稿文字仍会恢复。

```bash
pnpm install
pnpm desktop:dev       # 默认打开单窗口多平台工作台
pnpm desktop:agent     # 原小红书 Agent 试点
pnpm desktop:typecheck
pnpm desktop:smoke     # 无模型 Chromium / preload / IPC 冒烟，CI 使用
pnpm desktop:workspace-smoke # 真实 Electron 多平台界面、素材与导入验证，不连接真实平台
pnpm desktop:verify    # 真 Electron + 真模型 + 本地夹具，成功后自动退出
pnpm desktop:package   # 为当前 OS/CPU 生成独立可执行目录
```

本机已配置的运行时位于 `.local/ollama/bin/ollama`，模型存储在 `.local/models/`，
不进入 Git 或桌面安装包。桌面会自动启动已配置的 Ollama；退出时只关闭自己启动的服务，
不会关闭用户原先运行的 Ollama。运行时配置保存到系统应用数据目录的 `pupu-desktop/runtime.json`。
移动仓库或更换电脑后，请重新指定绝对路径：

```bash
node scripts/configure-desktop-runtime.mjs /absolute/path/to/ollama /absolute/path/to/models
```

其他电脑需先安装 [Ollama](https://ollama.com/download)，在工作台「选择 Ollama」后点击
「下载 Qwen3 4B」，或连接已运行于 `127.0.0.1:11434` 的服务并安装 `qwen3:4b`。
权重约 2.5 GB，模型首次启动可能较慢；应用不会向云端发送字段、正文或图片。
模型下载本身需要联网，小红书网页也需要联网。

验证方式：

1. 打开工作台，顶部显示「本地 Agent 已就绪」。
2. 输入 1–20 字标题和正文，打开「高级设置与本地演示」。
3. 点击「用当前内容演示自动发布」，确认本地模拟任务（不会联网发布）。
4. Agent 自动选择作品名称、填写文字、点击一次模拟发布，并等到成功回执。
   `desktop:verify` 还验证 closed shadow DOM、图片上传、覆盖保护、重复提交保护与界面发布链路，
   并输出 `build/desktop/verification.json` 与两张截图。
5. 打包后的 Linux 入口为 `build/desktop-release/pupu-linux-x64/pupu`；
   该入口也支持 `--verify`，报告写入系统应用数据目录的 `pupu-desktop/verification/`。
   分发时须保留整个可执行目录，而非只复制入口文件。

真实小红书需要在独立平台窗口**重新登录**，不读取 Chrome 的登录 Cookie；
账号登录后重启应用仍可保留。Agent 尝试自动选择「上传图文」并向唯一图片文件入口上传，
同一入口的外层按钮/tab 与内部文字会去重；已选中图文或已进入可识别的图文编辑器时不重复切换。
入口可见性包含父容器与 shadow host 的隐藏状态；真正存在歧义时错误会列出候选标签、class 和位置，
不包含正文或账号信息，方便根据实际页面排查。
已在真实小红书页面确认存在屏幕外与近透明的重复入口；筛选会排除视口外和父容器透明度低于 0.01 的副本。
真实平台已实测选择图文、上传测试图片、标题/正文填写及异步回读、发布按钮可用状态；
未点击真实发布按钮，最终提交及成功回执仍未实测。
准备阶段同一创作编辑路径的图文/视频查询参数切换会等待页面加载并重新观察，不再误报需要登录。
进入填写阶段后，导航仍会停止任务并丢弃旧目标。可用桌面入口的 `--check-navigation` 实测已登录平台
从视频切到图文时任务不中止（不上传、不填写、不提交）。
等待编辑器就绪、填写并回读，待唯一发布按钮可用后核对文字并提交一次。
平台显示明确的成功提示才算发布成功；不通过页面跳转或按钮被点击来猜测成功。
支持普通 DOM 及通过 Chromium 调试协议读取的 open/closed shadow DOM；
工具填写后，富文本编辑器隐藏空段落占位提示不会误判为目标失效；仍要求同一节点、字段身份未改、
文字与本次写入完全一致。重渲染替换节点时仅重新绑定同一文档/shadow root 内唯一、同身份且全文一致的字段，
不重新填写。无法唯一核对、标签变化或文字不一致仍会停止，不跳过提交前核验。
调试协议使用后端节点 ID；解析 shadow root 时遇到节点失效，只在执行页面动作前最多重新观察两次。
填写、上传和提交命令不会因通信错误自动重放，防止重复副作用。
不支持 iframe、验证码自动化；页面结构不支持时会停止，不能据夹具结果
宣称真实平台已验收。Windows/macOS 使用相同代码，但尚需对应系统构建、签名与实际验证；
这不是手机 App，移动端协作仍属于后续方案。

当前发行流程仅生成 Firefox 扩展 ZIP 和 `SHA256SUMS`，不再随新版本发布桌面及 Chromium 产物；
检查、测试和 Firefox 包校验通过后才创建 Release，发布完成后触发 Pages 部署。
扩展 CI 保留全部单元测试、扩展类型检查、双浏览器构建和包校验，不再运行桌面应用 UI 冒烟；原桌面测试命令仍保留供单独开发使用。
Pages 的静态版本取自已发布 Release。

### 开发

```bash
pnpm install
pnpm dev        # 启动 Plasmo 开发模式（热更新）
```

### 构建

```bash
pnpm build         # 本地构建 Chromium：只产出可加载的目录
pnpm build:firefox # 本地构建 Firefox：只产出可临时加载的目录
pnpm check:version # 检查本地产物/源码是否落后于最新发布（build 结束时也会自动跑）
pnpm build:ci      # 构建并打包两种 ZIP，使用 Mozilla 校验器检查 Firefox ZIP
pnpm package       # 只把已构建的 Chromium 产物打包成 ZIP
pnpm package:firefox # 只把已构建的 Firefox 产物打包成 ZIP
pnpm lint:firefox  # 用 Mozilla web-ext 校验已打包的 Firefox ZIP
pnpm crx           # 只打包 CRX（自托管/企业策略场景用，需签名密钥；不能拖拽安装）
pnpm verify:crx    # 校验 CRX3 签名与包内内容
```

`pnpm build` 和 `pnpm build:firefox` 只分别输出 `build/chrome-mv3-prod/` 和
`build/firefox-mv3-prod/`；需要本地生成两种 ZIP 时使用 `pnpm build:ci`。

> ⚠️ **本地产物不会自动跟随新发布**：`pnpm build` 用的是 `package.json` 的版本号，所以本地产物会停在
> 「上次构建时」的版本 —— 如果之后又发了新版本（或你在旧 commit 上构建），浏览器里加载它时「关于」页会
> 显示旧版本号。`pnpm build` 结束时会自动做一次检查，落后就会醒目提示；也可随时手动执行
> `pnpm check:version`。重新构建一次即可对齐。

> 🔑 CRX 签名密钥决定扩展 ID，若将来要做企业策略自托管或上架商店，必须沿用同一密钥：本地放
> `keys/pupu.pem`（已被 `.gitignore` 忽略），CI 从仓库 Secret `CRX_PRIVATE_KEY` 读取。
> **没有密钥时 `pnpm crx` 会跳过而不是自动生成新密钥** —— 新密钥意味着新扩展 ID。生成方式：
>
> ```bash
> openssl genrsa -out keys/pupu.pem 2048
> gh secret set CRX_PRIVATE_KEY < keys/pupu.pem
> ```
>
> 注意：Release **不再附带 CRX**（自签名 CRX 无法安装，见上文「为什么没有 .crx」）。
> CRX 的打包能力仍由 CI 用**临时密钥**做冒烟测试，保证这条路径不会失效。

> ⚠️ 构建后会自动执行 `scripts/copy-pdf-worker.mjs`（复制 PDF worker、PDF 图像解码器 WASM 与离线平台图标到产物），
> 若直接用 `npx plasmo build` 则需手动补跑，否则 PDF 转图片与平台图标会缺失。

### 代码检查与测试

```bash
pnpm lint       # 代码检查（Biome）
pnpm lint:fix   # 自动修复
pnpm format     # 格式化
pnpm typecheck  # 类型检查（tsc --noEmit）
pnpm test       # 单元测试（vitest）
pnpm test:watch # 单元测试（watch 模式）
```

> **不要往 `package.json` 里加 `engines` 字段。** Parcel 会把 `engines` 当作构建 targets 读取，
> 加了之后扩展构建会直接失败（`Failed to resolve '../../src/options/index.tsx'`），
> 因为整份产物会按 Node 目标去解析。Node 版本请用 `.nvmrc` 声明（当前为 24）。
>
> ⚠️ 需要浏览器专有的工具模块（带 `chrome.*`、依赖 DOM 的）保持**按需引入**：
> 平台适配器只做「文本 + 自建标签」拼接时，请从 `~utils/escape-html` 这类无依赖模块导入，
> 不要从 `~utils/sanitize`（它会带上 DOMPurify 与 marked，约 70 KB）导入。
> 详见 `OPTIMIZATION.md` 的 P2-1。

## 🔁 CI / CD

仓库内置三条 GitHub Actions 工作流（见 `.github/workflows/`）：

| 工作流 | 触发条件 | 作用 |
| --- | --- | --- |
| [`CI`](.github/workflows/ci.yml) | push 到 `main`、PR、手动 | 检查、测试并构建两种扩展 ZIP；用 Mozilla 校验器及 manifest / 资源检查验证产物，用临时密钥冒烟测试 CRX，再上传各浏览器产物 |
| [`Release`](.github/workflows/release.yml) | 推送 `v*` 标签、手动 | 校验版本、检查并测试 → 构建和校验 Firefox ZIP → 创建 GitHub Release，附 ZIP 与 SHA256SUMS → 触发站点重部署 |
| [`Deploy Pages`](.github/workflows/pages.yml) | push 到 `main` 且改动 `docs/**`、发布后自动触发、手动 | 注入最新版本号到 `docs/` 并部署到 GitHub Pages（官网与文档站） |

### 发布一个新版本

**先改版本号并提交，再打标签**（顺序不能反 —— 扩展内「关于」页显示的版本取自构建时的 manifest，而 manifest 版本来自 `package.json`；标签与 `package.json` 不一致时发布流程会直接失败）：

```bash
VERSION=0.3.2 # 示例，使用尚未发布的版本号
pnpm pkg set version="$VERSION"
# 新建并填写 docs/releases/v${VERSION}.md；其他变更也应提前提交或暂存
git add package.json "docs/releases/v${VERSION}.md"
git commit -m "chore(release): ${VERSION}"
git push origin main
git tag "v${VERSION}" && git push origin "v${VERSION}"
```

推送标签后会自动构建并发布 Release（附件为 `pupu-firefox-v<version>.zip` 和 `SHA256SUMS`）；也可以手动运行 `Release` 工作流。输入版本必须与 `package.json` 一致，并提供对应的发布说明。请勿在工作流完成前手工创建同名 Release，以免自动发布因重名失败。

**版本号会显示在这几处，均已自动化，无需手工同步**：

| 位置 | 来源 |
| --- | --- |
| 扩展内「关于」页 | 构建时 manifest（即 `package.json`） |
| 官网 / 文档站 | 部署时由 `scripts/inject-site-version.mjs` 注入最新 Release 版本，页面再用 GitHub API 更新显示 |
| README 徽章 | shields 动态读取最新 release |

> 🔐 Release 已不再需要 `CRX_PRIVATE_KEY`（不再产出 CRX）；该 Secret 与 `keys/pupu.pem` 建议保留 ——
> 将来做企业策略自托管或上架商店时必须沿用同一密钥，否则扩展 ID 会变、已安装用户收不到更新。

> ℹ️ 官网与文档站部署需要一次性在仓库 **Settings → Pages** 将 **Source** 设为 **GitHub Actions**。

## 🧱 技术栈

- [Plasmo](https://www.plasmo.com/) — 浏览器扩展框架（Chrome / Firefox MV3）
- [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/) + [HeroUI](https://heroui.com/)
- [marked](https://github.com/markedjs/marked) / [turndown](https://github.com/mixmark-io/turndown) — Markdown 与 HTML 互转
- [pptx-preview](https://github.com/Zoomdata-Inc/pptx-preview) — PPT 渲染逐页转图
- [pdfjs-dist](https://github.com/mozilla/pdfjs-dist) — PDF 逐页渲染转图
- [html-to-image](https://github.com/bubkoo/html-to-image) / [html2canvas](https://html2canvas.hertzen.com/) — 页面截图
- [lucide-react](https://lucide.dev/) — 界面图标
- [react-viewer](https://github.com/infeng/react-viewer) — 图片大图预览

## 🧭 演进方案

- [本地决策 Agent 设计方案](docs/agent-design.md)：借鉴 Jev 的有限选项决策思路，以小红书标题定位为试点，说明本地模型接入、受控执行、跨平台演进与验收标准。已实现首个实验原型，完整验收尚未完成。

### 本地 Agent 实验原型

默认关闭。在「关于」页的「本地 Agent」中启用，填写 Ollama 模型名称，点击「保存并测试连接」。
需要自行安装支持该模型和结构化输出的 Ollama，并下载模型，例如：

```bash
ollama pull qwen3:4b
ollama serve # 已有服务运行时无需再启动
```

扩展只访问 `http://127.0.0.1:11434`，不自动下载模型、不调用云端。如果服务拒绝扩展来源，
将当前扩展的 `chrome-extension://<扩展 ID>` 加入 Ollama 的 `OLLAMA_ORIGINS` 并重启服务；
不要配置通配来源或把服务监听地址改成公网地址。

- 仅小红书图文参与试点，启用后该平台**只填充、不自动提交**，其他平台保持原模式。
- 唯一明确的标题字段直接填写；否则本地模型只能选择当前候选 ID 或 `none`。
- 模型只接收字段类型、标签和占位文字，不接收正文、图片、字段当前值或账号凭据。
- 写入前拒绝覆盖不同的已有内容，并检查字段是否失效；写入后回读核验。
- 页面右下角显示阶段与停止按钮；停止不会自动撤销已有填写。失败时显示原因，由用户手动处理。
- 当前智能定位只支持普通 DOM 与 open shadow DOM 中的原生 input/textarea；
  closed shadow DOM、iframe 和富文本标题不支持智能填写，遇到时明确停止。
- 上传和正文仍沿用平台适配；其完成状态不是整个作品发布成功的证据，最后必须检查账号、素材和正文。

连接测试只验证服务与有限选择格式，不证明真实平台适配成功。当前未完成真实账号、
真实本地模型及设计方案中 100 场景的验收，不应作为稳定版全自动 Agent 宣传。

## 🙏 致谢

- [luskyle](https://github.com/luskyle) — pupu 的开发者
- [文颜 / Wenyan](https://github.com/caol64/wenyan) 和 [wenyan-core](https://github.com/caol64/wenyan-core) — Markdown 排版与主题（Apache-2.0），以及其内置主题的原作者
- [Twemoji](https://github.com/twitter/twemoji) — Logo 章鱼图标（CC BY 4.0）

## 👤 作者

[luskyle](https://github.com/luskyle)

---

> ⚠️ 本项目为个人学习 / 交流项目，请遵守各平台的使用规范与当地法律法规。