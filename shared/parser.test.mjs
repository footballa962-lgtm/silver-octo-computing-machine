import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLES } from './examples.mjs';
import { parseCommand, splitClauses } from './parser.mjs';
import { assessAction } from './safety.mjs';

test('splits chained commands and keeps text that contains and', () => {
  assert.deepEqual(splitClauses('open Notes and type hello world'), ['open Notes', 'type hello world']);
  assert.deepEqual(splitClauses('type hello and goodbye'), ['type hello and goodbye']);
  assert.deepEqual(splitClauses('open Notes and type hello and goodbye'), ['open Notes', 'type hello and goodbye']);
  assert.deepEqual(splitClauses('Open Terminal, type date, and press enter'), ['Open Terminal', 'type date', 'press enter']);
  assert.deepEqual(splitClauses('wait 1 second then open notes'), ['wait 1 second', 'open notes']);
  assert.deepEqual(splitClauses('click at (60, 91)'), ['click at (60, 91)']);
});

test('parses the desktop actions', () => {
  const notes = parseCommand('open Notes and type hello world');
  assert.equal(notes.warnings.length, 0);
  assert.equal(notes.actions[0].type, 'open_app');
  assert.equal(notes.actions[0].app, 'notes');
  assert.equal(notes.actions[1].type, 'type_text');
  assert.equal(notes.actions[1].text, 'hello world');

  const typed = parseCommand('open notes and type hello and goodbye');
  assert.equal(typed.actions[1].text, 'hello and goodbye');

  assert.equal(parseCommand('launch Calculator').actions[0].app, 'calculator');
  assert.equal(parseCommand('start Terminal').actions[0].app, 'terminal');
  assert.equal(parseCommand('open Safari').actions[0].app, 'safari');
  assert.equal(parseCommand('open Google Chrome').actions[0].app, 'chrome');
  assert.equal(parseCommand('open Browser').actions[0].app, 'browser');

  const click = parseCommand('click at (120, 80)');
  assert.equal(click.actions[0].type, 'click');
  assert.equal(click.actions[0].x, 120);
  assert.equal(click.actions[0].y, 80);

  const named = parseCommand('click the notes icon');
  assert.equal(named.actions[0].target, 'notes-icon');

  assert.equal(parseCommand('press enter').actions[0].type, 'press_key');
  assert.equal(parseCommand('press enter').actions[0].key, 'enter');
  assert.deepEqual(parseCommand('press command s').actions[0].keys, ['meta', 's']);
  assert.deepEqual(parseCommand('hotkey ctrl+shift+n').actions[0].keys, ['ctrl', 'shift', 'n']);
  assert.equal(parseCommand('Press Ctrl+S').actions[0].type, 'hotkey');

  const url = parseCommand('go to https://example.com');
  assert.equal(url.actions[0].type, 'navigate');
  assert.equal(url.actions[0].url, 'https://example.com/');
  assert.equal(parseCommand('navigate to example.com').actions[0].type, 'navigate');
  assert.equal(parseCommand('open https://example.com').actions[0].type, 'navigate');

  assert.equal(parseCommand('wait 2 seconds').actions[0].ms, 2000);
  assert.equal(parseCommand('wait 500 ms').actions[0].ms, 500);
  assert.equal(parseCommand('pause 1s').actions[0].ms, 1000);

  const chain = parseCommand('open notes; type hi; then wait 1 second');
  assert.deepEqual(chain.actions.map((action) => action.type), ['open_app', 'type_text', 'wait']);
});

test('warns on empty, unknown, and unsupported apps', () => {
  assert.equal(parseCommand('   ').actions.length, 0);
  assert.match(parseCommand('dance party').warnings[0], /Could not parse/);
  assert.match(parseCommand('open Finder').warnings[0], /isn't supported/);
  assert.equal(parseCommand('open Finder').actions.length, 0);
});

test('every example chip parses', () => {
  for (const example of EXAMPLES) {
    const parsed = parseCommand(example);
    assert.ok(parsed.actions.length > 0, example);
    assert.equal(parsed.warnings.length, 0, example);
  }
});

test('safety blocks destructive typing and allows ordinary sentences', () => {
  assert.equal(assessAction({ type: 'type_text', text: 'hello world' }).ok, true);
  assert.equal(assessAction({ type: 'type_text', text: 'format the title' }).ok, true);
  assert.equal(assessAction({ type: 'type_text', text: 'please reboot later' }).ok, true);
  assert.equal(assessAction({ type: 'type_text', text: 'rm -rf /tmp/x' }).ok, false);
  assert.equal(assessAction({ type: 'type_text', text: 'sudo rm ~/file' }).ok, false);
  assert.equal(assessAction({ type: 'navigate', url: 'javascript:alert(1)' }).ok, false);
  assert.equal(assessAction({ type: 'navigate', url: 'file:///etc/passwd' }).ok, false);
  assert.equal(assessAction({ type: 'click', x: -4, y: 10 }).ok, false);
  assert.equal(assessAction({ type: 'click', target: 'notes-icon' }).ok, true);
  assert.equal(assessAction({ type: 'wait', ms: 60000 }).ok, false);
  assert.equal(assessAction({ type: 'open_app', app: 'notes' }).ok, true);
  assert.equal(assessAction({ type: 'open_app', app: 'finder' }).ok, false);
});
