'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { modeFits, fitView, computeLayout, TOOLBAR_HEIGHT, HANDLE_HEIGHT } = require('../src/layout');

test('modeFits uses the 320pt floor exactly', () => {
  assert.equal(modeFits(6, 1920), true);
  assert.equal(modeFits(6, 1919), false);
  assert.equal(modeFits(4, 1280), true);
  assert.equal(modeFits(4, 1279), false);
});

test('six panes still fit the 2007pt laptop work area the user accepted', () => {
  const view = { mode: 6, focus: null };
  assert.equal(fitView(view, 2007), view);
});

test('fitView keeps a mode that fits and returns the same object', () => {
  const view = { mode: 6, focus: null };
  assert.equal(fitView(view, 2560), view);
});

test('fitView drops from 6 to 4 on a laptop width', () => {
  assert.deepEqual(fitView({ mode: 6, focus: null }, 1728), { mode: 4, focus: null });
});

test('fitView falls back to focusing pane 0 when 4 does not fit', () => {
  assert.deepEqual(fitView({ mode: 6, focus: null }, 1200), { mode: 4, focus: 0 });
  assert.deepEqual(fitView({ mode: 4, focus: null }, 1200), { mode: 4, focus: 0 });
});

test('fitView does not switch back up when the window widens', () => {
  assert.deepEqual(fitView({ mode: 4, focus: null }, 2560), { mode: 4, focus: null });
  assert.deepEqual(fitView({ mode: 4, focus: 0 }, 2560), { mode: 4, focus: 0 });
});

test('fitView leaves an existing focus alone at any width', () => {
  const view = { mode: 6, focus: 2 };
  assert.equal(fitView(view, 1000), view);
});

test('computeLayout splits 2560 into six panes and gives the remainder to the last', () => {
  const panes = computeLayout({ mode: 6, focus: null }, { width: 2560, height: 1400 });
  assert.deepEqual(panes.map((p) => p.page.width), [426, 426, 426, 426, 426, 430]);
  assert.deepEqual(panes.map((p) => p.page.x), [0, 426, 852, 1278, 1704, 2130]);
  assert.ok(panes.every((p) => p.visible));
});

test('computeLayout stacks toolbar, handle and page vertically', () => {
  const [first] = computeLayout({ mode: 4, focus: null }, { width: 2560, height: 1400 });
  assert.deepEqual(first.handle, { x: 0, y: TOOLBAR_HEIGHT, width: 640, height: HANDLE_HEIGHT });
  assert.deepEqual(first.page, {
    x: 0,
    y: TOOLBAR_HEIGHT + HANDLE_HEIGHT,
    width: 640,
    height: 1400 - TOOLBAR_HEIGHT - HANDLE_HEIGHT,
  });
});

test('computeLayout gives the focused pane the full width and hides the others', () => {
  const panes = computeLayout({ mode: 6, focus: 2 }, { width: 2560, height: 1400 });
  assert.equal(panes.length, 6);
  assert.deepEqual(panes.map((p) => p.visible), [false, false, true, false, false, false]);
  assert.equal(panes[2].page.x, 0);
  assert.equal(panes[2].page.width, 2560);
});

test('computeLayout never returns a negative page height', () => {
  const [first] = computeLayout({ mode: 4, focus: null }, { width: 1600, height: 30 });
  assert.equal(first.page.height, 0);
});

const { stepZoom, ZOOM_MIN, ZOOM_MAX } = require('../src/layout');

test('stepZoom moves in 10 percent steps without float drift', () => {
  assert.equal(stepZoom(1, 1), 1.1);
  assert.equal(stepZoom(1, -1), 0.9);
  assert.equal(stepZoom(0.7, 1), 0.8);
});

test('stepZoom stops at the limits', () => {
  assert.equal(stepZoom(ZOOM_MAX, 1), ZOOM_MAX);
  assert.equal(stepZoom(ZOOM_MIN, -1), ZOOM_MIN);
});
