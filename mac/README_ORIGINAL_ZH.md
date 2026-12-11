# Nightwatch Desk

把多个夜航社 Dealer Heatmap 官网页面竖条并排显示的 macOS 壳。只显示官网页面，不调用 Data API，不读取行情数据。唯一读取的是每格选中的 ticker 代码，用于显示和重开后恢复。

## 启动

双击 `start.command`，或运行：

    npm install
    npm start

第一次在任意一格用 Discord 登录，然后点“全部重载”。

## 使用

- **切换 ticker**：点每格顶部细条的输入框，原来的代码会清空，输入新代码后按回车。按 Esc、不输入就把鼠标移开，或点到别处，都会恢复原来的代码。
- **6 格**：需要窗口至少 1920pt 宽。
- **4 格**：能多看几列。需要窗口至少 1280pt 宽。
- **单格放大**：双击细条或点 ⤢。其他格继续运行。
- **缩放**：工具栏的 − 和 +，所有格同时生效（Chromium 对同站点页面的缩放是联动的）。
- 窗格内可以横向滚动，查看远月列。

- **移动窗口**：按住顶部工具栏的空白处拖动，也可以拖系统标题栏。窗口的位置和大小会保存，下次在原来的屏幕打开；那块屏幕不在时回到默认位置。

窗口变窄时会自动减少格数。下次启动仍按你选的模式尝试。

## 数据位置

登录状态和 `layout.json` 都在 `~/Library/Application Support/nightwatch-desk/`，不进仓库。

## 官网改版时

只需要改 `src/page-adapter.js`：`SELECTORS`（ticker 控件）和 `TOOLBAR_CSS`。`SELECTORS` 任意一项留空时，ticker 切换和恢复都会关闭，其他功能不受影响。

## 测试

    npm test
    npx electron scripts/adapter-smoke.js
    npx electron scripts/desk-smoke.js

后两个用隐藏窗口和本地测试页运行，不访问官网。`desk-smoke` 约 1 分钟，中途窗口可能闪现一次。
