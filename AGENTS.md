始终使用简体中文回复。

## 版本规则

- 每轮扩展改动完成后，提交或交付前运行 `pwsh -NoProfile -File store/package.ps1 -VersionOnly`。需要打包时直接运行 `pwsh -NoProfile -File store/package.ps1` 即可。
- 未指定新版本时，只递增第四段 Preview 号，例如 `0.0.4 → 0.0.4.1 → 0.0.4.2`。同一轮改多个文件只增加一次，不自动进位到正式版。
- 用户明确指定版本时，以指定版本为准，命令追加 `-Version 0.0.5`（示例）。本次不加预览号，下一次扩展改动从 `0.0.5.1` 开始。
- 只改说明文档、商店文案或宣传素材，不递增。打包内容未变时，重复检查、提交或打包也不递增。
- 核对 `manifest.json`、`store.js` 和 `store/RELEASE.md` 中的版本一致。项目规则统一写入 `AGENTS.md`，不要写入 README。
