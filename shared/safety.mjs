import { normalizeHttpUrl } from './url.mjs';

const DESTRUCTIVE = [
  /\brm\s+-(?:[a-z]*r|r[a-z]*)\b/i,
  /\brm\s+--recursive\b/i,
  /\bsudo\s+rm\b/i,
  /\bmkfs(?:\.\w+)?\b/i,
  /\bdd\s+if=/i,
  /:\(\)\s*\{/,
  /\bformat\s+[a-z]:/i,
  /\bdel\s+\/[fsq]/i,
  /\brd\s+\/s\b/i,
  /\bRemove-Item\b[\s\S]{0,80}-Recurse/i,
  /\breg(?:istry)?\s+delete\b/i,
  /\bdiskpart\b/i,
  /\bchmod\s+-R\s+777\s+\//i,
  /\b(?:curl|wget)\b[\s\S]{0,120}\|\s*(?:sh|bash|zsh|pwsh|powershell)\b/i,
  /\b(?:shutdown|reboot|poweroff)\s+(?:-[a-zA-Z]+|\/[a-zA-Z]+|now)\b/i,
];

/**
 * @param {string} text
 */
export function destructiveReason(text) {
  for (const pattern of DESTRUCTIVE) {
    if (pattern.test(text)) {
      return 'Blocked a destructive command. Lightning will not type or run it.';
    }
  }
  return null;
}

/**
 * @param {any} action
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function assessAction(action) {
  if (!action || typeof action !== 'object') {
    return { ok: false, reason: 'Missing action' };
  }
  switch (action.type) {
    case 'open_app': {
      const allowed = ['notes', 'calculator', 'browser', 'chrome', 'safari', 'terminal'];
      if (!allowed.includes(action.app)) return { ok: false, reason: 'That app is not on the allowlist' };
      return { ok: true };
    }
    case 'type_text': {
      if (typeof action.text !== 'string' || action.text.length === 0) {
        return { ok: false, reason: 'Nothing to type' };
      }
      if (action.text.length > 2000) return { ok: false, reason: 'Text is longer than 2000 characters' };
      const danger = destructiveReason(action.text);
      if (danger) return { ok: false, reason: danger };
      return { ok: true };
    }
    case 'click': {
      if (action.target) return { ok: true };
      const x = action.x;
      const y = action.y;
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
        return {
          ok: false,
          reason: action.name ? `No click target named "${action.name}"` : 'Click needs a target or coordinates',
        };
      }
      if (x < 0 || y < 0 || x > 20000 || y > 20000) {
        return { ok: false, reason: 'Coordinates are out of range' };
      }
      return { ok: true };
    }
    case 'hotkey': {
      if (!Array.isArray(action.keys) || action.keys.length < 2 || action.keys.length > 4) {
        return { ok: false, reason: 'Hotkey needs modifiers and one key' };
      }
      if (action.keys.some((key) => typeof key !== 'string' || !/^[a-z0-9]+$/.test(key))) {
        return { ok: false, reason: 'Hotkey has an unsupported key' };
      }
      return { ok: true };
    }
    case 'press_key': {
      if (typeof action.key !== 'string' || !/^[a-z0-9]+$/.test(action.key)) {
        return { ok: false, reason: 'Unsupported key' };
      }
      return { ok: true };
    }
    case 'navigate': {
      if (typeof action.url !== 'string') return { ok: false, reason: 'Missing URL' };
      try {
        normalizeHttpUrl(action.url);
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : 'Bad URL' };
      }
      return { ok: true };
    }
    case 'wait': {
      if (typeof action.ms !== 'number' || !Number.isFinite(action.ms) || action.ms < 0 || action.ms > 30000) {
        return { ok: false, reason: 'Wait must be between 0 and 30 seconds' };
      }
      return { ok: true };
    }
    default:
      return { ok: false, reason: 'Unknown action' };
  }
}

/**
 * @param {any[]} actions
 */
export function reviewActions(actions) {
  if (!Array.isArray(actions)) return { ok: false, reason: 'Actions must be a list' };
  if (actions.length === 0) return { ok: false, reason: 'No actions to run' };
  if (actions.length > 20) return { ok: false, reason: 'Too many actions (max 20)' };
  return { ok: true };
}
