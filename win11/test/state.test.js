'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { defaultState, sanitizeState, loadState, saveState, isValidTicker, mergeTicker, tickerFromInput, restorableBounds } = require('../src/state');

function tempFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nw-desk-')), 'nested', 'layout.json');
}

test('defaultState has six empty panes', () => {
  const state = defaultState();
  assert.equal(state.version, 1);
  assert.equal(state.mode, 6);
  assert.equal(state.zoom, 1);
  assert.equal(state.panes.length, 6);
  assert.ok(state.panes.every((pane) => pane.ticker === null));
});

test('sanitizeState keeps valid values', () => {
  const panes = ['AMD', 'BRK.B', null, null, null, null].map((ticker) => ({ ticker }));
  const state = sanitizeState({ version: 1, mode: 4, zoom: 0.8, panes });
  assert.deepEqual(state, { version: 1, mode: 4, zoom: 0.8, panes });
});

test('sanitizeState rejects a wrong version and non-objects', () => {
  assert.deepEqual(sanitizeState({ version: 2, mode: 4 }), defaultState());
  assert.deepEqual(sanitizeState(null), defaultState());
  assert.deepEqual(sanitizeState('x'), defaultState());
  assert.deepEqual(sanitizeState([]), defaultState());
});

test('sanitizeState repairs bad fields one by one', () => {
  const state = sanitizeState({
    version: 1,
    mode: 5,
    zoom: 'big',
    panes: [{ ticker: '<script>' }, { ticker: 42 }, 'nope', { ticker: 'NVDA' }],
  });
  assert.equal(state.mode, 6);
  assert.equal(state.zoom, 1);
  assert.equal(state.panes.length, 6);
  assert.deepEqual(state.panes.map((pane) => pane.ticker), [null, null, null, 'NVDA', null, null]);
});

test('sanitizeState rejects out-of-range zoom and trims extra panes', () => {
  assert.equal(sanitizeState({ version: 1, zoom: 9 }).zoom, 1);
  assert.equal(sanitizeState({ version: 1, zoom: 0.1 }).zoom, 1);
  const panes = new Array(9).fill({ ticker: 'AMD' });
  assert.equal(sanitizeState({ version: 1, panes }).panes.length, 6);
});

test('loadState returns defaults when the file is missing or corrupt', () => {
  const file = tempFile();
  assert.deepEqual(loadState(file), defaultState());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{ not json');
  assert.deepEqual(loadState(file), defaultState());
});

test('saveState round-trips and leaves no temp file', () => {
  const file = tempFile();
  const state = defaultState();
  state.mode = 4;
  state.panes[2].ticker = 'TSLA';
  assert.equal(saveState(file, state), true);
  assert.deepEqual(loadState(file), state);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['layout.json']);
});

test('saveState reports failure instead of throwing', () => {
  const blocker = tempFile();
  fs.mkdirSync(path.dirname(blocker), { recursive: true });
  fs.writeFileSync(blocker, 'file');
  assert.equal(saveState(path.join(blocker, 'layout.json'), defaultState()), false);
});

test('isValidTicker accepts symbols and rejects everything else', () => {
  for (const good of ['A', 'AMD', 'BRK.B', 'BF-B']) assert.equal(isValidTicker(good), true);
  for (const bad of ['', 'amd', 'AMD ', '<x>', 'TOOLONGTICKER', 42, null]) assert.equal(isValidTicker(bad), false);
});

test('mergeTicker keeps the saved ticker when nothing valid was read', () => {
  assert.equal(mergeTicker('AMD', null), 'AMD');
  assert.equal(mergeTicker('AMD', 'not valid'), 'AMD');
  assert.equal(mergeTicker(null, null), null);
  assert.equal(mergeTicker('AMD', 'NVDA'), 'NVDA');
});

test('tickerFromInput normalizes what the user typed', () => {
  assert.equal(tickerFromInput('amd'), 'AMD');
  assert.equal(tickerFromInput('  brk.b '), 'BRK.B');
});

test('tickerFromInput rejects text that cannot be a ticker', () => {
  for (const bad of ['', '   ', 'a b', '<x>', 'waytoolongticker', 42, null]) assert.equal(tickerFromInput(bad), null);
});

const LAPTOP = { x: 48, y: 39, width: 2008, height: 1290 };
const DELL = { x: -370, y: -1410, width: 2560, height: 1410 };

test('sanitizeState keeps saved window bounds, including negative positions', () => {
  assert.deepEqual(sanitizeState({ version: 1, bounds: DELL }).bounds, DELL);
});

test('sanitizeState drops malformed window bounds and keeps the rest', () => {
  for (const bounds of [null, 'x', { x: 0, y: 0, width: 0, height: 900 }, { x: 0, y: 0, width: 1200 }, { x: NaN, y: 0, width: 1200, height: 900 }]) {
    const state = sanitizeState({ version: 1, mode: 4, bounds });
    assert.equal('bounds' in state, false);
    assert.equal(state.mode, 4);
  }
});

test('restorableBounds keeps a window on a screen that is still connected', () => {
  const bounds = { x: -350, y: -1390, width: 1200, height: 800 };
  assert.deepEqual(restorableBounds(bounds, [LAPTOP, DELL]), bounds);
});

test('restorableBounds refuses a window whose screen was unplugged', () => {
  assert.equal(restorableBounds({ x: -350, y: -1390, width: 1200, height: 800 }, [LAPTOP]), null);
});

test('restorableBounds refuses a window whose top edge cannot be reached', () => {
  assert.equal(restorableBounds({ x: 2050, y: 100, width: 1200, height: 800 }, [LAPTOP]), null);
  assert.equal(restorableBounds({ x: 100, y: 1325, width: 1200, height: 800 }, [LAPTOP]), null);
});

test('restorableBounds returns null when nothing was saved', () => {
  assert.equal(restorableBounds(undefined, [LAPTOP]), null);
});
