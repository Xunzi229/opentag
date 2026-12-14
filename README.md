# OpenTag · 智能书签管理

给 Chrome 和 Edge 用的书签管理扩展。新书签自动打标签，老书签用拼音就能找。默认在本地运行，不需要账号或 API Key。

[Chrome 应用商店](https://chromewebstore.google.com/detail/opentag-%C2%B7-%E6%99%BA%E8%83%BD%E4%B9%A6%E7%AD%BE%E7%AE%A1%E7%90%86/allkfenpcjmeadinjacbbhcgikhkjdfp?hl=zh-CN) · [官网](https://xunzi229.github.io/opentag/) · [反馈建议](https://github.com/Xunzi229/opentag/issues) · [隐私政策](https://xunzi229.github.io/opentag/privacy.html)

![OpenTag 书签管理界面](docs/images/01-library.png)

## 安装

**方式一：Chrome 应用商店（推荐）**

前往 [Chrome 应用商店安装 OpenTag](https://chromewebstore.google.com/detail/opentag-%C2%B7-%E6%99%BA%E8%83%BD%E4%B9%A6%E7%AD%BE%E7%AE%A1%E7%90%86/allkfenpcjmeadinjacbbhcgikhkjdfp?hl=zh-CN)（Edge 浏览器也可直接安装）。

**方式二：手动加载源码**

1. [下载源码](https://github.com/Xunzi229/opentag/archive/refs/heads/main.zip)并解压。
2. 打开 `chrome://extensions/` 或 `edge://extensions/`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。

## 常用操作

- **搜索**：按 `Ctrl + Shift + F`，输入 `sheji` 找「设计」，或用 `github #开发` 组合搜索。
- **整理**：打开「待打标」，选中书签，点击「AI 智能打标」，预览后再应用。默认使用本地规则。
- **查重**：在「重复书签」中选择要删除的副本。通过 OpenTag 删除的书签可从「回收站」恢复。

**可选 AI**：在「AI 设置」中配置模型。授权后，书签标题、域名等信息会发送给你选择的服务。后台 AI 打标需单独开启。

**更新时不要卸载**：用新版文件覆盖原目录，再点击「重新加载」。卸载会清除本地标签、备注和回收站数据。

## License

OpenTag 采用 [MIT License](LICENSE)。第三方组件遵循各自的许可证：[Lucide](assets/LUCIDE-LICENSE.txt)、[Simple Icons](assets/SIMPLE-ICONS-LICENSE.md)、[pinyin-pro](assets/PINYIN-PRO-LICENSE.txt)。
