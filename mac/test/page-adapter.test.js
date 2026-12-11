'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SELECTORS,
  TOOLBAR_CSS,
  adapterEnabled,
  parseTicker,
  failureHint,
  buildReadTickerScript,
  buildSelectTickerScript,
} = require('../src/page-adapter');

test('TOOLBAR_CSS hides the page title, so the price change fits in a narrow pane', () => {
  assert.match(TOOLBAR_CSS, /\.dhm-brand\s*\{\s*display:\s*none\s*!important;?\s*\}/);
});

test('TOOLBAR_CSS hides every scrollbar', () => {
  assert.match(TOOLBAR_CSS, /\*\s*\{\s*scrollbar-width:\s*none\s*!important;?\s*\}/);
  assert.match(TOOLBAR_CSS, /::-webkit-scrollbar\s*\{\s*display:\s*none\s*!important;?\s*\}/);
});

test('parseTicker takes the leading symbol from the control text', () => {
  assert.equal(parseTicker('AMD'), 'AMD');
  assert.equal(parseTicker('MU▾'), 'MU');
  assert.equal(parseTicker('  AMD · '), 'AMD');
  assert.equal(parseTicker('BRK.B ▾'), 'BRK.B');
});

test('parseTicker rejects anything that is not a symbol', () => {
  assert.equal(parseTicker('Dealer GEX'), null);
  assert.equal(parseTicker('amd'), null);
  assert.equal(parseTicker(''), null);
  assert.equal(parseTicker(null), null);
  assert.equal(parseTicker(42), null);
});

test('adapterEnabled needs every selector', () => {
  assert.equal(adapterEnabled(SELECTORS), true);
  assert.equal(adapterEnabled({ ...SELECTORS, option: '' }), false);
});

test('failureHint names the ticker the site does not have', () => {
  assert.equal(failureHint({ ok: false, reason: 'no-option' }, 'ZZZ'), '找不到 ZZZ');
});

test('failureHint explains other failures and stays silent on success', () => {
  assert.equal(failureHint({ ok: false, reason: 'no-trigger' }, 'AMD'), '切换失败');
  assert.equal(failureHint(null, 'AMD'), '切换失败');
  assert.equal(failureHint({ ok: true }, 'AMD'), null);
});

test('buildSelectTickerScript refuses an invalid ticker', () => {
  assert.throws(() => buildSelectTickerScript('"; alert(1); "'), /invalid ticker/);
});

test('generated scripts embed the ticker and selectors as JSON', () => {
  const script = buildSelectTickerScript('AMD');
  assert.ok(script.includes('"AMD"'));
  assert.ok(script.includes(JSON.stringify(SELECTORS.trigger)));
  assert.ok(buildReadTickerScript().includes(JSON.stringify(SELECTORS.trigger)));
});
