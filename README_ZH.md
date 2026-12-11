[English](README.md) | [简体中文](README_ZH.md)

# Nightwatch Desk

一个 Electron 桌面外壳，把**多个 Alpha夜航社（yehangshe.com）Dealer Heatmap 官网页面以竖条并排显示**（4 或 6 格），共享一次 Discord 登录，并提供一键**「全部重载」**。只显示官网页面——不调用 Data API，不抓取行情数据。

## 仓库结构

```
nightwatch-desk/
├── mac/     # 来自 Nightwatch-Desk-0.1.0-source.zip 的原版源码（macOS，start.command）
└── win11/   # 同一源码的 Windows 11 版本（start.cmd / start.ps1、Windows 字体）
```

| 目录 | 定位 |
|---|---|
| [mac/](mac/README_ZH.md) | 未修改的 v0.1.0 原版源码。原作者中文说明保留为 `mac/README_ORIGINAL_ZH.md`。 |
| [win11/](win11/README_ZH.md) | 同一代码，已核查 Windows 兼容性：新增 `start.cmd` / `start.ps1` 启动脚本与 Windows 界面字体，作为后续 Windows 迭代基础。 |

## 快速上手

需要 **Node.js 20+**（自带 npm）。Electron 45.2.3 由 npm 安装。

```bash
cd mac      # 或：cd win11
npm ci
npm start
```

首次打开时，在任意一格用个人 Discord 账号登录，然后点击**「全部重载」**。

## 核心机制

- **Electron 外壳**（`src/main.js`）：一个 `BaseWindow`，包含工具栏视图（`shell.html/js/css`）和 4 或 6 个 `WebContentsView` 窗格，每格加载 `https://yehangshe.com/app/dealer-heatmap`，并共享同一个持久化分区——**一次 Discord 登录，所有窗格共用**。
- **竖条并排**（`src/layout.js`）：按窗口宽度均分，每格至少 320px，因此 6 格需 ≥1920px、4 格需 ≥1280px。窗口变窄时自动 6 → 4 → 单格放大（不覆盖你保存的模式）。
- **全部重载**：所有窗格重新排队加载，每格间隔 **1.5 秒**，避免集中请求官网。首次 Discord 登录后点一次，让每格都拿到登录态；每次重载还会重新恢复已保存的 ticker。
- **切换 / 恢复 ticker**（`src/page-adapter.js`）：在隔离 world（ID 1001）中执行脚本，打开官网 ticker 控件（`button.tick-btn`）、输入代码并点击匹配项。每 5 秒读取一次当前 ticker 并保存。官网改版时只需改 `SELECTORS` 和 `TOOLBAR_CSS`；任意选择器留空即安全关闭 ticker 功能。
- **注入 CSS**：隐藏「Dealer GEX HEATMAP」标题和滚动条，让窄窗格放得下 ticker 与涨跌幅。
- **状态**（`src/state.js`）：模式、缩放（50–150%，所有格联动）、窗口位置和每格 ticker 经校验后原子写入用户数据目录下的 `layout.json`。

## 注意事项与安全提示

- 需在 App 内用**你自己的 Discord 账号**登录。登录状态（Cookie）以分区 `persist:nightwatch` **保存在本机** Electron 用户数据目录中，拿到该目录的人可能复用你的登录——不要分享、同步或上传它。
- 本仓库**不含任何 Token、Cookie、API Key 或 Webhook**。切勿提交 `layout.json` 或用户数据目录。
- 导航受限：窗格内只加载 `https://*.yehangshe.com`（官网）与 `https://*.discord.com`（登录）；其他链接用系统默认浏览器打开；非 http(s) 链接直接拦截。所有权限请求（摄像头、通知等）和下载一律拒绝。
- 网页窗格在 sandbox + `contextIsolation` 下运行，无 Node 集成。App **不调用 Data API、不读取行情数据**，只读取每格显示的 ticker 代码。
- 同一时间只允许运行一个实例（单实例锁）。

## 出处声明

- **原作者：** Alpha夜航社 群成员「时间的鱼油」，发布于 `#学习资料` 帖子《多 Dealer Heatmap 官网页面竖条并排显示》（2026/11/26 20:16）。
- **整理归档：** `yy`（[gongxy810](https://github.com/gongxy810)），负责仓库整理并补充中英双语文档。

应用本身的全部功劳归原作者所有。
