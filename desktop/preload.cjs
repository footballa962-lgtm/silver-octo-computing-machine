const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const listener = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('deckhand', {
  isDesktop: true,
  getState: () => ipcRenderer.invoke('deckhand:get-state'),
  setHotkey: (accelerator) => ipcRenderer.invoke('deckhand:set-hotkey', accelerator),
  setOverlayVisible: (visible) => ipcRenderer.invoke('deckhand:set-overlay', Boolean(visible)),
  setCallLive: (live) => ipcRenderer.send('deckhand:call-live', Boolean(live)),
  onStartCall: (cb) => subscribe('deckhand:start-call', () => cb()),
  onOpenSettings: (cb) => subscribe('deckhand:open-settings', () => cb()),
  onOverlayVisible: (cb) => subscribe('deckhand:overlay', (visible) => cb(Boolean(visible))),
});
