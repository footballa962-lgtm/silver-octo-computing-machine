import { windowKind } from './apps.mjs';
import {
  CALC_ROWS,
  ICONS,
  MENU_H,
  STAGE,
  WINDOW_DEFAULTS,
  calcLayout,
  center,
  closeRect,
  contains,
  dockIcons,
  urlRect,
} from './layout.mjs';
import { assessAction } from './safety.mjs';
import { normalizeHttpUrl } from './url.mjs';

export { calcLayout, center, closeRect, dockIcons, urlRect };

/**
 * @returns {any}
 */
export function createDesktop() {
  return {
    windows: {
      notes: { ...WINDOW_DEFAULTS.notes, open: false, z: 0, text: '', saved: false },
      calculator: {
        ...WINDOW_DEFAULTS.calculator,
        open: false,
        z: 0,
        display: '0',
        acc: null,
        op: null,
        fresh: true,
      },
      browser: {
        ...WINDOW_DEFAULTS.browser,
        open: false,
        z: 0,
        variant: 'browser',
        url: '',
        loadedUrl: '',
        title: 'New tab',
        kicker: '',
        body: 'Type a URL or ask Lightning to navigate.',
      },
      terminal: {
        ...WINDOW_DEFAULTS.terminal,
        open: false,
        z: 0,
        input: '',
        lines: ['Lightning sandbox shell. Type help.'],
      },
    },
    focus: null,
    field: null,
    zTop: 1,
  };
}

/**
 * @param {any} state
 * @param {any} action
 */
export function applyAction(state, action) {
  const next = structuredClone(state);
  if (action?.type === 'close_window') {
    closeApp(next, action.app);
    return { state: next, result: { ok: true, detail: `Closed ${labelFor(action.app)}` } };
  }
  if (action?.type === 'focus_window') {
    raise(next, action.app);
    return { state: next, result: { ok: true, detail: `Focused ${labelFor(action.app)}` } };
  }

  const safety = assessAction(action);
  if (!safety.ok) return { state, result: { ok: false, detail: safety.reason } };

  switch (action.type) {
    case 'open_app': {
      openApp(next, action.app);
      return { state: next, result: { ok: true, detail: `Opened ${labelFor(action.app)}` } };
    }
    case 'type_text': {
      const detail = insertText(next, action.text);
      return { state: next, result: { ok: true, detail } };
    }
    case 'click':
      return click(next, action);
    case 'hotkey':
      return { state: next, result: runHotkey(next, action.keys) };
    case 'press_key':
      return { state: next, result: runKey(next, action.key) };
    case 'navigate':
      return navigate(next, action.url);
    case 'wait':
      return { state: next, result: { ok: true, detail: `Waited ${action.ms}ms` } };
    default:
      return { state, result: { ok: false, detail: 'Unknown action' } };
  }
}

/**
 * @param {any} state
 * @param {any[]} actions
 */
export function applyPlan(state, actions) {
  let current = state;
  const results = [];
  for (const action of actions) {
    const next = applyAction(current, action);
    current = next.state;
    results.push(next.result);
  }
  return { state: current, results };
}

/**
 * @param {any} state
 * @param {string} app
 * @param {number} x
 * @param {number} y
 */
export function moveWindow(state, app, x, y) {
  const next = structuredClone(state);
  const win = next.windows[app];
  if (!win) return next;
  win.x = clamp(Math.round(x), 0, STAGE.width - 120);
  win.y = clamp(Math.round(y), MENU_H, STAGE.height - 120);
  return next;
}

/**
 * Where the agent cursor should travel before an action runs.
 * @param {any} state
 * @param {any} action
 */
export function cursorTarget(state, action) {
  if (action.type === 'open_app') return center(iconFor(action.app));
  if (action.type === 'click' && typeof action.x === 'number' && typeof action.y === 'number') {
    return { x: action.x, y: action.y };
  }
  if (action.type === 'click' && action.target) return targetPoint(state, action.target);
  if (action.type === 'navigate') return center(iconFor('browser'));
  if (action.type === 'type_text' || action.type === 'press_key' || action.type === 'hotkey') return fieldPoint(state);
  return { x: Math.round(STAGE.width / 2), y: Math.round(STAGE.height / 2) };
}

/** @param {any} state */
export function frontWindow(state) {
  /** @type {{ app: string, win: any } | null} */
  let best = null;
  for (const app of ['notes', 'calculator', 'browser', 'terminal']) {
    const win = state.windows[app];
    if (win.open && (!best || win.z > best.win.z)) best = { app, win };
  }
  return best;
}

/**
 * @param {any} state
 * @param {number} x
 * @param {number} y
 */
export function hitTest(state, x, y) {
  const open = ['notes', 'calculator', 'browser', 'terminal']
    .map((app) => ({ app, win: state.windows[app] }))
    .filter((entry) => entry.win.open)
    .sort((a, b) => b.win.z - a.win.z);

  for (const { app, win } of open) {
    if (!contains(win, x, y)) continue;
    if (contains(closeRect(win), x, y)) return { kind: 'close', app };
    if (app === 'calculator') {
      const key = calcLayout(win).find((rect) => contains(rect, x, y));
      if (key) return { kind: 'calc', key: key.key, app };
      return { kind: 'window', app };
    }
    if (app === 'browser') {
      if (contains(urlRect(win), x, y)) return { kind: 'url', app };
      return { kind: 'window', app };
    }
    if (app === 'notes') return { kind: 'notes', app };
    if (app === 'terminal') return { kind: 'terminal', app };
    return { kind: 'window', app };
  }

  for (const icon of [...ICONS, ...dockIcons()]) {
    if (contains(icon, x, y)) return { kind: 'icon', app: icon.app };
  }
  return { kind: 'desktop' };
}

/** @param {any} state @param {string} target */
export function targetPoint(state, target) {
  const icon = [...ICONS, ...dockIcons()].find((item) => item.id === target);
  if (icon) return center(icon);
  if (target === 'close-button') {
    const front = frontWindow(state);
    if (!front) return { x: 80, y: 48 };
    return center(closeRect(front.win));
  }
  if (target === 'url-bar') return center(urlRect(state.windows.browser));
  if (typeof target === 'string' && target.startsWith('calc-')) {
    const win = state.windows.calculator;
    const key = target.slice(5);
    const rect = calcLayout(win).find((item) => item.key === key);
    if (rect) return center(rect);
  }
  return fieldPoint(state);
}

/** @param {string} href */
export function pageForUrl(href) {
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'example.com') {
    return {
      title: 'Example Domain',
      kicker: host,
      body: 'This is a sandbox page for example.com. Lightning is showing a local stand-in so navigation works with no network.',
    };
  }
  return {
    title: host || 'Page',
    kicker: host,
    body: `Sandbox preview of ${url.href}. The live page stays unloaded; a screen-vision agent would open it for real.`,
  };
}

/** @param {any} state */
function fieldPoint(state) {
  const app = state.focus && state.windows[state.focus]?.open ? state.focus : null;
  if (!app) return center(ICONS[0]);
  const win = state.windows[app];
  if (app === 'notes') return { x: win.x + 86, y: win.y + 140 };
  if (app === 'terminal') return { x: win.x + 90, y: win.y + win.h - 28 };
  if (app === 'browser') return center(urlRect(win));
  return { x: Math.round(win.x + win.w / 2), y: win.y + 78 };
}

/** @param {string} app */
function iconFor(app) {
  const kind = windowKind(app);
  return ICONS.find((icon) => icon.app === kind) || ICONS[0];
}

/** @param {any} next @param {string} app */
function openApp(next, app) {
  const kind = windowKind(app);
  const win = next.windows[kind];
  win.open = true;
  win.z = ++next.zTop;
  if (kind === 'browser') win.variant = app === 'browser' ? 'browser' : app;
  next.focus = kind;
  next.field = defaultField(kind);
}

/** @param {any} next @param {string} app */
function raise(next, app) {
  const win = next.windows[app];
  if (!win?.open) return;
  win.z = ++next.zTop;
  next.focus = app;
  next.field = defaultField(app);
}

/** @param {any} next @param {string} app */
function closeApp(next, app) {
  const win = next.windows[app];
  if (!win) return;
  win.open = false;
  if (next.focus === app) {
    const front = frontWindow(next);
    next.focus = front?.app ?? null;
    next.field = front ? defaultField(front.app) : null;
  }
}

/** @param {string | null} app */
function defaultField(app) {
  if (app === 'notes') return 'body';
  if (app === 'browser') return 'url';
  if (app === 'terminal') return 'input';
  if (app === 'calculator') return 'display';
  return null;
}

/** @param {any} next @param {string} text */
function insertText(next, text) {
  if (!next.focus || !next.windows[next.focus]?.open) {
    openApp(next, 'notes');
    const typed = writeInto(next, text);
    return `No window was focused, so Notes was opened. ${typed}`;
  }
  return writeInto(next, text);
}

/** @param {any} next @param {string} text */
function writeInto(next, text) {
  const app = next.focus;
  if (app === 'notes') {
    next.windows.notes.text += text;
    next.windows.notes.saved = false;
    return 'Typed into Notes';
  }
  if (app === 'terminal') {
    next.windows.terminal.input += text;
    return 'Typed into Terminal';
  }
  if (app === 'browser') {
    next.windows.browser.url += text;
    return 'Typed into the address bar';
  }
  if (app === 'calculator') {
    for (const char of text) pressCalcChar(next, char);
    return 'Typed into Calculator';
  }
  return 'Typed';
}

/** @param {any} next @param {string} char */
function pressCalcChar(next, char) {
  if (char === ' ' || char === ',') return;
  const map = { x: '*', X: '*', '×': '*', '÷': '/' };
  const key = map[char] || char;
  if ('0123456789.+-*/=%C'.includes(key) || key === '±') pressCalcKey(next, key === 'C' ? 'C' : key);
}

/** @param {any} next @param {string} key */
function pressCalcKey(next, key) {
  const calc = next.windows.calculator;
  raise(next, 'calculator');
  if (key === 'C') {
    calc.display = '0';
    calc.acc = null;
    calc.op = null;
    calc.fresh = true;
    return;
  }
  if (calc.display === 'Err' && '0123456789.'.includes(key)) calc.fresh = true;
  if (key === '±') {
    if (calc.display === '0' || calc.display === 'Err') return;
    calc.display = calc.display.startsWith('-') ? calc.display.slice(1) : `-${calc.display}`;
    return;
  }
  if (key === '%') {
    const value = Number(calc.display);
    calc.display = Number.isFinite(value) ? formatNum(value / 100) : 'Err';
    calc.fresh = true;
    return;
  }
  if (/[0-9]/.test(key)) {
    calc.display = calc.fresh || calc.display === '0' || calc.display === 'Err' ? key : calc.display + key;
    calc.fresh = false;
    return;
  }
  if (key === '.') {
    if (calc.fresh || calc.display === 'Err') {
      calc.display = '0.';
      calc.fresh = false;
      return;
    }
    if (!calc.display.includes('.')) calc.display += '.';
    return;
  }
  if ('+-*/'.includes(key)) {
    if (calc.op && !calc.fresh && calc.display !== 'Err') {
      const value = applyOp(calc.acc, calc.op, calc.display);
      calc.display = value;
      calc.acc = value;
      calc.op = value === 'Err' ? null : key;
      calc.fresh = true;
      return;
    }
    calc.acc = calc.display;
    calc.op = key;
    calc.fresh = true;
    return;
  }
  if (key === '=') {
    if (!calc.op || calc.display === 'Err') {
      calc.fresh = true;
      return;
    }
    calc.display = applyOp(calc.acc, calc.op, calc.display);
    calc.acc = null;
    calc.op = null;
    calc.fresh = true;
  }
}

function applyOp(acc, op, next) {
  const left = Number(acc);
  const right = Number(next);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return 'Err';
  if (op === '+') return formatNum(left + right);
  if (op === '-') return formatNum(left - right);
  if (op === '*') return formatNum(left * right);
  if (op === '/') return right === 0 ? 'Err' : formatNum(left / right);
  return 'Err';
}

function formatNum(value) {
  if (!Number.isFinite(value)) return 'Err';
  const rounded = Math.round(value * 1e8) / 1e8;
  return String(rounded);
}

/** @param {any} next @param {any} action */
function click(next, action) {
  if (action.target) return clickTarget(next, action.target);
  const hit = hitTest(next, action.x, action.y);
  if (hit.kind === 'close') {
    closeApp(next, hit.app);
    return { state: next, result: { ok: true, detail: `Closed ${labelFor(hit.app)}` } };
  }
  if (hit.kind === 'calc') {
    pressCalcKey(next, hit.key);
    return { state: next, result: { ok: true, detail: `Pressed ${hit.key}` } };
  }
  if (hit.kind === 'url') {
    raise(next, 'browser');
    next.field = 'url';
    return { state: next, result: { ok: true, detail: 'Focused the address bar' } };
  }
  if (hit.kind === 'icon') {
    openApp(next, hit.app);
    return { state: next, result: { ok: true, detail: `Opened ${labelFor(hit.app)}` } };
  }
  if (hit.kind === 'notes' || hit.kind === 'terminal' || hit.kind === 'window') {
    raise(next, hit.app);
    return { state: next, result: { ok: true, detail: `Focused ${labelFor(hit.app)}` } };
  }
  return { state: next, result: { ok: true, detail: 'Clicked empty desktop' } };
}

/** @param {any} next @param {string} target */
function clickTarget(next, target) {
  const icon = [...ICONS, ...dockIcons()].find((item) => item.id === target);
  if (icon) {
    openApp(next, icon.app);
    return { state: next, result: { ok: true, detail: `Opened ${labelFor(icon.app)}` } };
  }
  if (target === 'close-button') {
    const front = frontWindow(next);
    if (!front) return { state: next, result: { ok: false, detail: 'No window to close' } };
    closeApp(next, front.app);
    return { state: next, result: { ok: true, detail: `Closed ${labelFor(front.app)}` } };
  }
  if (target === 'url-bar') {
    openApp(next, 'browser');
    next.field = 'url';
    return { state: next, result: { ok: true, detail: 'Focused the address bar' } };
  }
  if (target.startsWith('calc-')) {
    if (!next.windows.calculator.open) openApp(next, 'calculator');
    pressCalcKey(next, target.slice(5));
    return { state: next, result: { ok: true, detail: `Pressed ${target.slice(5)}` } };
  }
  return { state: next, result: { ok: false, detail: `No target named "${target}"` } };
}

/** @param {any} next @param {string[]} keys */
function runHotkey(next, keys) {
  const main = keys[keys.length - 1];
  const mods = new Set(keys.slice(0, -1));
  const save = main === 's' && (mods.has('ctrl') || mods.has('meta'));
  const close = main === 'w' && (mods.has('ctrl') || mods.has('meta'));
  if (save && next.focus === 'notes' && next.windows.notes.open) {
    next.windows.notes.saved = true;
    return { ok: true, detail: 'Saved Notes' };
  }
  if (close && next.focus && next.windows[next.focus]?.open) {
    const app = next.focus;
    closeApp(next, app);
    return { ok: true, detail: `Closed ${labelFor(app)}` };
  }
  if (save) return { ok: true, detail: 'Nothing to save' };
  return { ok: true, detail: `Pressed ${keys.join('+')}` };
}

/** @param {any} next @param {string} key */
function runKey(next, key) {
  if (key === 'enter' || key === 'return') return pressEnter(next);
  if (key === 'backspace' || key === 'delete') {
    backspace(next);
    return { ok: true, detail: 'Deleted one character' };
  }
  if (key === 'space') {
    insertText(next, ' ');
    return { ok: true, detail: 'Typed a space' };
  }
  if (key === 'escape') return { ok: true, detail: 'Escape' };
  if (key.length === 1) {
    insertText(next, key);
    return { ok: true, detail: `Pressed ${key}` };
  }
  return { ok: true, detail: `Pressed ${key}` };
}

/** @param {any} next */
function pressEnter(next) {
  if (next.focus === 'terminal' && next.windows.terminal.open) {
    runTerminal(next);
    return { ok: true, detail: 'Ran the terminal line' };
  }
  if (next.focus === 'browser' && next.windows.browser.open) {
    if (!next.windows.browser.url.trim()) return { ok: false, detail: 'The address bar is empty' };
    return loadBrowser(next, next.windows.browser.url).result;
  }
  if (next.focus === 'notes' && next.windows.notes.open) {
    next.windows.notes.text += '\n';
    next.windows.notes.saved = false;
    return { ok: true, detail: 'New line in Notes' };
  }
  if (next.focus === 'calculator' && next.windows.calculator.open) {
    pressCalcKey(next, '=');
    return { ok: true, detail: 'Pressed equals' };
  }
  return { ok: true, detail: 'Enter' };
}

/** @param {any} next */
function backspace(next) {
  if (next.focus === 'notes') next.windows.notes.text = next.windows.notes.text.slice(0, -1);
  else if (next.focus === 'terminal') next.windows.terminal.input = next.windows.terminal.input.slice(0, -1);
  else if (next.focus === 'browser') next.windows.browser.url = next.windows.browser.url.slice(0, -1);
  else if (next.focus === 'calculator') {
    const display = next.windows.calculator.display;
    next.windows.calculator.display = display.length <= 1 ? '0' : display.slice(0, -1);
    next.windows.calculator.fresh = next.windows.calculator.display === '0';
  }
}

/** @param {any} next */
function runTerminal(next) {
  const line = next.windows.terminal.input;
  next.windows.terminal.input = '';
  const lines = next.windows.terminal.lines;
  const trimmed = line.trim();
  if (!trimmed) return;
  const [cmd, ...rest] = trimmed.split(/\s+/);
  const arg = rest.join(' ');
  if (cmd === 'clear') {
    next.windows.terminal.lines = [];
    return;
  }
  lines.push(`$ ${line}`);
  if (cmd === 'help') lines.push('help, clear, date, echo, whoami');
  else if (cmd === 'date') lines.push(new Date().toISOString());
  else if (cmd === 'echo') lines.push(arg);
  else if (cmd === 'whoami') lines.push('sandbox');
  else lines.push(`command not found: ${cmd}`);
}

/** @param {any} next @param {string} raw */
function navigate(next, raw) {
  openApp(next, 'browser');
  return loadBrowser(next, raw);
}

/** @param {any} next @param {string} raw */
function loadBrowser(next, raw) {
  let href;
  try {
    href = normalizeHttpUrl(raw);
  } catch (error) {
    return { state: next, result: { ok: false, detail: error instanceof Error ? error.message : 'Bad URL' } };
  }
  const page = pageForUrl(href);
  const browser = next.windows.browser;
  browser.url = href;
  browser.loadedUrl = href;
  browser.title = page.title;
  browser.kicker = page.kicker;
  browser.body = page.body;
  return { state: next, result: { ok: true, detail: `Loaded ${href}` } };
}

function labelFor(app) {
  if (app === 'notes') return 'Notes';
  if (app === 'calculator') return 'Calculator';
  if (app === 'browser') return 'Browser';
  if (app === 'chrome') return 'Chrome';
  if (app === 'safari') return 'Safari';
  if (app === 'terminal') return 'Terminal';
  return app;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export const CALC_KEY_ROWS = CALC_ROWS;
