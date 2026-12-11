'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED = new Set(['shell:reload-all', 'shell:reload-pane', 'shell:set-mode', 'shell:toggle-focus', 'shell:zoom', 'shell:set-ticker']);

contextBridge.exposeInMainWorld('desk', {
  send(channel, payload) {
    if (ALLOWED.has(channel)) ipcRenderer.send(channel, payload);
  },
  onRender(callback) {
    ipcRenderer.on('shell:render', (_event, snapshot) => callback(snapshot));
  },
});
