import { normalizeHttpUrl } from '../../shared/url.mjs';

const OPEN = {
  darwin: {
    notes: ['open', '-a', 'Notes'],
    calculator: ['open', '-a', 'Calculator'],
    browser: ['open', '-a', 'Safari'],
    chrome: ['open', '-a', 'Google Chrome'],
    safari: ['open', '-a', 'Safari'],
    terminal: ['open', '-a', 'Terminal'],
  },
  win32: {
    notes: ['cmd.exe', '/c', 'start', '', 'notepad'],
    calculator: ['cmd.exe', '/c', 'start', '', 'calc'],
    browser: ['cmd.exe', '/c', 'start', '', 'msedge'],
    chrome: ['cmd.exe', '/c', 'start', '', 'chrome'],
    safari: ['cmd.exe', '/c', 'start', '', 'msedge'],
    terminal: ['cmd.exe', '/c', 'start', '', 'powershell'],
  },
  linux: {
    notes: ['gedit'],
    calculator: ['gnome-calculator'],
    browser: ['x-www-browser'],
    chrome: ['google-chrome'],
    safari: ['firefox'],
    terminal: ['x-terminal-emulator'],
  },
};

const DARWIN_CODE = {
  enter: 36,
  return: 36,
  escape: 53,
  tab: 48,
  space: 49,
  delete: 51,
  backspace: 51,
  up: 126,
  down: 125,
  left: 123,
  right: 124,
};

/**
 * @param {any} action
 * @param {string} platform
 */
export function osPlan(action, platform) {
  const os = platform === 'darwin' || platform === 'win32' ? platform : 'linux';
  if (action.type === 'open_app') return openPlan(action.app, os);
  if (action.type === 'type_text') return typePlan(action.text, os);
  if (action.type === 'click') return clickPlan(action.x, action.y, os);
  if (action.type === 'hotkey') return keyPlan(action.keys, os);
  if (action.type === 'press_key') return keyPlan([action.key], os);
  if (action.type === 'navigate') return navigatePlan(action.url, os);
  if (action.type === 'wait') {
    return { summary: `Wait ${action.ms}ms`, steps: [], waitMs: action.ms };
  }
  return null;
}

function openPlan(app, os) {
  const argv = OPEN[os][app];
  if (!argv) return null;
  const [file, ...args] = argv;
  let summary = argv.filter(Boolean).join(' ');
  if (os === 'win32' && app === 'safari') summary = 'start msedge (Safari stand-in on Windows)';
  if (os === 'linux' && app === 'safari') summary = 'firefox (Safari stand-in on Linux)';
  if (os === 'win32') summary = summary.replace(/^cmd\.exe \/c start /, 'start ');
  return { summary, steps: [{ file, args }] };
}

function typePlan(text, os) {
  if (os === 'darwin') return { summary: `Type ${text.length} characters with osascript`, steps: darwinType(text) };
  if (os === 'win32') {
    const payload = text.split('\n').map(sendKeysEscape).join('{ENTER}');
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms',
      `[System.Windows.Forms.SendKeys]::SendWait(${psQuote(payload)})`,
    ].join('\n');
    return { summary: `Type ${text.length} characters with SendKeys`, steps: [psEncoded(script)] };
  }
  return { summary: `Type ${text.length} characters with xdotool`, steps: linuxType(text) };
}

function clickPlan(x, y, os) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (os === 'darwin') {
    const script = `tell application "System Events" to click at {${px}, ${py}}`;
    return { summary: `Click ${px}, ${py} with System Events`, steps: [{ file: 'osascript', args: ['-e', script] }] };
  }
  if (os === 'win32') {
    const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DeckhandMouse {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, int extra);
}
"@
[DeckhandMouse]::SetCursorPos(${px}, ${py})
[DeckhandMouse]::mouse_event(2, 0, 0, 0, 0)
[DeckhandMouse]::mouse_event(4, 0, 0, 0, 0)
`.trim();
    return { summary: `Click ${px}, ${py} with SetCursorPos`, steps: [psEncoded(script)] };
  }
  return {
    summary: `Click ${px}, ${py} with xdotool`,
    steps: [{ file: 'xdotool', args: ['mousemove', String(px), String(py), 'click', '1'] }],
  };
}

function keyPlan(keys, os) {
  const label = keys.join('+');
  if (os === 'darwin') {
    return { summary: `Key ${label} with osascript`, steps: [{ file: 'osascript', args: ['-e', darwinKey(keys)] }] };
  }
  if (os === 'win32') {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms',
      `[System.Windows.Forms.SendKeys]::SendWait(${psQuote(windowsKey(keys))})`,
    ].join('\n');
    const summary = keys.includes('meta')
      ? `Key ${label} with SendKeys (Cmd is sent as Ctrl on Windows)`
      : `Key ${label} with SendKeys`;
    return { summary, steps: [psEncoded(script)] };
  }
  return {
    summary: `Key ${label} with xdotool`,
    steps: [{ file: 'xdotool', args: ['key', xdoKey(keys)] }],
  };
}

function navigatePlan(raw, os) {
  const url = normalizeHttpUrl(raw);
  if (os === 'darwin') return { summary: `Open ${url}`, steps: [{ file: 'open', args: [url] }] };
  if (os === 'win32') return { summary: `Open ${url}`, steps: [{ file: 'cmd.exe', args: ['/c', 'start', '', url] }] };
  return { summary: `Open ${url}`, steps: [{ file: 'xdg-open', args: [url] }] };
}

function darwinType(text) {
  /** @type {{ file: string, args: string[] }[]} */
  const steps = [];
  for (const chunk of chunkText(text, 160)) {
    const lines = chunk.split('\n');
    lines.forEach((line, index) => {
      if (line) steps.push({ file: 'osascript', args: ['-e', `tell application "System Events" to keystroke "${osa(line)}"`] });
      if (index < lines.length - 1) steps.push({ file: 'osascript', args: ['-e', 'tell application "System Events" to key code 36'] });
    });
  }
  return steps;
}

function linuxType(text) {
  /** @type {{ file: string, args: string[] }[]} */
  const steps = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (line) steps.push({ file: 'xdotool', args: ['type', '--delay', '12', '--', line] });
    if (index < lines.length - 1) steps.push({ file: 'xdotool', args: ['key', 'Return'] });
  });
  return steps;
}

function darwinKey(keys) {
  const main = keys[keys.length - 1];
  const mods = keys.slice(0, -1).map((mod) => {
    if (mod === 'meta') return 'command down';
    if (mod === 'ctrl') return 'control down';
    if (mod === 'alt') return 'option down';
    if (mod === 'shift') return 'shift down';
    return null;
  }).filter(Boolean);
  const using = mods.length ? ` using {${mods.join(', ')}}` : '';
  if (DARWIN_CODE[main] != null && main.length > 1) {
    return `tell application "System Events" to key code ${DARWIN_CODE[main]}${using}`;
  }
  return `tell application "System Events" to keystroke "${osa(main)}"${using}`;
}

function windowsKey(keys) {
  const special = {
    enter: '{ENTER}',
    return: '{ENTER}',
    escape: '{ESC}',
    tab: '{TAB}',
    space: ' ',
    backspace: '{BS}',
    delete: '{DEL}',
    up: '{UP}',
    down: '{DOWN}',
    left: '{LEFT}',
    right: '{RIGHT}',
  };
  const prefix = keys.slice(0, -1).map((mod) => (mod === 'alt' ? '%' : mod === 'shift' ? '+' : '^')).join('');
  const main = keys[keys.length - 1];
  return `${prefix}${special[main] || sendKeysEscape(main)}`;
}

function xdoKey(keys) {
  const map = {
    meta: 'super',
    ctrl: 'ctrl',
    alt: 'alt',
    shift: 'shift',
    enter: 'Return',
    return: 'Return',
    escape: 'Escape',
    tab: 'Tab',
    space: 'space',
    backspace: 'BackSpace',
    delete: 'Delete',
    up: 'Up',
    down: 'Down',
    left: 'Left',
    right: 'Right',
  };
  return keys.map((key) => map[key] || key).join('+');
}

function sendKeysEscape(text) {
  return text.replace(/[+^%~(){}]/g, '{$&}');
}

function osa(text) {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function psQuote(text) {
  return `'${text.replace(/'/g, "''")}'`;
}

function psEncoded(script) {
  return {
    file: 'powershell.exe',
    args: ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
  };
}

function chunkText(text, size) {
  /** @type {string[]} */
  const parts = [];
  for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size));
  return parts.length ? parts : [''];
}

/** @param {string[]} args */
export function decodePowerShell(args) {
  const index = args.indexOf('-EncodedCommand');
  if (index === -1) return '';
  return Buffer.from(args[index + 1], 'base64').toString('utf16le');
}
