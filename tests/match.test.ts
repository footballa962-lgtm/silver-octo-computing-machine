import assert from 'node:assert/strict';
import { generateRoster } from '../src/sim/roster.ts';
import { emptyInput, Match } from '../src/sim/match.ts';

const home = generateRoster('BUF', 2026);
const away = generateRoster('KC', 2026);

function make() {
  return new Match({
    homeId: 'BUF',
    awayId: 'KC',
    userTeam: 'BUF',
    playoff: false,
    weather: 'clear',
    playClockMax: 40,
    seed: 7,
    homeRoster: home,
    awayRoster: away,
    oc: 2,
    dc: 2,
    hc: 2,
  });
}

const phases = new Set(['kickoff', 'return', 'celebrate', 'playcall', 'presnap', 'live', 'choice', 'try', 'meter', 'sim', 'halftime', 'quarter', 'ot', 'gameover', 'paused']);

let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log('ok ', name);
  } catch (err) {
    failed++;
    console.error('FAIL', name);
    console.error(err);
  }
}

test('kickoff resolves into a drive without throwing', () => {
  const m = make();
  const input = emptyInput();
  let saw = false;
  for (let i = 0; i < 900; i++) {
    m.update(1 / 60, input);
    assert.ok(phases.has(m.phase), m.phase);
    if (m.phase === 'playcall' || m.phase === 'sim' || m.phase === 'return') saw = true;
    if (m.phase === 'playcall' || m.phase === 'sim') break;
  }
  assert.ok(saw, `stuck in ${m.phase}`);
  const v = m.view();
  assert.equal(v.homeId, 'BUF');
  assert.ok(v.feed.length > 0);
});

test('a scripted run play ends and keeps a legal down', () => {
  const m = make();
  m.testDrive(25);
  assert.equal(m.phase, 'playcall');
  m.choosePlay('inside-zone');
  m.snap();
  const input = emptyInput();
  input.moveY = 1;
  input.sprint = true;
  for (let i = 0; i < 700; i++) {
    if (i === 20) input.juke = true;
    else input.juke = false;
    if (i === 40) input.stiff = true;
    else input.stiff = false;
    m.update(1 / 60, input);
    if (m.phase !== 'live' && m.phase !== 'celebrate' && m.phase !== 'presnap') break;
  }
  for (let i = 0; i < 180; i++) m.update(1 / 60, emptyInput());
  const v = m.view();
  assert.ok(phases.has(m.phase));
  assert.ok(v.down >= 1 && v.down <= 4);
  assert.ok(v.yardLine > 0 && v.yardLine < 100);
  assert.ok(Number.isFinite(v.clock));
});

test('a drag-throw does not crash', () => {
  const m = make();
  m.testDrive(40);
  m.choosePlay('slant-flat');
  m.snap();
  const input = emptyInput();
  for (let i = 0; i < 30; i++) m.update(1 / 60, input);
  if (m.phase === 'live') {
    input.aimX = m.view().losX + 12;
    input.aimY = 18;
    input.release = true;
    m.update(1 / 60, input);
    input.release = false;
    input.aimX = null;
  }
  for (let i = 0; i < 500; i++) m.update(1 / 60, emptyInput());
  assert.ok(phases.has(m.phase));
  assert.ok(m.view().score.BUF >= 0);
});

test('cpu drive and rest-of-game stay finite', () => {
  const m = make();
  m.testDrive(30);
  m.choosePlay('punt');
  m.snap();
  m.kickTap();
  for (let i = 0; i < 400; i++) {
    m.update(1 / 60, emptyInput());
    if (m.phase === 'sim') m.skipSim();
  }
  m.simRest();
  assert.equal(m.phase, 'gameover');
  assert.ok(m.view().score.BUF >= 0);
  assert.ok(m.view().score.KC >= 0);
});

if (failed) {
  console.error(failed, 'failed');
  process.exit(1);
}
console.log('match smoke ok');
