# OpenTag · 个人轻知识书签索引系统

OpenTag 是一款面向 Chrome 与 Edge 的本地优先书签管理扩展。它不强迫你在收藏时精心维护层层嵌套的目录树，而是通过自动建索引、极速多维召回和可持续的存量治理，让几百上千条书签真正变成随手可检索的个人知识索引。默认完全在本地运行，无需账号或 API Key。

[Chrome 应用商店](https://chromewebstore.google.com/detail/opentag-%C2%B7-%E6%99%BA%E8%83%BD%E4%B9%A6%E7%AD%BE%E7%AE%A1%E7%90%86/allkfenpcjmeadinjacbbhcgikhkjdfp?hl=zh-CN) · [官网](https://xunzi229.github.io/opentag/) · [反馈建议](https://github.com/Xunzi229/opentag/issues) · [隐私政策](https://xunzi229.github.io/opentag/privacy.html)

![OpenTag 书签管理界面](docs/images/01-library.png)

## 为什么是 Read & Lifecycle-Heavy？

传统浏览器书签栏只解决了「存进去」，随着时间推移往往迅速退化为「只写不读的坟场」：目录越分越深、标题含义模糊、重复链接堆积、真正需要时翻不到。

OpenTag 围绕三个核心环节重新设计书签工作流：

### 1. 低成本召回（Read-Heavy）
- **任意网页秒级唤起**：在普通网页按下 `Control + Shift + F`（macOS）/ `Ctrl + Shift + F`（Windows/Linux）呼出毛玻璃快捷搜索浮层（背景透明度可自定义，切换标签页自动收起，浏览器设置页及其他扩展页不打扰）。
- **多维模糊检索**：同时匹配标题、标签、分类、域名、备注与目录路径，支持中文**全拼与首字母**（如输入 `sheji` 匹配「设计」，或用 `github #开发` 组合筛选）。
- **常用优先与快捷复制**：结合最近打开与访问频次排序；`Enter` 直接打开，按住 `⌘`（Windows/Linux 为 `Ctrl`）选择条目并按 `Enter` 可直接复制完整网址。

### 2. 低负担建索引（Write-Light）
- **本地规则自动打标**：开箱即用，新增书签时离线按标题、域名与目录提取标签与分类，零配置、零上传。
- **可选 AI 语义打标**：接入任意 OpenAI Chat Completions 兼容接口，同时提取具体标签与检索词（用途、俗称、缩写）并生成简介；手动打标先预览再写入，后台自动打标可按需开启，同一域名仅需确认一次授权。

### 3. 长期治理（Lifecycle-Heavy）
- **存量整理与批量编辑**：自动归集「待打标」队列，支持按目录/标签多维筛选、批量修改分类与标签，以及标签/分类的重命名与合并。
- **域名分组与去重清理**：「域名分组」按站点聚合审视存量；「重复书签」自动忽略常见跟踪参数，一键保留每组一项并选中其余副本。
- **回收站兜底**：通过 OpenTag 删除的书签会在本地回收站保留记录并支持随时恢复，降低清理顾虑。
- **标签页治理**：按需授权后，可在当前窗口快速筛选、一键收藏网页或批量关闭重复标签页。

### 4. 本地优先与双语支持
- 书签本体仍由浏览器原生管理，标签、备注、回收站等扩展数据默认仅保存在本地。
- 全局支持**简体中文 / English** 界面及对应语言的默认打标提示词与规则，可在「设置 → 通用」实时切换。

## 安装

**方式一：Chrome 应用商店（推荐）**

前往 [Chrome 应用商店安装 OpenTag](https://chromewebstore.google.com/detail/opentag-%C2%B7-%E6%99%BA%E8%83%BD%E4%B9%A6%E7%AD%BE%E7%AE%A1%E7%90%86/allkfenpcjmeadinjacbbhcgikhkjdfp?hl=zh-CN)（Edge 浏览器也可直接安装）。

**方式二：手动加载源码**

1. [下载源码](https://github.com/Xunzi229/opentag/archive/refs/heads/main.zip)并解压。
2. 打开 `chrome://extensions/` 或 `edge://extensions/`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的文件夹。

> **手动更新提示**：请用新版文件覆盖原目录后点击「重新加载」，**不要卸载扩展**，否则会清除本地标签、备注和回收站数据。

## 常用快捷键

| 场景 | macOS | Windows / Linux | 作用 |
| --- | --- | --- | --- |
| 任意普通网页 / 管理页 | `Control + Shift + F` | `Ctrl + Shift + F` | 唤起快捷搜索（可在浏览器快捷键页自定义） |
| 快捷搜索浮层内 | `⌘ + Enter` / `⌘ + 点击` | `Ctrl + Enter` / `Ctrl + 点击` | 复制选中书签的完整网址 |
| 管理页内 | `⌘ + K` | `Ctrl + K` | 聚焦当前视图搜索框 |
| 任意弹窗 / 浮层 | `Esc` | `Esc` | 关闭浮层或取消当前选择 |

## 隐私与可选 AI

- 默认完全离线运行，不收集、不上传任何书签或浏览数据。
- 其他设备的书签同步到本机后，OpenTag 会按本机设置自动打标，浏览器启动时也会检查遗漏的新增项。标签本身不跨设备同步。
- 仅当你主动在「设置 → AI 打标」中配置并授权模型服务后，才会向你指定的地址发送书签标题、域名、参考分类及提示词；可随时切回本地规则或清除域名授权记录。详见 [隐私政策](https://xunzi229.github.io/opentag/privacy.html)。

## License

OpenTag 采用 [MIT License](LICENSE)。第三方组件遵循各自的许可证：[Lucide](assets/LUCIDE-LICENSE.txt)、[Simple Icons](assets/SIMPLE-ICONS-LICENSE.md)、[pinyin-pro](assets/PINYIN-PRO-LICENSE.txt)。
