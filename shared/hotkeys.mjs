export const FALLBACK_ACCELERATOR = 'CommandOrControl+Shift+G';

export const F11_NOTE =
  'Browsers use F11 for fullscreen and often swallow it before a page can see it. macOS may bind F11 to Show Desktop. The desktop app registers F11 globally; if the OS or another app already owns it, Lightning falls back to Ctrl/Cmd+Shift+G. F10 and a custom shortcut are available in Settings.';

export const PRESETS = [
  { id: 'f11', label: 'F11', accelerator: 'F11' },
  { id: 'mod-shift-g', label: 'Ctrl/Cmd+Shift+G', accelerator: 'CommandOrControl+Shift+G' },
  { id: 'f10', label: 'F10', accelerator: 'F10' },
];

const MOD = '(?:CommandOrControl|Command|Control|Ctrl|Alt|Option|Shift|Super)';
const KEY = '(?:F(?:[1-9]|1[0-9]|2[0-4])|[A-Z0-9])';
const ACCELERATOR_RE = new RegExp(`^(?:${MOD}\\+)*${KEY}$`);

/** @param {string} value */
export function isSafeAccelerator(value) {
  return typeof value === 'string' && ACCELERATOR_RE.test(value);
}

/**
 * @param {{ key?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean }} event
 */
export function acceleratorFromEvent(event) {
  const parts = [];
  if (event.ctrlKey || event.metaKey) parts.push('CommandOrControl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  const raw = event.key || '';
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(raw)) return null;
  let key = null;
  if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(raw)) key = raw.toUpperCase();
  else if (raw.length === 1 && /[a-z0-9]/i.test(raw)) key = raw.toUpperCase();
  else return null;
  parts.push(key);
  const accelerator = parts.join('+');
  return isSafeAccelerator(accelerator) ? accelerator : null;
}

/**
 * @param {{ key?: string, code?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean }} event
 * @param {string} accelerator
 */
export function eventMatchesAccelerator(event, accelerator) {
  if (!isSafeAccelerator(accelerator)) return false;
  const parts = accelerator.split('+');
  const key = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  const wantShift = mods.has('Shift');
  const wantAlt = mods.has('Alt') || mods.has('Option');
  const wantCmdOrCtrl = ['CommandOrControl', 'Ctrl', 'Control', 'Command'].some((name) => mods.has(name));
  if (Boolean(event.shiftKey) !== wantShift) return false;
  if (Boolean(event.altKey) !== wantAlt) return false;
  const hasCmdOrCtrl = Boolean(event.ctrlKey || event.metaKey);
  if (wantCmdOrCtrl !== hasCmdOrCtrl) return false;
  if (key.startsWith('F')) {
    const pressed = (event.key || '').toLowerCase();
    const code = (event.code || '').toLowerCase();
    return pressed === key.toLowerCase() || code === key.toLowerCase();
  }
  return (event.key || '').toLowerCase() === key.toLowerCase();
}

/**
 * @param {string} requested
 * @param {(accelerator: string) => boolean} register
 */
export function resolveRegistration(requested, register) {
  if (!isSafeAccelerator(requested)) {
    return { active: null, fallback: false, note: 'That shortcut is not supported.' };
  }
  if (register(requested)) return { active: requested, fallback: false, note: null };
  if (requested !== FALLBACK_ACCELERATOR && register(FALLBACK_ACCELERATOR)) {
    return {
      active: FALLBACK_ACCELERATOR,
      fallback: true,
      note: `${requested} is already held by the OS or another app. Using Ctrl/Cmd+Shift+G instead.`,
    };
  }
  return {
    active: null,
    fallback: true,
    note: 'Could not register a global hotkey. Change it in Hotkey Settings.',
  };
}

/**
 * @param {{ onCall: Function, onToggle: Function, onSettings: Function, onQuit: Function }} handlers
 */
export function trayTemplate(handlers) {
  return [
    { label: 'Call Grok Now', click: handlers.onCall },
    { label: 'Show/Hide Floating Button', click: handlers.onToggle },
    { label: 'Hotkey Settings', click: handlers.onSettings },
    { type: 'separator' },
    { label: 'Quit', click: handlers.onQuit },
  ];
}
