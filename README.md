[English](README.md) | [简体中文](README_ZH.md)

# Nightwatch Desk

An Electron desktop shell that shows **several Alpha夜航社 (yehangshe.com) Dealer Heatmap pages side by side as vertical strips** (4 or 6 panes), sharing one Discord login, with a one-click **Reload All**. It only displays the official web page — no Data API calls, no market-data scraping.

## Repository layout

```
nightwatch-desk/
├── mac/     # Original source from Nightwatch-Desk-0.1.0-source.zip (macOS, start.command)
└── win11/   # Windows 11 build of the same source (start.cmd / start.ps1, Windows fonts)
```

| Folder | Purpose |
|---|---|
| [mac/](mac/README.md) | Unmodified original v0.1.0 source. The original Chinese README is kept as `mac/README_ORIGINAL_ZH.md`. |
| [win11/](win11/README.md) | Same code, verified for Windows: adds `start.cmd` / `start.ps1` launchers and Windows UI fonts. Base for future Windows iterations. |

## Quick start

Requires **Node.js 20+** (npm included). Electron 45.2.3 is installed by npm.

```bash
cd mac      # or: cd win11
npm ci
npm start
```

On first launch, sign in with your own Discord account in any pane, then click **全部重载 (Reload All)**.

## How it works

- **Electron shell** (`src/main.js`): one `BaseWindow` holding a toolbar view (`shell.html/js/css`) plus 4 or 6 `WebContentsView` panes, each loading `https://yehangshe.com/app/dealer-heatmap` in the shared persistent partition — so **one Discord login is shared by all panes**.
- **Side-by-side vertical strips** (`src/layout.js`): the window width is split evenly; each pane needs ≥ 320 px, so 6 panes need ≥ 1920 px and 4 panes ≥ 1280 px. If the window gets too narrow the app auto-downgrades 6 → 4 → single focused pane (without overwriting your saved choice).
- **Reload All**: re-queues every pane, staggered **1.5 s apart** to avoid hammering the site. After the first Discord login, click it so every pane picks up the logged-in session. Each reload also re-applies the saved ticker.
- **Ticker switching / restore** (`src/page-adapter.js`): scripts run in an isolated world (ID 1001) that open the site’s ticker picker (`button.tick-btn`), type the code and click the matching option. The current ticker is polled every 5 s and saved. If the site is redesigned, only `SELECTORS` and `TOOLBAR_CSS` need to change; leaving any selector empty disables ticker features safely.
- **Injected CSS**: hides the “Dealer GEX HEATMAP” brand and scrollbars so narrow panes fit the ticker and change %.
- **State** (`src/state.js`): mode, zoom (50–150 %, shared by all panes), window bounds and per-pane tickers are validated and written atomically to `layout.json` in the user-data folder.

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
