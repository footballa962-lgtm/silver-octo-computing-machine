/** @typedef {'notes'|'calculator'|'browser'|'chrome'|'safari'|'terminal'} AppId */

export const APP_LABEL = {
  notes: 'Notes',
  calculator: 'Calculator',
  browser: 'Browser',
  chrome: 'Chrome',
  safari: 'Safari',
  terminal: 'Terminal',
};

/** @type {Record<string, AppId>} */
const ALIAS = {
  notes: 'notes',
  note: 'notes',
  notepad: 'notes',
  textedit: 'notes',
  'text edit': 'notes',
  calculator: 'calculator',
  calc: 'calculator',
  browser: 'browser',
  web: 'browser',
  'web browser': 'browser',
  chrome: 'chrome',
  'google chrome': 'chrome',
  safari: 'safari',
  terminal: 'terminal',
  term: 'terminal',
  console: 'terminal',
  shell: 'terminal',
  iterm: 'terminal',
  iterm2: 'terminal',
};

export const APP_IDS = Object.keys(APP_LABEL);

/**
 * @param {string} name
 * @returns {AppId | null}
 */
export function normalizeApp(name) {
  const key = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\.app$/, '')
    .replace(/^(?:the|app|application)\s+/, '')
    .replace(/[.!?]+$/, '')
    .trim();
  return ALIAS[key] || null;
}

/**
 * Browser, Chrome, and Safari share one sandbox window.
 * @param {string} app
 */
export function windowKind(app) {
  if (app === 'chrome' || app === 'safari' || app === 'browser') return 'browser';
  return app;
}
