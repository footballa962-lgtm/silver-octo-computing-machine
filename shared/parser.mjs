import { APP_LABEL, normalizeApp } from './apps.mjs';
import { normalizeHttpUrl } from './url.mjs';

const VERB_RE = /^(?:open|launch|start|type|write|click|tap|press|hit|hotkey|shortcut|go|navigate|browse|wait|pause)\b/i;
const MODS = new Set(['meta', 'ctrl', 'alt', 'shift']);

const KEY_ALIAS = {
  windows: 'meta',
  win: 'meta',
  super: 'meta',
  cmd: 'meta',
  command: 'meta',
  control: 'ctrl',
  ctl: 'ctrl',
  option: 'alt',
  opt: 'alt',
  return: 'enter',
  esc: 'escape',
  spacebar: 'space',
  del: 'delete',
};

/**
 * @param {string} text
 * @returns {string[]}
 */
export function splitClauses(text) {
  const hard = String(text)
    .split(/\s*(?:;|\n|\band then\b|\bthen\b)\s*/gi)
    .map((part) => part.trim())
    .filter(Boolean);
  /** @type {string[]} */
  const out = [];
  for (const chunk of hard) out.push(...splitSoft(chunk));
  return out;
}

/**
 * @param {string} chunk
 */
function splitSoft(chunk) {
  const re = /\s*(?:,|\band\b)\s*/gi;
  /** @type {string[]} */
  const out = [];
  let start = 0;
  let match;
  while ((match = re.exec(chunk))) {
    let next = chunk.slice(match.index + match[0].length);
    let consumed = match[0].length;
    const leadingAnd = /^and\b\s*/i.exec(next);
    if (match[0].includes(',') && leadingAnd) {
      next = next.slice(leadingAnd[0].length);
      consumed += leadingAnd[0].length;
    }
    if (VERB_RE.test(next.trim())) {
      const clause = chunk.slice(start, match.index).trim().replace(/,\s*$/, '');
      if (clause) out.push(clause);
      start = match.index + consumed;
      re.lastIndex = start;
    }
  }
  const tail = chunk.slice(start).trim().replace(/,\s*$/, '');
  if (tail) out.push(tail);
  return out;
}

/**
 * @param {string} input
 */
export function parseCommand(input) {
  const text = String(input ?? '').trim();
  /** @type {any[]} */
  const actions = [];
  /** @type {string[]} */
  const warnings = [];
  if (!text) {
    warnings.push('Enter a command first.');
    return { actions, warnings };
  }
  for (const clause of splitClauses(text)) {
    const parsed = parseClause(clause);
    if (!parsed) warnings.push(`Could not parse "${clause}".`);
    else if (parsed.error) warnings.push(parsed.error);
    else actions.push(parsed);
  }
  if (actions.length > 20) {
    warnings.push('Only the first 20 actions were kept.');
    actions.length = 20;
  }
  return { actions, warnings };
}

/**
 * @param {string} clause
 */
function parseClause(clause) {
  const trimmed = clause.trim();

  const wait = /^(?:wait|pause)\s+(\d+(?:\.\d+)?)\s*(milliseconds|millisecond|ms|seconds|second|secs|sec|s)?$/i.exec(trimmed);
  if (wait) {
    const amount = Number(wait[1]);
    const unit = (wait[2] || 's').toLowerCase();
    const ms = unit === 'ms' || unit.startsWith('millisecond') ? Math.round(amount) : Math.round(amount * 1000);
    return { type: 'wait', ms, label: ms % 1000 === 0 ? `Wait ${ms / 1000}s` : `Wait ${ms}ms` };
  }

  const navigate = /^(?:go\s+to|navigate(?:\s+to)?|browse(?:\s+to)?|open\s+url)\s+(.+)$/i.exec(trimmed);
  if (navigate) return navigation(navigate[1]);

  if (/^https?:\/\//i.test(trimmed)) return navigation(trimmed);

  const typed = /^(?:type|write)\s+([\s\S]+)$/i.exec(trimmed);
  if (typed) {
    const text = stripQuotes(typed[1].trim());
    if (!text) return { error: 'There is nothing to type.' };
    const shown = text.length > 80 ? `${text.slice(0, 77)}...` : text;
    return { type: 'type_text', text, label: `Type "${shown}"` };
  }

  const click = /^(?:click|tap)\s+(.+)$/i.exec(trimmed);
  if (click) return parseClick(click[1]);

  const pressed = /^(?:press|hit|hotkey|shortcut)\s+(.+)$/i.exec(trimmed);
  if (pressed) return parseKeys(pressed[1]);

  const opened = /^(?:open|launch|start)\s+(.+)$/i.exec(trimmed);
  if (opened) return parseOpen(opened[1]);

  return null;
}

/** @param {string} raw */
function navigation(raw) {
  try {
    const url = normalizeHttpUrl(raw);
    return { type: 'navigate', url, label: `Navigate to ${url}` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Bad URL' };
  }
}

/** @param {string} raw */
function parseOpen(raw) {
  let name = raw.trim().replace(/^(?:the|app|application)\s+/i, '').replace(/[.!?]+$/, '');
  if (/^[a-z][a-z0-9+.-]*:/i.test(name) || /^https?:\/\//i.test(name) || /^[\w.-]+\.[a-z]{2,}(?:[/:?]|$)/i.test(name)) {
    return navigation(name);
  }
  const app = normalizeApp(name);
  if (!app) return { error: `App isn't supported yet: ${name}. Try Notes, Calculator, Browser, Chrome, Safari, or Terminal.` };
  return { type: 'open_app', app, label: `Open ${APP_LABEL[app]}` };
}

/** @param {string} raw */
function parseClick(raw) {
  let phrase = raw.trim().replace(/^(?:on|at)\s+/i, '');
  const coord = /^(?:at\s+)?\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?$/i.exec(phrase)
    || /^(?:at\s+)?(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/i.exec(phrase)
    || /x\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*,?\s*y\s*[:=]?\s*(-?\d+(?:\.\d+)?)/i.exec(phrase);
  if (coord) {
    const x = Number(coord[1]);
    const y = Number(coord[2]);
    return {
      type: 'click',
      x,
      y,
      target: null,
      name: null,
      label: `Click (${Math.round(x)}, ${Math.round(y)})`,
    };
  }
  const named = namedTarget(phrase);
  if (named) {
    return { type: 'click', x: null, y: null, target: named.target, name: named.label, label: `Click ${named.label}` };
  }
  const clean = phrase.replace(/^(?:the|a|an)\s+/i, '').replace(/[.!?]+$/, '');
  return { type: 'click', x: null, y: null, target: null, name: clean, label: `Click "${clean}"` };
}

/** @param {string} phrase */
function namedTarget(phrase) {
  const p = phrase.toLowerCase().replace(/^(?:the|a|an)\s+/, '').replace(/[.!?]+$/, '').trim();
  /** @type {[RegExp, string, string][]} */
  const table = [
    [/^(?:notes|note)(?:\s+(?:icon|app))?$/, 'notes-icon', 'Notes icon'],
    [/^(?:calculator|calc)(?:\s+(?:icon|app))?$/, 'calculator-icon', 'Calculator icon'],
    [/^(?:browser|chrome|safari)(?:\s+(?:icon|app))?$/, 'browser-icon', 'Browser icon'],
    [/^(?:terminal|term|console)(?:\s+(?:icon|app))?$/, 'terminal-icon', 'Terminal icon'],
    [/^(?:close|close button)$/, 'close-button', 'Close button'],
    [/^(?:url bar|address bar|omnibox)$/, 'url-bar', 'Address bar'],
    [/^(?:equals|equal|=)$/, 'calc-=', 'Equals'],
    [/^(?:plus|\+)$/, 'calc-+', 'Plus'],
    [/^(?:minus|-)$/, 'calc--', 'Minus'],
    [/^(?:times|multiply|\*|x)$/, 'calc-*', 'Multiply'],
    [/^(?:divide|\/)$/, 'calc-/', 'Divide'],
    [/^(?:dot|decimal|point|\.)$/, 'calc-.', 'Decimal'],
    [/^(?:clear|c)$/, 'calc-C', 'Clear'],
  ];
  for (const [pattern, target, label] of table) {
    if (pattern.test(p)) return { target, label };
  }
  const digit = /^([0-9])$/.exec(p);
  if (digit) return { target: `calc-${digit[1]}`, label: digit[1] };
  return null;
}

/** @param {string} raw */
function parseKeys(raw) {
  let spec = raw.trim().replace(/^(?:the|a)\s+/i, '').replace(/\s+key$/i, '');
  const cleaned = spec
    .toLowerCase()
    .replace(/command/g, 'meta')
    .replace(/\bcmd\b/g, 'meta')
    .replace(/control/g, 'ctrl')
    .replace(/option/g, 'alt')
    .replace(/\bopt\b/g, 'alt')
    .replace(/\breturn\b/g, 'enter')
    .replace(/\besc\b/g, 'escape');
  const keys = cleaned
    .split(/[\s+]+/)
    .map((part) => KEY_ALIAS[part] || part)
    .filter((part) => /^[a-z0-9]+$/.test(part));
  const mods = keys.filter((key) => MODS.has(key));
  const main = keys.filter((key) => !MODS.has(key));
  if (main.length !== 1) return null;
  if (mods.length === 0) {
    return { type: 'press_key', key: main[0], label: `Press ${titleKey(main[0])}` };
  }
  const combo = [...mods, main[0]];
  return { type: 'hotkey', keys: combo, label: hotkeyLabel(combo) };
}

/** @param {string[]} keys */
function hotkeyLabel(keys) {
  const names = { meta: 'Cmd', ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' };
  return `Hotkey ${keys.map((key) => names[key] || key.toUpperCase()).join('+')}`;
}

/** @param {string} key */
function titleKey(key) {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** @param {string} text */
function stripQuotes(text) {
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }
  return text;
}
