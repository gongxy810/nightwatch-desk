'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { ZOOM_MIN, ZOOM_MAX } = require('./layout');

const PANE_COUNT = 6;
const TICKER_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;
const MIN_GRAB_WIDTH = 100;
const GRAB_HEIGHT = 40;

function isValidTicker(value) {
  return typeof value === 'string' && TICKER_PATTERN.test(value);
}

function isValidBounds(bounds) {
  return bounds !== null && typeof bounds === 'object'
    && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isInteger)
    && bounds.width > 0 && bounds.height > 0;
}

// 只有窗口顶部还能在某块屏幕上抓到时才恢复；外接屏拔掉后回到默认位置，不会开在屏幕外。
function restorableBounds(bounds, workAreas) {
  if (!isValidBounds(bounds)) return null;
  const reachable = workAreas.some((area) => {
    const overlap = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
    return overlap >= MIN_GRAB_WIDTH && bounds.y >= area.y && bounds.y + GRAB_HEIGHT <= area.y + area.height;
  });
  return reachable ? bounds : null;
}

function defaultState() {
  return {
    version: 1,
    mode: 6,
    zoom: 1,
    panes: Array.from({ length: PANE_COUNT }, () => ({ ticker: null })),
  };
}

function sanitizeState(raw) {
  const state = defaultState();
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) return state;
  if (raw.mode === 4 || raw.mode === 6) state.mode = raw.mode;
  if (isValidBounds(raw.bounds)) state.bounds = raw.bounds;
  if (Number.isFinite(raw.zoom) && raw.zoom >= ZOOM_MIN && raw.zoom <= ZOOM_MAX) state.zoom = raw.zoom;
  if (Array.isArray(raw.panes)) {
    for (let index = 0; index < PANE_COUNT; index += 1) {
      const ticker = raw.panes[index]?.ticker;
      if (isValidTicker(ticker)) state.panes[index].ticker = ticker;
    }
  }
  return state;
}

function loadState(file) {
  try {
    return sanitizeState(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return defaultState();
  }
}

function saveState(file, state) {
  const temp = `${file}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temp, JSON.stringify(state, null, 2));
    fs.renameSync(temp, file);
    return true;
  } catch {
    return false;
  }
}

function mergeTicker(saved, read) {
  return isValidTicker(read) ? read : saved;
}

function tickerFromInput(text) {
  if (typeof text !== 'string') return null;
  const ticker = text.trim().toUpperCase();
  return isValidTicker(ticker) ? ticker : null;
}

module.exports = { defaultState, sanitizeState, loadState, saveState, isValidTicker, mergeTicker, tickerFromInput, restorableBounds };
