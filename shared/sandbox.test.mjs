import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLES, NOTES_ICON_POINT } from './examples.mjs';
import { parseCommand } from './parser.mjs';
import { applyAction, applyPlan, calcLayout, center, createDesktop, hitTest } from './sandbox.mjs';

test('opens Notes and types, keeping the word and', () => {
  const parsed = parseCommand('open Notes and type hello world');
  const { state, results } = applyPlan(createDesktop(), parsed.actions);
  assert.ok(results.every((result) => result.ok));
  assert.equal(state.windows.notes.open, true);
  assert.equal(state.windows.notes.text, 'hello world');
  assert.equal(state.focus, 'notes');

  const kept = applyPlan(createDesktop(), parseCommand('open notes and type hello and goodbye').actions);
  assert.equal(kept.state.windows.notes.text, 'hello and goodbye');
});

test('clicking the Notes icon coordinates opens Notes', () => {
  const { x, y } = NOTES_ICON_POINT;
  assert.equal(hitTest(createDesktop(), x, y).kind, 'icon');
  const clicked = applyAction(createDesktop(), { type: 'click', x, y, target: null, name: null, label: 'Click' });
  assert.equal(clicked.result.ok, true);
  assert.equal(clicked.state.windows.notes.open, true);
});

test('calculator evaluates 12+7= and a clicked 7', () => {
  let state = applyAction(createDesktop(), { type: 'open_app', app: 'calculator', label: 'Open Calculator' }).state;
  state = applyAction(state, { type: 'type_text', text: '12+7=', label: 'Type' }).state;
  assert.equal(state.windows.calculator.display, '19');

  const fresh = applyAction(createDesktop(), { type: 'open_app', app: 'calculator', label: 'Open Calculator' }).state;
  const seven = calcLayout(fresh.windows.calculator).find((key) => key.key === '7');
  const point = center(seven);
  const pressed = applyAction(fresh, { type: 'click', x: point.x, y: point.y, target: null, name: null, label: 'Click' });
  assert.equal(pressed.state.windows.calculator.display, '7');
});

test('navigation loads a sandbox page and terminal runs date', () => {
  const browser = applyPlan(createDesktop(), parseCommand('Open Browser and go to https://example.com').actions);
  assert.equal(browser.state.windows.browser.open, true);
  assert.equal(browser.state.windows.browser.loadedUrl, 'https://example.com/');
  assert.equal(browser.state.windows.browser.title, 'Example Domain');

  const terminal = applyPlan(createDesktop(), parseCommand('Open Terminal, type date, and press enter').actions);
  assert.ok(terminal.results.every((result) => result.ok));
  assert.match(terminal.state.windows.terminal.lines.at(-1), /^\d{4}-\d{2}-\d{2}T/);
});

test('save and close hotkeys affect the focused window', () => {
  const typed = applyPlan(createDesktop(), parseCommand('open notes and type hello then press ctrl+s').actions);
  assert.equal(typed.state.windows.notes.saved, true);
  const closed = applyAction(typed.state, { type: 'hotkey', keys: ['meta', 'w'], label: 'Close' });
  assert.equal(closed.state.windows.notes.open, false);
});

test('destructive text is blocked before it reaches the desk', () => {
  const blocked = applyAction(createDesktop(), { type: 'type_text', text: 'rm -rf /', label: 'Type' });
  assert.equal(blocked.result.ok, false);
  assert.equal(blocked.state.windows.notes.open, false);
});

test('example chips all run on a fresh desk', () => {
  for (const example of EXAMPLES) {
    const parsed = parseCommand(example);
    const ran = applyPlan(createDesktop(), parsed.actions);
    assert.ok(ran.results.every((result) => result.ok), `${example} ${ran.results.map((result) => result.detail).join(' | ')}`);
  }
});
