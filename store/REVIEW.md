# Chrome 应用商店：隐私权与审核说明

## 单一用途 / Single purpose

帮助用户在浏览器中收藏、查找和整理书签。标签、分类、查重与可选的模型建议均服务于书签管理。

OpenTag helps users save, find and organize browser bookmarks. Tags, categories, duplicate detection and optional model suggestions all serve this purpose.

## 权限理由 / Permission justifications

| 权限 | 用途 | English justification |
| --- | --- | --- |
| `bookmarks` | 读取书签树，响应用户的新增、编辑、移动、删除、恢复以及新书签打标。 | Read the bookmark tree, perform requested edits and restores, and detect newly saved bookmarks for tagging. |
| `storage` | 本机保存标签、备注、回收站、打开记录、自动打标队列、设置及会话凭据。 | Keep labels, notes, trash, bookmark usage, pending jobs, settings and session credentials in this browser profile. |
| `favicon` | 通过浏览器本地站点图标接口辨识收藏的网站。 | Show browser-provided site icons next to bookmarks without contacting an external icon service. |
| `alarms` | 唤醒扩展后台，处理等待中的新增书签打标任务。 | Wake the service worker for pending bookmark tagging jobs. The alarm is cleared when the queue is empty. |
| `activeTab` | 按快捷键时临时访问当前标签页，显示书签搜索框。 | Obtain transient access to the active page when the user invokes bookmark search. |
| `scripting` | 仅响应快捷键挂载本地隔离搜索浮层；不提取页面正文、表单或输入信息。 | Insert a bundled isolated search panel on demand. No page text, forms or typing on the host page are collected. |
| `tabs`（可选） | 仅在打开标签页管理时请求，用当前窗口的标题、网址查找要收藏的网页及确认关闭重复页面。不把标签页列表传给模型。 | On demand, read titles and URLs in the current window so users can bookmark tabs and close selected duplicates after confirmation. The tab list is not sent to AI. |
| `https://*/*`（可选） | 用户可配置任意兼容 HTTPS 模型服务，无法预先枚举。仅在确认后按所填主机申请权限，不申请全站访问。 | Users supply their own HTTPS endpoint, which cannot be known in advance. Only the configured host is requested after consent, never the entire wildcard. |
| `http://localhost/*`、`http://127.0.0.1/*`（可选） | 用户主动配置的本机模型服务，仅允许这两个本机 HTTP 地址。 | Allow an explicitly selected model server on the same computer. HTTP is restricted to these two loopback hosts. |

`quick.html` 是公开给 HTTP(S) 页面的扩展资源，不是常驻内容脚本。嵌入模式在显示结果前由后台校验扩展来源、标签页、子框架及一次性令牌。受限页面使用独立窗口。

## 远程代码 / Remote code

否。脚本、图标、拼音库均随包提供。只有用户选择的模型服务返回的 JSON 被解析为数据，模型输出不是代码，不注入脚本或可执行 HTML。

No. All executable code ships in the package. The optional model endpoint returns data only. Responses are parsed as JSON, never executed as code.

## 数据披露核对表（按后台实际问题逐项确认）

- 身份验证信息：用户自填的 API Key 用于向其指定的模型服务鉴权。默认会话存储，可选本机加密保存。
- 网络记录 / 网站访问相关数据：读取书签网址和标题、当前窗口标签页（可选）、最近使用时间。AI 模式会外发书签标题与域名。未申请 `history` 权限不等于不处理网址。
- 用户活动：仅在本机统计通过 OpenTag 打开书签的时间和次数；不记录宿主网页键盘或鼠标活动。
- 网站内容及用户提供的文本：书签标题、目录、分类、提示词可能含敏感信息。按用途确认后传至用户指定的服务。没有正文采集或完整网址专用上传字段。不要将可选 AI 误报为「完全不传输数据」。
- 不主动收集姓名、支付、健康或精确定位数据。用户自行输入的提示词或标题可能包含个人信息。核对控制台对「处理」「收集」「传输」的最新定义，再由发布者确认数据用途、不得出售及有限使用声明。

## 审核测试说明（中文）

无需登录或付费即可测试核心功能。建议使用独立测试配置，在书签栏中新建两个相同的 `https://example.org/` 书签，分别命名为「设计文档」和「设计参考」。等待约 5 秒，打开扩展，检查本地标签。在快捷搜索中输入 `sheji`，检查两个结果。点击「重复书签」选择多余项，确认删除一个测试书签，再从「回收站」恢复。只操作测试数据。

在「AI 设置」选择模型，填 `http://127.0.0.1:8787/v1` 和 `opentag-demo`，不需要密钥。测试时先取消发送，确认无请求。若运行下述可选模拟服务，可确认后测试连接、手动打标和后台打标。最后切回本地规则并保存。拒绝模型或标签页权限不影响核心功能。

## Test instructions (English, for the dashboard)

No sign-in, payment or API key is required for the core flow. The interface is Simplified Chinese. Use a disposable browser profile. Save two bookmarks for https://example.org/ named 设计文档 and 设计参考. Wait about five seconds for local tagging. Click the extension icon, then the search shortcut in the header. Type sheji to find the titles. In 重复书签 (Duplicates), select one test copy, delete it after confirmation and restore it from 回收站 (Trash). Do not test deletion on personal data.

Optional AI: open AI 设置 (AI settings), select AI 模型, enter http://127.0.0.1:8787/v1 and model opentag-demo. Leave the key blank. Click 测试连接 (Test) and cancel to verify no data is sent. For a successful response, start the optional local fixture described below or supply your own compatible Chat Completions service. Approve the disclosure and the host permission. Manual tagging shows a preview. Background tagging requires separate consent under 自动打标 and applies to new untagged bookmarks. Switch back to 本地规则 and save to stop it. Denying AI or optional tab access does not block local search.

## 可选本机演示服务 / Optional local fixture

在源码根目录运行 `node store/mock-model.mjs`，或在商店素材包解压目录运行 `node mock-model.mjs`。仅监听 127.0.0.1，不记录请求，不连接外网，返回固定示例标签。只用虚拟数据，勿填密钥。结束后按 Ctrl+C。此脚本不在扩展安装包中。

From the extracted review materials run `node mock-model.mjs` (Node.js 18+), or run `node store/mock-model.mjs` from the source repository. The fixture binds to loopback only, returns sample tags and does not log request bodies or call external services. Use dummy bookmarks and no credentials. Stop with Ctrl+C. The fixture is not part of the extension.
