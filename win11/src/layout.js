'use strict';

const MIN_PANE_WIDTH = 320;
const TOOLBAR_HEIGHT = 40;
const HANDLE_HEIGHT = 28;

function modeFits(mode, width) {
  return Math.floor(width / mode) >= MIN_PANE_WIDTH;
}

function fitView(view, width) {
  if (view.focus !== null) return view;
  if (modeFits(view.mode, width)) return view;
  if (modeFits(4, width)) return { mode: 4, focus: null };
  return { mode: 4, focus: 0 };
}

function computeLayout(view, size) {
  const pageY = TOOLBAR_HEIGHT + HANDLE_HEIGHT;
  const pageHeight = Math.max(0, size.height - pageY);
  const baseWidth = Math.floor(size.width / view.mode);
  const panes = [];
  for (let index = 0; index < view.mode; index += 1) {
    const focused = view.focus === index;
    const visible = view.focus === null || focused;
    const isLast = index === view.mode - 1;
    const x = view.focus === null ? index * baseWidth : 0;
    let width = baseWidth;
    if (focused) width = size.width;
    else if (view.focus === null && isLast) width = size.width - index * baseWidth;
    panes.push({
      index,
      visible,
      handle: { x, y: TOOLBAR_HEIGHT, width, height: HANDLE_HEIGHT },
      page: { x, y: pageY, width, height: pageHeight },
    });
  }
  return panes;
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.5;

function stepZoom(current, direction) {
  const next = Math.round((current + direction * 0.1) * 100) / 100;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
}

module.exports = {
  MIN_PANE_WIDTH,
  TOOLBAR_HEIGHT,
  HANDLE_HEIGHT,
  ZOOM_MIN,
  ZOOM_MAX,
  modeFits,
  fitView,
  computeLayout,
  stepZoom,
};
