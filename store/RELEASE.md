# OpenTag 0.0.7.11 Preview · 发布核对
<!-- package: 0.0.7.11 052ece6f3c7c370c39fdf24a91cd47ae65bebbf71010d920616ce361c45990a6 -->

## 一键本地检查

在源码根目录以 PowerShell 7 和 Node.js 18+ 运行 `pwsh -File store/package.ps1`。不需要安装 npm 依赖。脚本校验 Manifest、本地化字段、图标、宣传图尺寸和色彩类型、JS 语法、常见动态代码及密钥特征，按白名单打包并逐项比对 SHA-256。同版本重复执行会更新对应的两个 ZIP。

- **只上传 `OpenTag-v0.0.7.11.zip`**：根目录为 Manifest V3，包含扩展运行文件、本地化、许可证及离线隐私政策，不包含商店宣传图、测试服务、开发工具、仓库元数据或历史安装包。
- `OpenTag-store-v0.0.7.11.zip` 只用于解压取材，不是插件。包括 `LISTING.zh-CN.md`、`LISTING.en.md`、`REVIEW.md`、官网、图片、图标和本机审核演示服务。

## GitHub Pages

1. 把审核后的 `docs/` 和对应的扩展源码一起提交并推送到 `Xunzi229/opentag` 的 `main` 分支。官网的下载按钮指向 `main` 源码 ZIP，不是商店安装链接。
2. 仓库 Settings → Pages → Build and deployment → Deploy from a branch → `main` → `/docs` → Save。不要选择根目录；根目录的 HTML 是插件演示页。
3. 发布完成后在未登录的窗口访问下列预期地址，确认 HTTPS、图片、语言切换、隐私政策可读。上线前不要把这些地址填成已生效的商店链接。

| 用途 | 地址 |
| --- | --- |
| 主页 | https://xunzi229.github.io/opentag/ |
| 英文主页 | https://xunzi229.github.io/opentag/?lang=en |
| 双语隐私政策 | https://xunzi229.github.io/opentag/privacy.html |
| 英文段落 | https://xunzi229.github.io/opentag/privacy.html#en |
| 用户支持 | https://github.com/Xunzi229/opentag/issues |

## Chrome 应用商店字段

- 默认语言简体中文，添加英语本地化。名称与摘要来自 `_locales`。按对应 `LISTING` 文件填写详细介绍，勿把 Markdown 标题复制进描述。UI 仍是简体中文。
- 商店图标 `assets/128.png`。按编号上传 `docs/images/` 的 5 张 1280 × 800 截图：书签总览、本地打标预览、快捷搜索、标签管理、重复书签。画面是实际演示 UI，不是 AI 虚构结果。
- 小型宣传图 `small-440x280.png`、大型宣传图 `marquee-1400x560.png`，通用无文字版本。仓库中位于 `store/`，素材包中位于根目录。
- 单一用途、权限、数据披露与测试步骤见 `REVIEW.md`。控制台的声明应由发布者按实际运营情况核实，不要误选「不处理用户数据」。

## 已检查的代码路径

| 项目 | 整改与核对 |
| --- | --- |
| 远程代码 | 自带拼音库及内置图标。在线图标仅解码 PNG。模型和搜索建议响应按 JSON 解析，不执行。 |
| 最小权限 | 无常驻网页内容脚本、无必选站点权限。按需申请所选模型主机、搜索建议服务和标签页权限。搜索建议按引擎单独授权。 |
| 用户同意 | 模型列表、测试、手动任务、后台自动处理分别确认。地址变更清空密钥并重置后台选择；旧版后台配置需重新同意。 |
| 传输 | 远程 HTTPS，仅支持本机回环 HTTP。模型与搜索建议请求禁用缓存。全局高清图标默认开启，自定义和内置图标直接使用，其余仅在可见时按需联网。支持同站判断时先查主域名，未达到 256 像素可再查原始子域名。每个域名先查 Icon Horse，未达到 256 像素再查 icon0。各页面共用本机缓存，7 天后按需更新。请求禁用重定向、凭据 Cookie 和 Referer。 |
| 密钥 | 会话默认；可选本机 AES-GCM，认证数据绑定接口地址。旧版尝试加密迁移。解密失败或会话过期暂停相关任务，重新填写或切换本地规则。 |
| 第三方材料 | 包含拼音库、Lucide、Simple Icons 许可。商店图源使用随项目提供的品牌图形和实际演示 UI。 |

## 最终提交前

- 在独立 Chrome 配置中解压并加载发布 ZIP，验证真实权限弹窗、拒绝与允许、快捷键冲突、受限页回退、重启及后台唤醒。使用演示书签，不操作个人数据。
- 复核产品权利、隐私声明、联系渠道、发布地区与账号身份。确认所支持的 AI 服务条款与有限使用声明相容。不要把真实密钥、付款资料或私人书签交给审核员。
- 检查线上政策地址后再提交审核。脚本是静态预检，不是 Chrome 商店审核或法律合规认证。后续更新应递增 manifest 版本并同步文案、图片和政策日期。

官方参考：[发布流程](https://developer.chrome.com/docs/webstore/publish) · [图片规格](https://developer.chrome.com/docs/webstore/images) · [开发者政策](https://developer.chrome.com/docs/webstore/program-policies/policies) · [隐私字段](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [GitHub Pages](https://docs.github.com/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
