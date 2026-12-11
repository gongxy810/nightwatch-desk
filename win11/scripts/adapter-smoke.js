'use strict';
// 在本地测试页上跑完整的选择流程：npx electron scripts/adapter-smoke.js
const path = require('node:path');
const assert = require('node:assert/strict');
const { app, BaseWindow, WebContentsView } = require('electron');
const { ADAPTER_WORLD_ID, TOOLBAR_CSS, parseTicker, buildReadTickerScript, buildSelectTickerScript } = require('../src/page-adapter');

app.whenReady().then(async () => {
  let code = 0;
  const win = new BaseWindow({ width: 600, height: 400, show: false });
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } });
  win.contentView.addChildView(view);
  const run = (script) => view.webContents.executeJavaScriptInIsolatedWorld(ADAPTER_WORLD_ID, [{ code: script }], true);
  const menuOpen = () => run("document.querySelector('.tick-btn').getAttribute('aria-expanded')");
  try {
    await view.webContents.loadFile(path.join(__dirname, '../test/fixture/ticker-picker.html'));
    assert.equal(parseTicker(await run(buildReadTickerScript())), 'AMD');
    assert.deepEqual(await run(buildSelectTickerScript('NVDA')), { ok: true });
    assert.equal(parseTicker(await run(buildReadTickerScript())), 'NVDA');
    assert.equal(await menuOpen(), 'false');
    assert.deepEqual(await run(buildSelectTickerScript('NVDA')), { ok: true });
    assert.deepEqual(await run(buildSelectTickerScript('ZZZ')), { ok: false, reason: 'no-option' });
    assert.equal(await menuOpen(), 'false', 'a failed switch must close the menu');
    assert.equal(parseTicker(await run(buildReadTickerScript())), 'NVDA');

    await view.webContents.loadFile(path.join(__dirname, '../test/fixture/scrollbars.html'));
    const gutters = "(() => { const b = document.getElementById('box'); return [b.offsetWidth - b.clientWidth, b.offsetHeight - b.clientHeight]; })()";
    assert.deepEqual(await run(gutters), [10, 10], 'the fixture must start with visible scrollbars');
    await view.webContents.insertCSS(TOOLBAR_CSS);
    assert.deepEqual(await run(gutters), [0, 0], 'scrollbars must be hidden');
    assert.equal(await run("(() => { const b = document.getElementById('box'); b.scrollTop = 200; b.scrollLeft = 300; return b.scrollTop + b.scrollLeft; })()"), 500, 'hidden scrollbars must still scroll');
    console.log('adapter smoke: PASS');
  } catch (error) {
    console.error('adapter smoke: FAIL', error);
    code = 1;
  }
  win.destroy();
  app.exit(code);
});
