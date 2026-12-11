[English](README.md) | [简体中文](README_ZH.md)

# Nightwatch Desk — macOS (original source)

The original Nightwatch Desk v0.1.0 source (from `Nightwatch-Desk-0.1.0-source.zip`), unmodified. It shows multiple Dealer Heatmap pages from yehangshe.com side by side as vertical strips in one macOS window. The author's original Chinese notes are in [README_ORIGINAL_ZH.md](README_ORIGINAL_ZH.md).

## Features

- 4 or 6 Dealer Heatmap panes side by side, single-pane focus, shared zoom
- One Discord login shared by all panes; **Reload All** with staggered loading
- Per-pane ticker input; tickers, layout and window position restored on next launch
- No Data API calls, no market-data reading — only the official page is displayed

## Requirements

- macOS, **Node.js 20+** and npm (e.g. `brew install node`)
- Electron 45.2.3 (installed automatically as a dev dependency)

## Run

Double-click `start.command` (runs `npm ci` on first launch), or in this `mac/` folder (the original `NIGHTWATCH_DESK` folder):

```bash
npm ci && npm start
```

On first launch, log in with your **personal Discord account** in any pane, then click **全部重载 (Reload All)**.

If macOS blocks `start.command`, run `chmod +x start.command` or right-click → Open.

## Usage

- **Change ticker:** click the input in a pane’s top strip, type a code, press Enter. Esc / moving the mouse away without typing / clicking elsewhere restores the old code.
- **6 panes** (current week first) or **4 panes** (see ~2 weeks of columns) from the toolbar.
- **Focus one pane:** double-click its strip or click ⤢; others keep running.
- **Zoom:** − / + in the toolbar, applies to all panes.
- Scroll horizontally inside a pane for far-dated columns. Drag the toolbar’s empty area to move the window; size/position are remembered.

## Data location

Login session and `layout.json`: `~/Library/Application Support/nightwatch-desk/` (never part of the repo).

## How it works

- **Electron shell** (`src/main.js`): one `BaseWindow` holding a toolbar view (`shell.html/js/css`) plus 4 or 6 `WebContentsView` panes, each loading `https://yehangshe.com/app/dealer-heatmap` in the shared persistent partition — so **one Discord login is shared by all panes**.
- **Side-by-side vertical strips** (`src/layout.js`): the window width is split evenly; each pane needs ≥ 320 px, so 6 panes need ≥ 1920 px and 4 panes ≥ 1280 px. If the window gets too narrow the app auto-downgrades 6 → 4 → single focused pane (without overwriting your saved choice).
- **Reload All**: re-queues every pane, staggered **1.5 s apart** to avoid hammering the site. After the first Discord login, click it so every pane picks up the logged-in session. Each reload also re-applies the saved ticker.
- **Ticker switching / restore** (`src/page-adapter.js`): scripts run in an isolated world (ID 1001) that open the site’s ticker picker (`button.tick-btn`), type the code and click the matching option. The current ticker is polled every 5 s and saved. If the site is redesigned, only `SELECTORS` and `TOOLBAR_CSS` need to change; leaving any selector empty disables ticker features safely.
- **Injected CSS**: hides the “Dealer GEX HEATMAP” brand and scrollbars so narrow panes fit the ticker and change %.
- **State** (`src/state.js`): mode, zoom (50–150 %, shared by all panes), window bounds and per-pane tickers are validated and written atomically to `layout.json` in the user-data folder.

## Tests

    npm test                              # 46 unit tests (node --test)
    npx electron scripts/adapter-smoke.js # local fixture, no network
    npx electron scripts/desk-smoke.js    # ~1 min, window may flash

## Security notes

- You sign in with **your own Discord account** inside the app. The login session (cookies) is stored **locally** in the Electron user-data folder under the partition `persist:nightwatch`. Anyone with access to that folder can potentially reuse your session — do not share, sync or upload it.
- The repository contains **no tokens, cookies, API keys or webhooks**. Never commit `layout.json` or the user-data folder.
- Navigation is restricted: only `https://*.yehangshe.com` (site) and `https://*.discord.com` (login) load inside panes; other links open in your default browser; non-http(s) URLs are blocked. All permission requests (camera, notifications, …) and downloads are denied.
- Pane pages run sandboxed with `contextIsolation` and no Node integration. The app does **not** call any Data API and does not read market data — it only reads the ticker label shown in each pane.
- Only run one instance (enforced by a single-instance lock).

## Credits

- **Original author:** 「时间的鱼油」, member of the Alpha夜航社 (Alpha Nightwatch) community. Originally shared in the `#学习资料` channel post *"多 Dealer Heatmap 官网页面竖条并排显示"* (Multiple Dealer Heatmap pages side by side in vertical strips), 2026/11/26 20:16.
- **Archived & documented by:** `yy` ([gongxy810](https://github.com/gongxy810)), who organized the repository and added the bilingual (English / Chinese) docs.

All credit for the application itself belongs to the original author.
