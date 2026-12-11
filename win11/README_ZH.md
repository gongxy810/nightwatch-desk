[English](README.md) | [简体中文](README_ZH.md)

# Nightwatch Desk — Windows 11

Nightwatch Desk v0.1.0 的 Windows 11 版本。应用代码与 [`../mac`](../mac/README_ZH.md) 一致；Electron 及所用 API（`BaseWindow`、`WebContentsView`、`-webkit-app-region`、单实例锁）均跨平台，46 个单元测试在 Windows 11 上全部通过。

## 与 `mac/` 的差异

| 改动 | 原因 |
|---|---|
| 用 `start.cmd`、`start.ps1` 替代 `start.command` | `start.command` 是 macOS Finder 用的 zsh 脚本 |
| `src/shell.css` 字体增加 `"Segoe UI"`、`"Microsoft YaHei UI"` | Windows 上没有 `-apple-system` / `PingFang SC` |

## 环境依赖

- Windows 11，**Node.js 20+** 与 npm（`winget install OpenJS.NodeJS.LTS`）
- Electron 45.2.3（自动安装）

## 运行

双击 `start.cmd`（首次自动 `npm ci`），或在 `win11\` 目录的 PowerShell 中：

```powershell
npm ci; npm start
```

首次打开时，在任意一格用**个人 Discord 账号**登录，然后点击**「全部重载」**。

## 使用

- **切换 ticker**：点每格顶部细条的输入框，输入代码后回车。按 Esc、不输入就移开鼠标或点别处，会恢复原代码。
- 工具栏切换 **6 格**（本周优先）或 **4 格**（约看到 2 周）。
- **单格放大**：双击细条或点 ⤢，其他格继续运行。
- **缩放**：工具栏 − / +，所有格同时生效。
- 窗格内可横向滚动查看远月列。拖动工具栏空白处可移动窗口，位置与大小会记住。

## Windows 注意事项

- **宽度：** 6 格需窗口内容宽度 ≥1920、4 格 ≥1280（逻辑像素）。2560 屏幕开 150% 缩放时只有约 1706，会自动降为 4 格——可调低系统缩放或用工具栏 − 缩小。
- **数据位置：** `%APPDATA%\nightwatch-desk\`（登录状态 + `layout.json`）。
- PowerShell 拦截 `start.ps1` 时，改用 `start.cmd` 或 `powershell -ExecutionPolicy Bypass -File start.ps1`。
- 尚未配置打包为 `.exe`（如 electron-builder），可作为后续迭代方向。

## 核心机制

- **Electron 外壳**（`src/main.js`）：一个 `BaseWindow`，包含工具栏视图（`shell.html/js/css`）和 4 或 6 个 `WebContentsView` 窗格，每格加载 `https://yehangshe.com/app/dealer-heatmap`，并共享同一个持久化分区——**一次 Discord 登录，所有窗格共用**。
- **竖条并排**（`src/layout.js`）：按窗口宽度均分，每格至少 320px，因此 6 格需 ≥1920px、4 格需 ≥1280px。窗口变窄时自动 6 → 4 → 单格放大（不覆盖你保存的模式）。
- **全部重载**：所有窗格重新排队加载，每格间隔 **1.5 秒**，避免集中请求官网。首次 Discord 登录后点一次，让每格都拿到登录态；每次重载还会重新恢复已保存的 ticker。
- **切换 / 恢复 ticker**（`src/page-adapter.js`）：在隔离 world（ID 1001）中执行脚本，打开官网 ticker 控件（`button.tick-btn`）、输入代码并点击匹配项。每 5 秒读取一次当前 ticker 并保存。官网改版时只需改 `SELECTORS` 和 `TOOLBAR_CSS`；任意选择器留空即安全关闭 ticker 功能。
- **注入 CSS**：隐藏「Dealer GEX HEATMAP」标题和滚动条，让窄窗格放得下 ticker 与涨跌幅。
- **状态**（`src/state.js`）：模式、缩放（50–150%，所有格联动）、窗口位置和每格 ticker 经校验后原子写入用户数据目录下的 `layout.json`。

## 测试

    npm test                              # 46 个单元测试（node --test）
    npx electron scripts/adapter-smoke.js # 本地测试页，不联网
    npx electron scripts/desk-smoke.js    # 约 1 分钟，窗口可能闪现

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
