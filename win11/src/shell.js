'use strict';
const controls = document.getElementById('controls');
const handles = document.getElementById('handles');

function button(label, onClick) {
  const el = document.createElement('button');
  el.textContent = label;
  el.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return el;
}

const STATUS_TEXT = { failed: '加载失败', crashed: '已崩溃' };

function renderControls(snapshot) {
  const mode6 = button('6 格 · 本周优先', () => window.desk.send('shell:set-mode', 6));
  const mode4 = button('4 格 · 看到 2 周', () => window.desk.send('shell:set-mode', 4));
  mode6.disabled = !snapshot.modeEnabled[6];
  mode4.disabled = !snapshot.modeEnabled[4];
  const grid = snapshot.view.focus === null;
  mode6.setAttribute('aria-pressed', String(grid && snapshot.view.mode === 6));
  mode4.setAttribute('aria-pressed', String(grid && snapshot.view.mode === 4));

  const zoomLabel = document.createElement('span');
  zoomLabel.textContent = `${Math.round(snapshot.zoom * 100)}%`;
  controls.replaceChildren(
    mode6,
    mode4,
    button('−', () => window.desk.send('shell:zoom', -1)),
    zoomLabel,
    button('+', () => window.desk.send('shell:zoom', 1)),
    button('全部重载', () => window.desk.send('shell:reload-all')),
  );
}

// 细条元素一直复用，不重建：每次刷新都重建的话，用户正在输入的 ticker 会丢。
const handleEls = new Map();

function createHandle(index) {
  const el = document.createElement('div');
  el.className = 'handle';
  el.addEventListener('dblclick', () => window.desk.send('shell:toggle-focus', index));

  const group = document.createElement('div');
  group.className = 'group';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = `窗格 ${index + 1}`;

  const input = document.createElement('input');
  input.className = 'ticker';
  input.type = 'text';
  input.placeholder = 'Ticker';
  input.maxLength = 10;
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `窗格 ${index + 1} 的 ticker`);
  input.addEventListener('dblclick', (event) => event.stopPropagation());
  const restoreTicker = () => {
    input.value = el.dataset.ticker || '';
  };
  input.addEventListener('focus', () => {
    input.value = '';
  });
  // 没输入就把鼠标移开：恢复原来的 ticker。已经输入了内容就保留，不打断输入。
  input.addEventListener('mouseleave', () => {
    if (document.activeElement !== input || input.value.trim()) return;
    restoreTicker();
    input.blur();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (input.value.trim()) window.desk.send('shell:set-ticker', { index, text: input.value });
      else restoreTicker();
      input.blur();
    } else if (event.key === 'Escape') {
      input.blur();
    }
  });
  input.addEventListener('blur', () => {
    restoreTicker();
    // 切到别的窗口或点进网页时，真正交出焦点；否则回来时浏览器会重新聚焦，把输入框清空。
    if (document.activeElement === input) input.blur();
  });

  const warn = document.createElement('span');
  warn.className = 'warn';
  const reload = button('重载', () => window.desk.send('shell:reload-pane', index));
  const expand = button('⤢', () => window.desk.send('shell:toggle-focus', index));
  expand.classList.add('expand');
  group.append(name, input, warn, reload);
  el.append(group, expand);
  return { el, input, warn, reload, expand };
}

function updateHandle(parts, pane, focused) {
  const { el, input, warn, reload, expand } = parts;
  el.style.left = `${pane.handle.x}px`;
  el.style.top = `${pane.handle.y}px`;
  el.style.width = `${pane.handle.width}px`;
  el.style.height = `${pane.handle.height}px`;
  el.dataset.ticker = pane.ticker || '';
  if (document.activeElement !== input) input.value = pane.ticker || '';

  const failed = STATUS_TEXT[pane.status];
  const message = failed || (pane.busy ? '切换中…' : pane.hint) || '';
  warn.textContent = message;
  warn.title = message;
  reload.hidden = !failed;
  expand.textContent = focused ? '⤡' : '⤢';
  expand.setAttribute('aria-label', focused ? '还原' : '放大');
}

window.desk.onRender((snapshot) => {
  renderControls(snapshot);
  const visible = new Set();
  for (const pane of snapshot.panes) {
    if (!pane.visible) continue;
    visible.add(pane.index);
    if (!handleEls.has(pane.index)) handleEls.set(pane.index, createHandle(pane.index));
    const parts = handleEls.get(pane.index);
    updateHandle(parts, pane, snapshot.view.focus === pane.index);
    // 已经在页面上的不要重新插入：移动元素会让输入框失去焦点。
    if (!parts.el.isConnected) handles.append(parts.el);
  }
  for (const [index, parts] of handleEls) {
    if (!visible.has(index)) parts.el.remove();
  }
});
