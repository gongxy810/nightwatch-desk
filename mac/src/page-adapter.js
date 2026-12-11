'use strict';
const { isValidTicker } = require('./state');

// 只改显示的样式。隐藏标题 “Dealer GEX HEATMAP”，窄窗格里才放得下 ticker 和涨跌幅（2026-11-09 在真实页面上确认）。
// 所有滚动条也隐藏，触控板和滚轮照常能滚动。
const TOOLBAR_CSS = [
  '.dhm-brand { display: none !important; }',
  '* { scrollbar-width: none !important; }',
  '::-webkit-scrollbar { display: none !important; }',
].join('\n');

const ADAPTER_WORLD_ID = 1001;

// 官网 ticker 控件，2026-11-06 在真实页面上确认。官网改版时只需要改这里。
// 任意一项为空时，ticker 切换和恢复都会关闭。
const SELECTORS = {
  trigger: 'button.tick-btn',
  input: 'input[placeholder="搜索代码…"]',
  option: '.tick-sym-list',
};

function adapterEnabled(selectors = SELECTORS) {
  return Boolean(selectors.trigger && selectors.input && selectors.option);
}

function parseTicker(text) {
  if (typeof text !== 'string') return null;
  const match = text.trim().match(/^[A-Z][A-Z0-9.-]{0,9}(?![a-z])/);
  return match ? match[0] : null;
}

function failureHint(result, ticker) {
  if (result && result.ok) return null;
  if (result && result.reason === 'no-option') return `找不到 ${ticker}`;
  return '切换失败';
}

function buildReadTickerScript(selectors = SELECTORS) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selectors.trigger)});
    return el ? el.textContent : null;
  })()`;
}

function buildSelectTickerScript(ticker, selectors = SELECTORS) {
  if (!isValidTicker(ticker)) throw new Error('invalid ticker');
  return `(async () => {
    const TICKER = ${JSON.stringify(ticker)};
    const S = ${JSON.stringify(selectors)};
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const waitFor = async (find, ms) => {
      const end = Date.now() + ms;
      for (;;) {
        const found = find();
        if (found) return found;
        if (Date.now() > end) return null;
        await sleep(100);
      }
    };
    const press = (el) => {
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      }
    };
    const symbolOf = (el) => ((el.textContent || '').trim().match(/^[A-Z][A-Z0-9.-]*/) || [''])[0];
    const closeMenu = () => {
      const current = document.querySelector(S.trigger);
      if (current && current.getAttribute('aria-expanded') === 'true') press(current);
    };
    const trigger = await waitFor(() => document.querySelector(S.trigger), 15000);
    if (!trigger) return { ok: false, reason: 'no-trigger' };
    if (symbolOf(trigger) === TICKER) return { ok: true };
    if (trigger.getAttribute('aria-expanded') !== 'true') press(trigger);
    const input = await waitFor(() => document.querySelector(S.input), 3000);
    if (!input) return { ok: false, reason: 'no-input' };
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, TICKER);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const option = await waitFor(
      () => [...document.querySelectorAll(S.option)].find((el) => symbolOf(el) === TICKER),
      5000,
    );
    if (!option) {
      closeMenu();
      return { ok: false, reason: 'no-option' };
    }
    press(option);
    const done = await waitFor(() => {
      const current = document.querySelector(S.trigger);
      return current && symbolOf(current) === TICKER;
    }, 5000);
    if (!done) closeMenu();
    return done ? { ok: true } : { ok: false, reason: 'not-applied' };
  })()`;
}

module.exports = {
  TOOLBAR_CSS,
  ADAPTER_WORLD_ID,
  SELECTORS,
  adapterEnabled,
  parseTicker,
  failureHint,
  buildReadTickerScript,
  buildSelectTickerScript,
};
