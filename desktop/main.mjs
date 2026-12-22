import { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, screen, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FALLBACK_ACCELERATOR,
  isSafeAccelerator,
  resolveRegistration,
  trayTemplate,
} from '../shared/hotkeys.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {BrowserWindow | null} */
let overlay = null;
/** @type {Tray | null} */
let tray = null;
let quitting = false;
let overlayVisible = true;
let requestedHotkey = 'F11';
/** @type {{ requested: string, active: string | null, fallback: boolean, note: string | null, ok: boolean }} */
let hotkeyState = {
  requested: 'F11',
  active: null,
  fallback: false,
  note: null,
  ok: false,
};

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function readSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2));
  return next;
}

function iconImage() {
  const file = path.join(here, 'icon.png');
  if (fs.existsSync(file)) return nativeImage.createFromPath(file);
  return nativeImage.createEmpty();
}

function showMain() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function startCall() {
  showMain();
  mainWindow?.webContents.send('deckhand:start-call');
  overlay?.webContents.send('overlay:live', true);
}

function openSettings() {
  showMain();
  mainWindow?.webContents.send('deckhand:open-settings');
}

function publishOverlay() {
  mainWindow?.webContents.send('deckhand:overlay', overlayVisible);
  if (!overlay) return;
  if (overlayVisible) overlay.showInactive();
  else overlay.hide();
}

function setOverlayVisible(visible) {
  overlayVisible = Boolean(visible);
  writeSettings({ overlayVisible });
  publishOverlay();
  return overlayVisible;
}

function applyHotkey(accelerator) {
  const requested = isSafeAccelerator(accelerator) ? accelerator : 'F11';
  requestedHotkey = requested;
  globalShortcut.unregisterAll();
  const resolved = resolveRegistration(requested, (candidate) => {
    try {
      return globalShortcut.register(candidate, startCall);
    } catch {
      return false;
    }
  });
  hotkeyState = {
    requested,
    active: resolved.active,
    fallback: resolved.fallback,
    note: resolved.note,
    ok: Boolean(resolved.active),
  };
  writeSettings({ hotkey: requested, activeHotkey: resolved.active });
  return hotkeyState;
}

const OVERLAY_CLOSED = { width: 96, height: 96 };
const OVERLAY_OPEN = { width: 240, height: 180 };

function placeOverlay(win, size = OVERLAY_CLOSED) {
  const saved = readSettings();
  const area = screen.getPrimaryDisplay().workArea;
  const width = size.width;
  const height = size.height;
  const x = Number.isFinite(saved.overlayX) ? saved.overlayX : area.x + area.width - width - 16;
  const y = Number.isFinite(saved.overlayY) ? saved.overlayY : area.y + area.height - height - 16;
  win.setBounds({
    x: Math.round(Math.min(Math.max(x, area.x), area.x + area.width - width)),
    y: Math.round(Math.min(Math.max(y, area.y), area.y + area.height - height)),
    width,
    height,
  });
}

function resizeOverlay(open) {
  if (!overlay) return;
  const next = open ? OVERLAY_OPEN : OVERLAY_CLOSED;
  const bounds = overlay.getBounds();
  const area = screen.getPrimaryDisplay().workArea;
  const x = bounds.x + bounds.width - next.width;
  const y = bounds.y + bounds.height - next.height;
  overlay.setBounds({
    x: Math.round(Math.min(Math.max(x, area.x), area.x + area.width - next.width)),
    y: Math.round(Math.min(Math.max(y, area.y), area.y + area.height - next.height)),
    width: next.width,
    height: next.height,
  });
}

function createOverlay() {
  overlay = new BrowserWindow({
    width: 96,
    height: 96,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(here, 'overlay-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  placeOverlay(overlay);
  overlay.loadFile(path.join(here, 'overlay.html'));
  overlay.on('moved', () => {
    if (!overlay) return;
    const [x, y] = overlay.getPosition();
    writeSettings({ overlayX: x, overlayY: y });
  });
  overlay.on('closed', () => {
    overlay = null;
  });
  if (overlayVisible) overlay.showInactive();
}

async function loadUi(win) {
  const url = process.env.DECKHAND_URL;
  if (url) {
    await win.loadURL(url);
    return;
  }
  const index = path.join(root, 'web', 'dist', 'index.html');
  if (!fs.existsSync(index)) {
    console.error('Build the web app first: npm run build');
    app.exit(1);
    return;
  }
  await win.loadFile(index);
}

function createMain() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 880,
    minHeight: 640,
    title: 'Lightning',
    backgroundColor: '#f4ecdf',
    icon: iconImage(),
    show: false,
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow?.hide();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.send('deckhand:overlay', overlayVisible);
  });
  void loadUi(mainWindow).then(() => {
    mainWindow?.show();
  });
}

function createTray() {
  try {
    tray = new Tray(iconImage());
  } catch (error) {
    console.error('System tray is unavailable on this desktop.');
    console.error(error instanceof Error ? error.message : error);
    return;
  }
  tray.setToolTip('Lightning — Call Grok');
  const menu = Menu.buildFromTemplate(trayTemplate({
    onCall: startCall,
    onToggle: () => setOverlayVisible(!overlayVisible),
    onSettings: openSettings,
    onQuit: () => {
      quitting = true;
      app.quit();
    },
  }));
  tray.setContextMenu(menu);
  tray.on('click', () => startCall());
}

function registerIpc() {
  ipcMain.handle('deckhand:get-state', () => ({
    isDesktop: true,
    platform: process.platform,
    overlayVisible,
    hotkey: hotkeyState,
  }));
  ipcMain.handle('deckhand:set-hotkey', (_event, accelerator) => applyHotkey(String(accelerator || '')));
  ipcMain.handle('deckhand:set-overlay', (_event, visible) => setOverlayVisible(visible));
  ipcMain.on('overlay:call', () => startCall());
  ipcMain.on('overlay:hide', () => setOverlayVisible(false));
  ipcMain.on('overlay:settings', () => openSettings());
  ipcMain.on('overlay:drag', (_event, dx, dy) => {
    if (!overlay || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const [x, y] = overlay.getPosition();
    overlay.setPosition(Math.round(x + dx), Math.round(y + dy));
  });
  ipcMain.on('overlay:menu', (_event, open) => resizeOverlay(Boolean(open)));
  ipcMain.on('deckhand:call-live', (_event, live) => {
    overlay?.webContents.send('overlay:live', Boolean(live));
  });
}

const locked = app.requestSingleInstanceLock();
if (!locked) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());

  app.whenReady().then(() => {
    const saved = readSettings();
    overlayVisible = saved.overlayVisible !== false;
    requestedHotkey = isSafeAccelerator(saved.hotkey) ? saved.hotkey : 'F11';

    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(permission === 'media' || permission === 'microphone' || permission === 'audioCapture');
    });

    registerIpc();
    createMain();
    createOverlay();
    createTray();
    applyHotkey(requestedHotkey);
    if (!hotkeyState.active) {
      console.error(hotkeyState.note || `Could not register ${requestedHotkey}. Fallback is ${FALLBACK_ACCELERATOR}.`);
    } else if (hotkeyState.fallback) {
      console.error(hotkeyState.note);
    } else {
      console.log(`Lightning global shortcut: ${hotkeyState.active}`);
    }
  });

  app.on('before-quit', () => {
    quitting = true;
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (quitting && process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => showMain());
}
