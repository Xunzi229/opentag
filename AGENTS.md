始终使用简体中文回复。

## 版本规则

- 每轮扩展改动完成后，提交或交付前运行 `pwsh -NoProfile -File store/package.ps1 -VersionOnly`。需要打包时直接运行 `pwsh -NoProfile -File store/package.ps1` 即可。
- Chrome 商店正式发布或准备上架包时，版本号只用三段 `主版本.次版本.修订号`。优先使用用户指定的正式版本，未指定时将上一正式版的第三段加一。例如从 `0.0.5.5` 测试版发布 `0.0.6`。上传前核对 ZIP 内的版本号，四段测试包不得上传到正式渠道。
- 日常开发使用四段测试版（Preview），前三段沿用最新正式版，第四段从 1 开始，每轮扩展改动自动加一。例如 `0.0.6 → 0.0.6.1 → 0.0.6.2`。同一轮改多个文件只增加一次，测试号不自动进位到正式版。
- 只改说明文档、商店文案或宣传素材，不递增。打包内容未变时，重复检查、提交或打包也不递增。
- 核对 `manifest.json`、`store.js` 和 `store/RELEASE.md` 中的版本一致。项目规则统一写入 `AGENTS.md`，不要写入 README。

## 正式发版

1. 每次为 Chrome 应用商店打正式包，同步发布同版本的 GitHub Release。先用 `pwsh -NoProfile -File store/package.ps1 -VersionOnly -Version 0.0.6` 更新版本，在 `store/releases/v0.0.6.md` 写明本版用户可见的变化和升级注意事项，再提交并推送对应源码、版本文件和发版说明。示例中的版本号按本次发版替换。
2. 在该提交上运行 `pwsh -NoProfile -File store/package.ps1 -Version 0.0.6`。脚本通过已登录的 GitHub CLI 发布 `v0.0.6`，只附加 Chrome 扩展包 `OpenTag-v0.0.6.zip`，商店素材包留在本地。核对标签指向、公开发布状态和附件校验值，交付 Release 链接。Chrome 商店由用户自行上传。
3. 测试版、`-VersionOnly` 和不带 `-Version` 的本地打包均不发布。已发布的版本不重复发布或覆盖。
