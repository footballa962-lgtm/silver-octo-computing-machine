const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deckhandOverlay', {
  call: () => ipcRenderer.send('overlay:call'),
  hide: () => ipcRenderer.send('overlay:hide'),
  settings: () => ipcRenderer.send('overlay:settings'),
  dragBy: (dx, dy) => ipcRenderer.send('overlay:drag', dx, dy),
  setMenuOpen: (open) => ipcRenderer.send('overlay:menu', Boolean(open)),
  onLive: (cb) => {
    const listener = (_event, live) => cb(Boolean(live));
    ipcRenderer.on('overlay:live', listener);
    return () => ipcRenderer.removeListener('overlay:live', listener);
  },
});
