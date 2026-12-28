# Chrome 应用商店：隐私权与审核说明

## 单一用途 / Single purpose

帮助用户在浏览器中收藏、查找和整理书签。标签、分类、查重与可选的模型建议均服务于书签管理。

OpenTag helps users save, find and organize browser bookmarks. Tags, categories, duplicate detection and optional model suggestions all serve this purpose.

## 权限理由 / Permission justifications

| 权限 | 用途 | English justification |
| --- | --- | --- |
| `bookmarks` | 读取书签树，响应用户的新增、编辑、移动、删除、恢复以及新书签打标。 | Read the bookmark tree, perform requested edits and restores, and detect newly saved bookmarks for tagging. |
| `storage` | 本机保存标签、备注、回收站、打开记录、自动打标队列、设置及会话凭据。 | Keep labels, notes, trash, bookmark usage, pending jobs, settings and session credentials in this browser profile. |
| `favicon` | 高清图标关闭或不可用时，使用浏览器提供的网站图标。 | Use browser-provided site icons when high-resolution icons are disabled or unavailable. |
| `alarms` | 唤醒扩展后台，处理等待中的新增书签打标任务。 | Wake the service worker for pending bookmark tagging jobs. The alarm is cleared when the queue is empty. |
| `activeTab` | 用户按快捷键时临时访问当前网页，用于显示快捷搜索浮层及用户选择收藏时读取摘录。 | Obtain temporary access to the active page for Quick Search and, if the user chooses to bookmark it, a short excerpt. |
| `scripting` | 按需挂载本地搜索浮层。主动收藏且摘录功能开启时，在有访问权限的网页上读取描述、首个可见一级标题和可见选区，生成最多 400 字的摘录。无权限时跳过。 | Insert the bundled search overlay on demand. When bookmarking with excerpts enabled, read descriptions, the first visible H1 and visible selected text to produce an excerpt of up to 400 characters. Skip extraction if page access is unavailable. |
| `tabs`（可选） | 在标签页管理或快捷搜索设置中主动授权。标签页管理用当前窗口的标题、网址查找要收藏的网页及确认关闭重复页面。快捷搜索按所选窗口范围在本机匹配网址并切换到已打开的标签页。标签页列表不发送给模型。 | Requested in Tab Manager or Quick Search settings. Tab Manager uses titles and URLs in the current window to find, bookmark and close selected tabs. Quick Search matches URLs locally in the chosen windows to switch to open tabs. The tab list is not sent to AI. |
| `https://*/*`（可选） | 用户可配置任意兼容 HTTPS 模型服务，无法预先枚举。联网搜索建议也需授权。仅在确认后申请所填模型主机或当前搜索引擎建议服务的域名权限，不申请全站访问。 | Users supply their own HTTPS model endpoint, which cannot be known in advance. Online suggestions also require consent. Each request covers only the configured model host or the selected engine’s suggestion host, never the entire wildcard. |
| `http://localhost/*`、`http://127.0.0.1/*`（可选） | 用户主动配置的本机模型服务，仅允许这两个本机 HTTP 地址。 | Allow an explicitly selected model server on the same computer. HTTP is restricted to these two loopback hosts. |

`quick.html` 是公开给 HTTP(S) 页面的扩展资源，不是常驻内容脚本。嵌入模式在显示结果前由后台校验扩展来源、标签页、子框架及一次性令牌。在无法显示浮层的页面按快捷键时，扩展默认转到搜索首页并聚焦输入框。在「设置 → 快捷搜索 → 快捷键」关闭「无法显示浮层时，自动打开搜索首页」后，快捷键不会切换或新开标签页。扩展不替换浏览器默认的新标签页。也可在地址栏输入 `ot` 后按空格进行本地书签搜索。

## 远程代码 / Remote code

否。脚本、内置图标和拼音库均随包提供。在线高清图标仅作为 PNG 图片解码。模型服务和搜索建议接口返回的内容仅作为数据解析，不注入脚本或可执行 HTML。

No. All executable code ships in the package. Online icons are decoded as PNG images. OpenTag treats responses from model and search suggestion endpoints as data and never executes them as code.

## 数据披露核对表（按后台实际问题逐项确认）

- 身份验证信息：用户自填的 API Key 用于向其指定的模型服务鉴权。默认会话存储，可选本机加密保存。
- 网络记录 / 网站访问相关数据：读取书签网址和标题、各窗口标签页网址及当前窗口标签页标题（可选）、最近使用时间。AI 模式会外发书签标题与域名。未申请 `history` 权限不等于不处理网址。
- 高清图标默认开启，首页、书签管理和快捷搜索（含网页内浮层）等共用本机缓存。自定义和内置图标直接使用。其他图标仅在可见时按需联网。支持同站判断时先查主域名，未达到 256 像素还可能查原始子域名。每个域名先查 [Icon Horse](https://icon.horse/privacy.html)，未达到 256 像素再查 [icon0](https://icon0.eu/legal/privacy-policy)。前者记录域名和 IP 地址，后者按 IP 地址限流。请求不含书签标题、网址路径、查询参数、搜索词、标签或 Cookie。
- 本机按域名缓存最佳图标、分辨率和获取时间，7 天内复用。查不到图标时记录查询时间，5 分钟内避免重复请求，恢复联网后可提前重试。比较清晰度时取原图短边和下载图短边的较小值，相同时优先使用主域名图标。在「自定义首页 → 布局 → 图标」关闭「优先使用高清图标」，检查各处均停止联网查询图标且保留缓存。还原首页设置后应重新开启。
- 用户活动：仅在本机统计通过 OpenTag 打开书签的时间和次数。首页的「最近打开的书签」来自书签数据。扩展不读取浏览器历史记录，也不记录宿主网页键盘或鼠标活动。
- 「保留搜索框内容」默认关闭。开启后，首页将当前输入保存在本机，下次打开时恢复。清空搜索框、关闭此选项或还原首页均会删除保存的文字。
- 网站内容及用户提供的文本包括书签标题、目录、分类、提示词和收藏时的可选摘录。摘录默认在本机处理，预填可编辑的备注。仅在用户预览并逐次同意后才将摘录发给指定的 AI 服务。后台打标、历史书签批处理和导入均不读取网页或发送摘录。
- 首页书签模式始终在本机搜索。网页、图片和视频搜索默认在提交时才将关键词发送给所选引擎。仅内置引擎支持联网建议，逐个授权后可在输入时收到文字。自定义引擎的名称和网址模板保存在本机，无需新增权限。仅提交时将编码后的关键词填入指定网址。引擎图标沿用全局高清图标设置。
- 本地自学习使用其他书签的域名、目录、标题关键词、分类和标签。AI 语义体检每次单独征得同意，只提供标签名和使用次数。用户核对并勾选合并建议后才写入。
- 不主动收集姓名、支付、健康或精确定位数据。用户自行输入的提示词或标题可能包含个人信息。核对控制台对「处理」「收集」「传输」的最新定义，再由发布者确认数据用途、不得出售及有限使用声明。

## 审核测试说明（中文）

无需登录或付费即可测试核心功能。建议使用独立测试配置，在书签栏中新建两个相同的 `https://example.org/` 书签，分别命名为「设计文档」和「设计参考」。等待约 5 秒，点击扩展图标，在搜索首页用书签搜索输入 `sheji`，检查两个结果。点击「书签管理」，检查本地标签。点击「重复书签」选择多余项，确认删除一个测试书签，再从「回收站」恢复。只操作测试数据。

在首页「网页」模式选择内置引擎，输入测试词，忽略授权提示，确认未发出建议请求。用首页齿轮菜单开启建议并授权当前引擎，输入测试词检查建议。关闭建议或切换到「书签」模式，确认输入时不再请求建议。

在引擎菜单底部点击「管理搜索引擎」，添加网页搜索地址为 `https://example.org/?q=%s` 的测试引擎。选中它，确认未配置的图片和视频模式不可用。输入 `a&b` 时应无联网建议请求，提交后网址应包含 `q=a%26b`。在「自定义首页 → 搜索」删除测试引擎。

若未绑定快捷键，点击首页左下角的「设置书签搜索快捷键」，在浏览器的 OpenTag 条目下为「快捷搜索书签」指定组合键。返回首页，确认引导已隐藏。

在普通网页选中一段可见文字，按快捷键打开快捷搜索，点击「收藏当前页」。核对并修改预填备注，点击「本地推荐标签」。给两条测试书签分别添加「前端」和「frontend」，在「标签管理 → 标签体检」查看建议。勾选条目，核对影响数量，点击「合并所选标签」。

在「设置 → AI 打标」选择 AI 模型，填 `http://127.0.0.1:8787/v1` 和 `opentag-demo`，不需要密钥。首次测试时先取消发送，确认无请求。若运行下述可选模拟服务，可确认后测试连接、手动打标和后台打标。常规请求共用域名授权。在收藏时选择「用 AI 推荐标签」，或在至少有两个可用标签时选择「AI 语义体检」，核对单次授权提示后取消。最后切回本地规则并保存。拒绝模型或标签页权限不影响核心功能。

## Test instructions (English, for the dashboard)

No sign-in, payment or API key is required for the core flow. To change languages, open 书签管理 (Bookmark Manager) from the search home page and go to Settings → General. Use a disposable browser profile. Save two bookmarks for https://example.org/ named 设计文档 and 设计参考. Wait about five seconds for local tagging. Click the extension icon and search bookmarks for sheji on the home page. By default, the shortcut opens the search home page and focuses the search field when the overlay is unavailable. Disable this option in Settings → Quick Search → Shortcut and verify that the shortcut leaves you on the same tab without opening another one. OpenTag leaves the default new tab page unchanged. Open 书签管理 (Bookmark Manager). In 重复书签 (Duplicates), select one test copy, delete it after confirmation and restore it from 回收站 (Trash). Do not test deletion on personal data.

If no shortcut is assigned, click “Set bookmark search shortcut” at the bottom left of the home page. Assign a key combination to “快捷搜索书签” under OpenTag in the browser’s shortcut settings. Return to the home page and verify that the button disappears.

In Web mode on the home page, select a built-in engine, type a test query and dismiss the prompt. Verify there are no suggestion requests. Use the gear icon to enable suggestions and grant access for the selected engine. Type to see suggestions. Turn them off or switch to Bookmarks and verify that typing no longer triggers suggestion requests.

“Keep search text” is off by default. Enable it in Customize home → Search, enter test text in Bookmarks mode and reopen the home page. Verify that the text is restored from local storage. Clear the field and reopen the page to confirm that the text is gone.

Choose “Manage search engines” at the bottom of the engine menu. Add a test engine with `https://example.org/?q=%s` as its only search URL. Select it and verify that Images and Videos are unavailable. Typing `a&b` should trigger no suggestion requests. Submit and check that the URL contains `q=a%26b`. Remove the test engine under Customize home → Search.

High-resolution icons are on by default. Home, Bookmark Manager and Quick Search, including the in-page overlay, share a local cache. OpenTag uses custom and bundled icons directly. Only other visible icons may trigger lookups, independently of search suggestions. On supported browsers, OpenTag checks the registrable domain first and may try the original subdomain if the icon falls short of 256 pixels. For each domain it tries Icon Horse first, then icon0 if needed to reach 256 pixels. Icon Horse logs the domain and IP address. icon0 uses IP addresses for rate limiting. Requests omit bookmark titles, URL paths, query parameters, search terms, tags and cookies.

Verify that OpenTag reuses the best icon for each domain for 7 days. It caches the image, resolution and retrieval time locally. If no icon is available, OpenTag records the lookup time locally and waits 5 minutes before retrying. It can retry sooner when connectivity returns. It compares the shorter side of the original and delivered images, using the smaller value and favoring the registrable domain on ties. Turn off “Prefer high-resolution icons” in Customize home → Layout → Icons. Verify that online icon lookups stop throughout OpenTag and that the cache remains. Resetting Home should turn the feature back on.

Select visible text on a regular web page, invoke Quick Search with its shortcut and choose “Save this page”. Edit the prefilled note and choose “Suggest tags locally”. Add the tags 前端 and frontend to separate test bookmarks. In Tags → Tag review, select the suggested merge, check the affected count and choose “Merge selected tags”.

To test optional AI, open Settings → AI Tagging, select AI Model, enter http://127.0.0.1:8787/v1 and model opentag-demo. Leave the key blank. Click Test Connection and cancel the first prompt to verify no data is sent. To test tagging, start the optional fixture described below or supply your own compatible Chat Completions service. Approve the disclosure and host permission. Routine requests share domain consent. Manual tagging shows a preview. Enable background AI under Auto-Tag to process new untagged bookmarks. Choose “Suggest tags with AI” while bookmarking, or “AI tag review” with at least two eligible tags. Verify and cancel the separate prompt for each request. Switch back to Local Rules and save to stop background AI. Denying AI or optional tab access does not block local search.

## 可选本机演示服务 / Optional local fixture

在源码根目录运行 `node store/mock-model.mjs`，或在商店素材包解压目录运行 `node mock-model.mjs`。仅监听 127.0.0.1，不记录请求，不连接外网，返回固定示例标签。只用虚拟数据，勿填密钥。结束后按 Ctrl+C。此脚本不在扩展安装包中。

From the extracted review materials run `node mock-model.mjs` (Node.js 18+), or run `node store/mock-model.mjs` from the source repository. The fixture binds to loopback only, returns sample tags and does not log request bodies or call external services. Use dummy bookmarks and no credentials. Stop with Ctrl+C. The fixture is not part of the extension.
