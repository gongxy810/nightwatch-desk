'use strict';
const path = require('node:path');
const { app, BaseWindow, WebContentsView, ipcMain, screen, session, shell } = require('electron');
const { computeLayout, fitView, modeFits, stepZoom } = require('./layout');
const { classifyUrl, isMainFrameLoadFailure } = require('./navigation');
const {
  TOOLBAR_CSS,
  ADAPTER_WORLD_ID,
  adapterEnabled,
  parseTicker,
  failureHint,
  buildReadTickerScript,
  buildSelectTickerScript,
} = require('./page-adapter');
const { loadState, saveState, mergeTicker, tickerFromInput, restorableBounds } = require('./state');

const HEATMAP_URL = process.env.NW_HEATMAP_URL || 'https://yehangshe.com/app/dealer-heatmap';
const PARTITION = 'persist:nightwatch';
const LOAD_STAGGER_MS = 1500;
const MAX_PANES = 6;
const TICKER_POLL_MS = 5000;
const CLOSE_READ_TIMEOUT_MS = 1000;
const SCRIPT_TIMEOUT_MS = 35000;
const BOUNDS_SAVE_DELAY_MS = 500;

let win;
let boundsTimer;
let shellView;
let state;
let stateFile;
let view;
let zoom;
let nextLoadAt = 0;
let closing = false;
const panes = new Array(MAX_PANES).fill(null);

function configureSession() {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (event) => event.preventDefault());
}

function guardNavigation(wc) {
  const guard = (event) => {
    if (!event.isMainFrame) return;
    const kind = classifyUrl(event.url);
    if (kind === 'site' || kind === 'login') return;
    event.preventDefault();
    if (kind === 'external') shell.openExternal(event.url);
  };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', guard);
  wc.setWindowOpenHandler(({ url }) => {
    const kind = classifyUrl(url);
    if (kind === 'site' || kind === 'login') wc.loadURL(url).catch(() => {});
    else if (kind === 'external') shell.openExternal(url);
    return { action: 'deny' };
  });
}

function persist() {
  if (!saveState(stateFile, state)) console.error('[desk] failed to save layout state');
}

function setStatus(pane, status) {
  pane.status = status;
  refresh();
}

function scheduleLoad(pane) {
  clearTimeout(pane.loadTimer);
  const now = Date.now();
  const at = Math.max(now, nextLoadAt);
  nextLoadAt = at + LOAD_STAGGER_MS;
  pane.status = 'loading';
  pane.loadTimer = setTimeout(() => {
    if (pane.wc.isDestroyed()) return;
    // 用户点重载（比如登录后点“全部重载”）时，再恢复一次保存的 ticker。
    // 状态在真正加载时才重置，这样连续点重载也只对应最后一次加载。
    pane.loadGeneration += 1;
    pane.hint = null;
    pane.baseline = null;
    pane.pending = null;
    pane.restoreStarted = false;
    pane.restoreDone = false;
    pane.wc.loadURL(HEATMAP_URL).catch(() => {});
  }, at - now);
}

function isHeatmapPage(url) {
  // NW_HEATMAP_URL 只用于本地测试页。
  return classifyUrl(url) === 'site' || Boolean(process.env.NW_HEATMAP_URL && url.startsWith(process.env.NW_HEATMAP_URL));
}

function runInPage(pane, code, userGesture = false) {
  if (pane.wc.isDestroyed()) return Promise.resolve(null);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), SCRIPT_TIMEOUT_MS));
  return Promise.race([pane.wc.executeJavaScriptInIsolatedWorld(ADAPTER_WORLD_ID, [{ code }], userGesture), timeout]);
}

// 替用户在官网的 ticker 控件里选一次。同一格同一时间只跑一个切换，后来的排队。
async function switchTicker(pane, ticker, failText) {
  if (pane.busy) {
    pane.pending = ticker;
    return;
  }
  pane.busy = true;
  const generation = pane.loadGeneration;
  refresh();
  let result;
  try {
    result = await runInPage(pane, buildSelectTickerScript(ticker), true);
  } catch {
    result = null;
  }
  pane.busy = false;
  if (panes[pane.index] !== pane) return;
  // 页面在切换途中重新加载时，这次结果已经没有意义。
  if (pane.loadGeneration === generation) {
    pane.baseline = null;
    if (result && result.ok) {
      pane.hint = null;
      state.panes[pane.index].ticker = ticker;
      persist();
    } else {
      pane.hint = failText || failureHint(result, ticker);
    }
  }
  refresh();
  if (pane.pending) {
    const next = pane.pending;
    pane.pending = null;
    await switchTicker(pane, next);
  }
}

// 每次加载只恢复一次，失败也不重试。
// restoreDone 在选择流程结束后才置位，避免轮询读到恢复前的 ticker 并覆盖保存值。
async function restoreTicker(pane) {
  if (pane.restoreStarted) return;
  if (!adapterEnabled() || !isHeatmapPage(pane.wc.getURL())) return;
  pane.restoreStarted = true;
  const generation = pane.loadGeneration;
  const ticker = state.panes[pane.index].ticker;
  if (ticker) await switchTicker(pane, ticker, '请手动选择');
  if (panes[pane.index] !== pane || pane.loadGeneration !== generation) return;
  pane.restoreDone = true;
  refresh();
}

// 只读取 ticker 控件的文字。读不到时保留已保存的值。
async function readTicker(pane) {
  if (!pane.restoreDone || pane.busy || pane.wc.isDestroyed() || !isHeatmapPage(pane.wc.getURL())) return;
  let text;
  try {
    text = await runInPage(pane, buildReadTickerScript());
  } catch {
    return;
  }
  const read = parseTicker(text);
  if (panes[pane.index] !== pane || !read || pane.busy || !pane.restoreDone) return;
  const saved = state.panes[pane.index].ticker;
  // 恢复或切换失败时，页面显示的可能是官网默认 ticker（比如刚登录完）。
  // 先记下基准值，只有用户在页面上选了别的才算手动选择，否则会覆盖已保存的 ticker。
  if (pane.hint && read !== saved) {
    if (pane.baseline === null) pane.baseline = read;
    if (read === pane.baseline) return;
  }
  const hadHint = pane.hint !== null;
  pane.hint = null;
  pane.baseline = null;
  const merged = mergeTicker(saved, read);
  if (merged !== saved) {
    state.panes[pane.index].ticker = merged;
    persist();
  }
  if (hadHint || merged !== saved) refresh();
}

function readAllTickers() {
  return Promise.all(panes.filter(Boolean).map(readTicker));
}

function createPane(index) {
  const paneView = new WebContentsView({
    webPreferences: {
      partition: PARTITION,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  // close() 之后 view.webContents 会变成 undefined，所以保存 wc 引用。
  const wc = paneView.webContents;
  const pane = {
    index,
    view: paneView,
    wc,
    status: 'loading',
    hint: null,
    baseline: null,
    busy: false,
    pending: null,
    loadTimer: null,
    loadGeneration: 0,
    restoreStarted: false,
    restoreDone: false,
  };
  win.contentView.addChildView(paneView);
  guardNavigation(wc);
  wc.on('dom-ready', () => {
    if (TOOLBAR_CSS && classifyUrl(wc.getURL()) === 'site') wc.insertCSS(TOOLBAR_CSS).catch(() => {});
  });
  wc.on('did-navigate', () => {
    // 不是壳发起的整页跳转（重新登录、官网自己刷新）：页面可能回到官网默认 ticker，不能当作用户的选择。
    if (panes[index] === pane && pane.restoreDone && state.panes[index].ticker) {
      pane.hint = '请手动选择';
      pane.baseline = null;
      refresh();
    }
  });
  wc.on('did-start-loading', () => {
    if (panes[index] === pane) setStatus(pane, 'loading');
  });
  wc.on('did-fail-load', (_event, errorCode, _description, _url, isMainFrame) => {
    if (panes[index] === pane && isMainFrameLoadFailure(errorCode, isMainFrame)) setStatus(pane, 'failed');
  });
  wc.on('did-finish-load', () => {
    if (panes[index] !== pane) return;
    wc.setZoomFactor(zoom);
    if (pane.status !== 'failed') setStatus(pane, 'ready');
    restoreTicker(pane);
  });
  wc.on('render-process-gone', (_event, details) => {
    if (panes[index] === pane && details.reason !== 'clean-exit') setStatus(pane, 'crashed');
  });
  if (process.env.NW_DEVTOOLS === '1' && index === 0) wc.openDevTools({ mode: 'detach' });
  if (process.env.NW_CRASH_PANE === String(index + 1)) {
    wc.once('did-finish-load', () => setTimeout(() => wc.forcefullyCrashRenderer(), 2000));
  }
  panes[index] = pane;
  scheduleLoad(pane);
}

function destroyPane(index) {
  const pane = panes[index];
  panes[index] = null;
  win.contentView.removeChildView(pane.view);
  if (!pane.wc.isDestroyed()) pane.wc.close();
}

// 让实际存在的窗格和当前模式一致：缺的创建，多的销毁。
function syncPanes() {
  for (let index = 0; index < MAX_PANES; index += 1) {
    if (index < view.mode && !panes[index]) createPane(index);
    if (index >= view.mode && panes[index]) destroyPane(index);
  }
}

function refresh() {
  if (!win || win.isDestroyed()) return;
  const { width, height } = win.getContentBounds();
  const fitted = fitView(view, width);
  if (fitted !== view) {
    view = fitted;
    syncPanes();
  }
  shellView.setBounds({ x: 0, y: 0, width, height });
  const rects = computeLayout(view, { width, height });
  for (const rect of rects) {
    const pane = panes[rect.index];
    pane.view.setVisible(rect.visible);
    pane.view.setBounds(rect.page);
  }
  shellView.webContents.send('shell:render', {
    view,
    zoom,
    modeEnabled: { 6: modeFits(6, width), 4: modeFits(4, width) },
    panes: rects.map((rect) => ({
      index: rect.index,
      visible: rect.visible,
      handle: rect.handle,
      status: panes[rect.index].status,
      hint: panes[rect.index].hint,
      busy: panes[rect.index].busy,
      ticker: state.panes[rect.index].ticker,
    })),
  });
}

function setMode(mode) {
  const { width } = win.getContentBounds();
  if ((mode !== 4 && mode !== 6) || !modeFits(mode, width)) return;
  view = { mode, focus: null };
  // 只有用户的选择才写入保存的模式。窗口变窄造成的自动降级不写入。
  state.mode = mode;
  persist();
  syncPanes();
  refresh();
}

function toggleFocus(index) {
  if (!Number.isInteger(index) || !panes[index]) return;
  view = { mode: view.mode, focus: view.focus === index ? null : index };
  // 窄窗口下 refresh 里的 fitView 可能会重新进入单格放大，这是预期行为。
  refresh();
}

function setZoom(direction) {
  if (direction !== 1 && direction !== -1) return;
  zoom = stepZoom(zoom, direction);
  state.zoom = zoom;
  persist();
  // 同源页面的缩放由 Chromium 联动，所以这里是全局缩放。
  for (const pane of panes) if (pane && !pane.wc.isDestroyed()) pane.wc.setZoomFactor(zoom);
  refresh();
}

function saveWindowBounds() {
  clearTimeout(boundsTimer);
  if (!win || win.isDestroyed()) return;
  state.bounds = win.getNormalBounds();
  persist();
}

function scheduleSaveWindowBounds() {
  clearTimeout(boundsTimer);
  boundsTimer = setTimeout(saveWindowBounds, BOUNDS_SAVE_DELAY_MS);
}

function createWindow() {
  const workAreas = screen.getAllDisplays().map((display) => display.workArea);
  const bounds = restorableBounds(state.bounds, workAreas) || { width: 2560, height: 1400 };
  win = new BaseWindow({ ...bounds, title: 'Nightwatch Desk', backgroundColor: '#0b0e11' });
  shellView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'shell-preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.contentView.addChildView(shellView);
  shellView.webContents.on('did-finish-load', refresh);
  shellView.webContents.loadFile(path.join(__dirname, 'shell.html'));
  view = fitView({ mode: state.mode, focus: null }, win.getContentBounds().width);
  zoom = state.zoom;
  syncPanes();
  win.on('resize', refresh);
  win.on('resize', scheduleSaveWindowBounds);
  win.on('move', scheduleSaveWindowBounds);
  if (adapterEnabled()) setInterval(readAllTickers, TICKER_POLL_MS);
  win.on('close', (event) => {
    if (!closing) saveWindowBounds();
    if (closing || !adapterEnabled()) return;
    event.preventDefault();
    closing = true;
    const timeout = new Promise((resolve) => setTimeout(resolve, CLOSE_READ_TIMEOUT_MS));
    Promise.race([readAllTickers(), timeout]).finally(() => win.destroy());
  });
  win.on('closed', () => {
    for (const pane of panes) if (pane && !pane.wc.isDestroyed()) pane.wc.close();
    if (!shellView.webContents.isDestroyed()) shellView.webContents.close();
    app.quit();
  });
  refresh();
}

function onShell(channel, handler) {
  ipcMain.on(channel, (event, payload) => {
    if (event.sender === shellView.webContents) handler(payload);
  });
}

onShell('shell:reload-all', () => {
  nextLoadAt = 0;
  for (const pane of panes) if (pane) scheduleLoad(pane);
  refresh();
});
onShell('shell:reload-pane', (index) => {
  if (Number.isInteger(index) && panes[index]) {
    scheduleLoad(panes[index]);
    refresh();
  }
});
onShell('shell:set-mode', setMode);
onShell('shell:toggle-focus', toggleFocus);
onShell('shell:zoom', setZoom);
onShell('shell:set-ticker', (payload) => {
  const pane = panes[payload?.index];
  if (!pane) return;
  const ticker = tickerFromInput(payload.text);
  if (!ticker) {
    pane.hint = '代码无效';
    refresh();
    return;
  }
  if (!pane.restoreStarted) {
    // 页面还没加载好：记下这个选择，加载完成后由恢复流程选中它。
    pane.hint = null;
    state.panes[pane.index].ticker = ticker;
    persist();
    refresh();
    return;
  }
  switchTicker(pane, ticker);
});

// 同一账号只开一个 App：第二个实例会让连接数翻倍，也会和第一个抢着写 layout.json。
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.whenReady().then(() => {
    stateFile = path.join(app.getPath('userData'), 'layout.json');
    state = loadState(stateFile);
    configureSession();
    createWindow();
  });
}
