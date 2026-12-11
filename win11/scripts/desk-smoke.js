'use strict';
// 端到端冒烟测试：隐藏窗口运行真实 main.js + 本地测试页，用独立的临时数据目录，不访问官网。
// 运行：npx electron scripts/desk-smoke.js （约 1 分钟）
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BaseWindow, webContents } = require('electron');

const SECOND = process.argv.includes('--second');
const dataDir = SECOND
  ? process.env.NW_SMOKE_DATA
  : fs.mkdtempSync(path.join(os.tmpdir(), 'nw-desk-smoke-'));
const layoutFile = path.join(dataDir, 'layout.json');
const fixture = path.join(__dirname, '../test/fixture/ticker-picker.html');
process.env.NW_HEATMAP_URL = `file://${fixture}?remember`;
app.setPath('userData', dataDir);
// 主屏工作区内、宽度够 4 格的一个位置。
const SAVED_BOUNDS = { x: 120, y: 90, width: 1400, height: 900 };

if (!SECOND) {
  const tickers = ['AMD', 'NVDA', 'TSLA', 'MU', null, null];
  fs.writeFileSync(layoutFile, JSON.stringify({ version: 1, mode: 4, zoom: 1, bounds: SAVED_BOUNDS, panes: tickers.map((ticker) => ({ ticker })) }));
}

require('../src/main');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const POLL_MS = 6000;
const CHECK_TIMEOUT_MS = 40000;
const shellWc = () => webContents.getAllWebContents().find((wc) => wc.getURL().endsWith('shell.html'));
const paneWcs = () => webContents.getAllWebContents()
  .filter((wc) => wc !== shellWc() && !wc.isDestroyed())
  .sort((a, b) => a.id - b.id);
const inShell = (code) => shellWc().executeJavaScriptInIsolatedWorld(1002, [{ code }], true);
const pages = () => Promise.all(paneWcs().map((wc) => wc.executeJavaScriptInIsolatedWorld(1002, [{
  code: "(document.querySelector('.tick-btn')?.textContent || '').replace('▾', '')",
}])));
const saved = () => JSON.parse(fs.readFileSync(layoutFile, 'utf8')).panes.slice(0, 4).map((pane) => pane.ticker);
const enter = (index, text) => inShell(`(() => {
  const input = document.querySelectorAll('.handle')[${index}].querySelector('input');
  input.focus();
  input.value = ${JSON.stringify(text)};
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return 1;
})()`);
const warnOf = (index) => inShell(`document.querySelectorAll('.handle')[${index}].querySelector('.warn').textContent`);
const clickReloadAll = () => inShell("[...document.querySelectorAll('button')].find((b) => b.textContent === '全部重载').click(); 1");
const waitForShell = async () => {
  while (!shellWc() || shellWc().isLoading() || !(await inShell("document.querySelectorAll('.handle').length"))) await sleep(50);
};

const failures = [];
async function check(name, body) {
  try {
    await Promise.race([
      body(),
      sleep(CHECK_TIMEOUT_MS).then(() => {
        throw new Error('timed out');
      }),
    ]);
    console.log(`ok   - ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL - ${name}\n       ${String(error.message).split('\n').slice(0, 6).join(' ')}`);
  }
}

async function run() {
  await waitForShell();

  await check('the toolbar drags the window but its buttons stay clickable', async () => {
    const regions = await inShell(`({
      toolbar: getComputedStyle(document.getElementById('toolbar')).webkitAppRegion,
      button: getComputedStyle(document.querySelector('#controls button')).webkitAppRegion,
      handle: getComputedStyle(document.querySelector('.handle')).webkitAppRegion,
    })`);
    assert.deepEqual(regions, { toolbar: 'drag', button: 'no-drag', handle: 'none' });
  });

  await check('the window opens where it was saved and saves where it moves to', async () => {
    const window = BaseWindow.getAllWindows()[0];
    assert.deepEqual(window.getBounds(), SAVED_BOUNDS);
    const moved = { ...SAVED_BOUNDS, x: SAVED_BOUNDS.x + 40, y: SAVED_BOUNDS.y + 30 };
    window.setBounds(moved);
    await sleep(1500);
    assert.deepEqual(JSON.parse(fs.readFileSync(layoutFile, 'utf8')).bounds, moved);
  });

  await check('a ticker typed before its pane loads wins over the saved one', async () => {
    await enter(2, 'nvda');
    await sleep(8000);
    assert.deepEqual(await pages(), ['AMD', 'NVDA', 'NVDA', 'MU']);
    assert.deepEqual(saved(), ['AMD', 'NVDA', 'NVDA', 'MU']);
  });

  await check('typing in the input survives the ticker poll', async () => {
    await inShell(`(() => {
      const input = document.querySelectorAll('.handle')[0].querySelector('input');
      input.focus();
      input.value = 'NV';
      return 1;
    })()`);
    await sleep(POLL_MS);
    const after = await inShell(`(() => {
      const input = document.querySelectorAll('.handle')[0].querySelector('input');
      return { value: input.value, focused: document.activeElement === input };
    })()`);
    await inShell('document.activeElement.blur(); 1');
    assert.deepEqual(after, { value: 'NV', focused: true });
  });

  await check('clicking the input clears it, and leaving it empty brings the ticker back', async () => {
    const after = await inShell(`(() => {
      const input = document.querySelectorAll('.handle')[0].querySelector('input');
      input.focus();
      input.dispatchEvent(new FocusEvent('focus'));
      const cleared = input.value;
      input.dispatchEvent(new MouseEvent('mouseleave'));
      return { cleared, restored: input.value, focused: document.activeElement === input };
    })()`);
    assert.deepEqual(after, { cleared: '', restored: 'AMD', focused: false });
  });

  await check('moving the mouse away keeps text the user has typed', async () => {
    const after = await inShell(`(() => {
      const input = document.querySelectorAll('.handle')[0].querySelector('input');
      input.focus();
      input.dispatchEvent(new FocusEvent('focus'));
      input.value = 'NV';
      input.dispatchEvent(new MouseEvent('mouseleave'));
      const result = { value: input.value, focused: document.activeElement === input };
      input.blur();
      return result;
    })()`);
    assert.deepEqual(after, { value: 'NV', focused: true });
  });

  await check('pressing Enter on an empty input just cancels', async () => {
    await enter(0, '');
    await sleep(300);
    assert.equal(await warnOf(0), '');
    assert.equal(await inShell("document.querySelectorAll('.handle')[0].querySelector('input').value"), 'AMD');
    assert.equal(saved()[0], 'AMD');
  });

  await check('clicking reload-all twice keeps every saved ticker', async () => {
    await clickReloadAll();
    await sleep(500);
    await clickReloadAll();
    await sleep(8000 + POLL_MS);
    assert.deepEqual(saved(), ['AMD', 'NVDA', 'NVDA', 'MU']);
    assert.deepEqual(await pages(), ['AMD', 'NVDA', 'NVDA', 'MU']);
  });

  await check('a reload the app did not start does not overwrite the saved ticker', async () => {
    paneWcs()[0].reload();
    await sleep(1000 + POLL_MS);
    assert.equal(saved()[0], 'AMD');
    assert.equal(await warnOf(0), '请手动选择');
  });

  await check('a pick in the page after that reload is saved and clears the hint', async () => {
    await paneWcs()[0].executeJavaScriptInIsolatedWorld(1002, [{
      code: "document.querySelector('.tick-btn').textContent = 'TSLA▾'; 1",
    }]);
    await sleep(POLL_MS);
    assert.equal(saved()[0], 'TSLA');
    assert.equal(await warnOf(0), '');
  });

  await check('a second instance exits at once and leaves the first running', async () => {
    const second = spawn(process.execPath, [__filename, '--second'], {
      env: { ...process.env, NW_SMOKE_DATA: dataDir },
      stdio: 'ignore',
    });
    const exited = await Promise.race([
      new Promise((resolve) => second.on('exit', () => resolve(true))),
      sleep(6000).then(() => false),
    ]);
    if (!exited) second.kill();
    assert.equal(exited, true);
    assert.equal(paneWcs().length, 4);
  });
}

app.whenReady().then(() => {
  setTimeout(() => BaseWindow.getAllWindows()[0]?.hide(), 50);
  if (SECOND) return;
  run().catch((error) => {
    failures.push(`crashed: ${error}`);
  }).finally(() => {
    console.log(failures.length ? `desk smoke: FAIL (${failures.length})` : 'desk smoke: PASS');
    try {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // 退出时 Chromium 可能还在写临时目录，留在系统临时目录里即可。
    }
    app.exit(failures.length ? 1 : 0);
  });
});
