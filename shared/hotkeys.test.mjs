import assert from 'node:assert/strict';
import test from 'node:test';
import {
  F11_NOTE,
  acceleratorFromEvent,
  eventMatchesAccelerator,
  isSafeAccelerator,
  resolveRegistration,
  trayTemplate,
} from './hotkeys.mjs';
import { readSpeechEvent } from './speech.mjs';

test('F11 is the default and falls back when the OS holds it', () => {
  assert.match(F11_NOTE, /fullscreen/i);
  assert.match(F11_NOTE, /Ctrl\/Cmd\+Shift\+G/);
  const held = resolveRegistration('F11', (accelerator) => accelerator !== 'F11');
  assert.equal(held.active, 'CommandOrControl+Shift+G');
  assert.equal(held.fallback, true);
  const free = resolveRegistration('F11', () => true);
  assert.equal(free.active, 'F11');
  assert.equal(free.fallback, false);
  const none = resolveRegistration('F11', () => false);
  assert.equal(none.active, null);
});

test('accelerators match keyboard events and reject injection', () => {
  assert.equal(isSafeAccelerator('F11'), true);
  assert.equal(isSafeAccelerator('F10'), true);
  assert.equal(isSafeAccelerator('CommandOrControl+Shift+G'), true);
  assert.equal(isSafeAccelerator('Control+Alt+K'), true);
  assert.equal(isSafeAccelerator('F11; rm'), false);
  assert.equal(isSafeAccelerator('rm -rf'), false);
  assert.equal(eventMatchesAccelerator({ key: 'F11', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }, 'F11'), true);
  assert.equal(eventMatchesAccelerator({ key: 'g', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false }, 'CommandOrControl+Shift+G'), true);
  assert.equal(eventMatchesAccelerator({ key: 'g', ctrlKey: false, metaKey: true, shiftKey: true, altKey: false }, 'CommandOrControl+Shift+G'), true);
  assert.equal(eventMatchesAccelerator({ key: 'F11', shiftKey: true }, 'F11'), false);
  assert.equal(acceleratorFromEvent({ key: 'F11' }), 'F11');
  assert.equal(acceleratorFromEvent({ key: 'g', ctrlKey: true, shiftKey: true }), 'CommandOrControl+Shift+G');
  assert.equal(acceleratorFromEvent({ key: 'Shift' }), null);
});

test('tray menu uses the desktop labels', () => {
  const menu = trayTemplate({ onCall() {}, onToggle() {}, onSettings() {}, onQuit() {} });
  assert.deepEqual(
    menu.map((item) => item.label).filter(Boolean),
    ['Call Grok Now', 'Show/Hide Floating Button', 'Hotkey Settings', 'Quit'],
  );
});

test('speech results only return new finals', () => {
  const read = readSpeechEvent({
    resultIndex: 1,
    results: [
      { 0: { transcript: 'open notes' }, isFinal: true },
      { 0: { transcript: ' and type hi' }, isFinal: true },
      { 0: { transcript: ' there' }, isFinal: false },
    ],
  });
  assert.deepEqual(read.finals, [' and type hi']);
  assert.equal(read.interim, ' there');
});
