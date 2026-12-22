import assert from 'node:assert/strict';
import {
  applyKickoff,
  applyLiveResult,
  applyPenalty,
  callTimeout,
  completeTry,
  createOpeningState,
  defenseAcceptsHolding,
  fieldGoalDistance,
  formatDown,
  formatSpot,
  missedFieldGoalX,
  penalize,
  tickGameClock,
  touchbackX,
  yardsToGoal,
} from '../src/sim/rules.ts';
import { buildSchedule, conferenceSeeds, computeStandings, createBracket, refreshBracket, scheduleAudit } from '../src/sim/season.ts';

let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok  ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`);
    console.error(err);
  }
}

const abbr = (id: string) => id;

function drive(over?: Partial<ReturnType<typeof createOpeningState>>) {
  const s = createOpeningState({ homeId: 'BUF', awayId: 'KC', openingReceiver: 'BUF' });
  s.yardLine = 25;
  s.down = 1;
  s.toGo = 10;
  s.direction = 1;
  s.possession = 'BUF';
  return Object.assign(s, over ?? {});
}

test('10 yards is a fresh set of downs', () => {
  const res = applyLiveResult(drive(), { type: 'advance', endX: 35, oob: false });
  assert.equal(res.state.down, 1);
  assert.equal(res.state.toGo, 10);
  assert.equal(res.state.yardLine, 35);
  assert.equal(res.banner?.big, 'FIRST DOWN');
  assert.equal(res.state.clockRunning, true);
});

test('short gain burns a down', () => {
  const res = applyLiveResult(drive({ down: 2, toGo: 8 }), { type: 'advance', endX: 28, oob: false });
  assert.equal(res.state.down, 3);
  assert.equal(Math.round(res.state.toGo), 5);
  assert.equal(res.state.possession, 'BUF');
});

test('fourth-down stop is a turnover', () => {
  const res = applyLiveResult(drive({ down: 4, toGo: 2 }), { type: 'advance', endX: 26, oob: false });
  assert.equal(res.state.possession, 'KC');
  assert.equal(res.state.down, 1);
  assert.equal(res.banner?.big, 'TURNOVER');
});

test('goal-line plane is a touchdown and the try is untimed', () => {
  const res = applyLiveResult(drive({ yardLine: 96, toGo: 4 }), { type: 'td' });
  assert.equal(res.state.score.BUF, 6);
  assert.equal(res.next, 'try');
  const after = completeTry(res.state, true, false);
  assert.equal(after.state.score.BUF, 7);
  assert.equal(after.next, 'kickoff');
  assert.equal(after.state.kickoffBy, 'BUF');
});

test('two-point conversion adds two', () => {
  const td = applyLiveResult(drive({ yardLine: 98, toGo: 2 }), { type: 'td' });
  const after = completeTry(td.state, true, true);
  assert.equal(after.state.score.BUF, 8);
});

test('sack in the end zone is a safety and a free kick', () => {
  const res = applyLiveResult(drive({ yardLine: 3, toGo: 10 }), { type: 'advance', endX: -1, oob: false, sack: true });
  assert.equal(res.state.score.KC, 2);
  assert.equal(res.state.score.BUF, 0);
  assert.equal(res.next, 'kickoff');
  assert.equal(res.state.freeKick, true);
  assert.equal(res.state.kickoffBy, 'BUF');
});

test('incomplete pass stops the clock and keeps the spot', () => {
  const res = applyLiveResult(drive({ down: 1, clockRunning: true }), { type: 'incomplete' });
  assert.equal(res.state.down, 2);
  assert.equal(res.state.yardLine, 25);
  assert.equal(res.state.clockRunning, false);
});

test('out of bounds stops the clock only in the last two of Q2 and last five of Q4', () => {
  const early = applyLiveResult(drive({ quarter: 4, clock: 400 }), { type: 'advance', endX: 30, oob: true });
  assert.equal(early.state.clockRunning, true);
  const late = applyLiveResult(drive({ quarter: 4, clock: 240 }), { type: 'advance', endX: 30, oob: true });
  assert.equal(late.state.clockRunning, false);
  const q2 = applyLiveResult(drive({ quarter: 2, clock: 90 }), { type: 'advance', endX: 28, oob: true });
  assert.equal(q2.state.clockRunning, false);
  const q3 = applyLiveResult(drive({ quarter: 3, clock: 80 }), { type: 'advance', endX: 30, oob: true });
  assert.equal(q3.state.clockRunning, true);
});

test('first down inside two minutes stops the clock', () => {
  const res = applyLiveResult(drive({ quarter: 2, clock: 80 }), { type: 'advance', endX: 36, oob: false });
  assert.equal(res.state.down, 1);
  assert.equal(res.state.clockRunning, false);
});

test('two-minute warning freezes the clock on the nose', () => {
  const s = drive({ quarter: 2, clock: 125, clockRunning: true });
  const t = tickGameClock(s, 10, false);
  assert.equal(t.twoMinute, true);
  assert.equal(t.state.clock, 120);
  assert.equal(t.state.clockRunning, false);
});

test('clock expiry in Q2 is halftime and the opening receiver kicks', () => {
  const res = applyLiveResult(drive({ quarter: 2, clock: 0, down: 2 }), { type: 'incomplete' });
  assert.equal(res.next, 'halftime');
  assert.equal(res.state.quarter, 3);
  assert.equal(res.state.clock, 900);
  assert.equal(res.state.homeDefendsLow, false);
  assert.equal(res.state.kickoffBy, 'BUF');
  assert.equal(res.state.timeouts.BUF, 3);
});

test('a tie after regulation starts overtime', () => {
  const s = drive({ quarter: 4, clock: 0 });
  s.score.BUF = 17;
  s.score.KC = 17;
  const res = applyLiveResult(s, { type: 'incomplete' });
  assert.equal(res.next, 'ot');
  assert.equal(res.state.clock, 600);
  assert.equal(res.state.timeouts.KC, 2);
});

test('playoff overtime is fifteen minutes', () => {
  const s = drive({ quarter: 4, clock: 0, playoff: true });
  s.score.BUF = 20;
  s.score.KC = 20;
  const res = applyLiveResult(s, { type: 'punt', endX: 40, touchback: true });
  assert.equal(res.next, 'ot');
  assert.equal(res.state.clock, 900);
});

test('regular-season overtime: opening touchdown ends it, a field goal does not', () => {
  const s = drive({ quarter: 5, clock: 400 });
  s.ot = { gotBall: {}, sudden: false, untimed: false };
  s.score.BUF = 20;
  s.score.KC = 20;
  const td = applyLiveResult(s, { type: 'td' });
  const done = completeTry(td.state, true, false);
  assert.equal(done.next, 'gameover');
  assert.equal(done.state.winner, 'BUF');

  const fg = applyLiveResult(s, { type: 'field-goal', good: true });
  assert.equal(fg.next, 'kickoff');
  assert.equal(fg.state.over, false);
  assert.equal(fg.state.score.BUF, 23);
});

test('playoff overtime gives the other team a possession after a touchdown', () => {
  const s = drive({ quarter: 5, clock: 30, playoff: true });
  s.ot = { gotBall: {}, sudden: false, untimed: false };
  s.score.BUF = 10;
  s.score.KC = 10;
  const td = applyLiveResult(s, { type: 'td' });
  const next = completeTry(td.state, true, false);
  assert.equal(next.state.over, false);
  assert.equal(next.next, 'kickoff');
});

test('a pick-six in overtime ends the game', () => {
  const s = drive({ quarter: 5, clock: 500 });
  s.ot = { gotBall: {}, sudden: false, untimed: false };
  s.score.BUF = 7;
  s.score.KC = 7;
  const pick = applyLiveResult(s, { type: 'interception', endX: 40, returnTd: true });
  assert.equal(pick.state.score.KC, 13);
  const done = completeTry(pick.state, true, false);
  assert.equal(done.next, 'gameover');
  assert.equal(done.state.winner, 'KC');
});

test('attacking the other way still converts a first down', () => {
  const s = drive({ yardLine: 75, possession: 'KC', down: 1, toGo: 10 });
  s.homeDefendsLow = true;
  s.direction = -1;
  const res = applyLiveResult(s, { type: 'advance', endX: 64, oob: false });
  assert.equal(res.state.possession, 'KC');
  assert.equal(res.state.down, 1);
  assert.equal(res.state.yardLine, 64);
});

test('penalties: false start, half the distance, DPI, roughing, grounding', () => {
  const fs = applyPenalty(drive({ down: 2, toGo: 7, yardLine: 40 }), { kind: 'false-start' });
  assert.equal(fs.state.yardLine, 35);
  assert.equal(fs.state.down, 2);
  assert.equal(Math.round(fs.state.toGo), 12);

  const half = penalize(6, 1, -10);
  assert.ok(Math.abs(half - 3) < 0.01);

  const back = penalize(60, -1, -5);
  assert.equal(back, 65);

  const dpi = applyPenalty(drive({ down: 3, toGo: 20, yardLine: 40 }), { kind: 'dpi', foulX: 78 });
  assert.equal(dpi.state.down, 1);
  assert.equal(dpi.state.yardLine, 78);
  assert.equal(dpi.state.toGo, 10);

  const endZone = applyPenalty(drive({ yardLine: 60 }), { kind: 'dpi', foulX: 104 });
  assert.equal(endZone.state.yardLine, 99);
  assert.equal(endZone.state.toGo, 1);

  const rtp = applyPenalty(drive({ down: 3, toGo: 25, yardLine: 40 }), { kind: 'roughing' });
  assert.equal(rtp.state.down, 1);
  assert.equal(rtp.state.yardLine, 55);

  const ground = applyPenalty(drive({ down: 2, toGo: 8, yardLine: 40 }), { kind: 'grounding', inEndZone: false });
  assert.equal(ground.state.down, 3);
  assert.equal(ground.state.yardLine, 30);

  const fourth = applyPenalty(drive({ down: 4, toGo: 4, yardLine: 48 }), { kind: 'grounding', inEndZone: false });
  assert.equal(fourth.state.possession, 'KC');

  const safety = applyPenalty(drive({ yardLine: 8 }), { kind: 'grounding', inEndZone: true });
  assert.equal(safety.state.score.KC, 2);
  assert.equal(safety.next, 'kickoff');
});

test('facemask is fifteen yards and a first down from the end of the play', () => {
  const res = applyPenalty(drive({ down: 2, toGo: 10, yardLine: 30 }), { kind: 'facemask', endX: 34 });
  assert.equal(res.state.down, 1);
  assert.equal(res.state.yardLine, 49);
});

test('a defensive foul at 0:00 grants one untimed down', () => {
  const res = applyPenalty(drive({ quarter: 4, clock: 0, down: 3, toGo: 6 }), { kind: 'offsides' });
  assert.equal(res.state.periodUntimed, true);
  assert.equal(res.state.over, false);
  assert.equal(res.next, 'drive');
});

test('kickoff touchback is the 30 and a punt touchback is the 20', () => {
  assert.equal(touchbackX('BUF', 'BUF', 'KC', true, 'kickoff'), 30);
  assert.equal(touchbackX('KC', 'BUF', 'KC', true, 'punt'), 80);
  const tb = applyKickoff(drive(), { receiving: 'BUF', x: 5, touchback: true });
  assert.equal(tb.state.yardLine, 30);
  assert.equal(tb.state.possession, 'BUF');
  assert.equal(tb.banner?.big, 'TOUCHBACK');
});

test('missed field goal inside the 20 comes out to the 20', () => {
  assert.equal(missedFieldGoalX(92, 1), 80);
  assert.equal(missedFieldGoalX(70, 1), 70);
  assert.equal(fieldGoalDistance(85, 1), 32);
  const miss = applyLiveResult(drive({ yardLine: 92, down: 4, toGo: 8 }), { type: 'field-goal', good: false });
  assert.equal(miss.state.possession, 'KC');
  assert.equal(miss.state.yardLine, 80);
});

test('timeouts stop the clock and are finite', () => {
  const s = drive({ clockRunning: true });
  const a = callTimeout(s, 'BUF');
  assert.ok(a);
  assert.equal(a!.timeouts.BUF, 2);
  assert.equal(a!.clockRunning, false);
  a!.timeouts.BUF = 0;
  assert.equal(callTimeout(a!, 'BUF'), null);
});

test('copy and spot helpers', () => {
  assert.equal(formatDown(1, 10, 75), '1st & 10');
  assert.equal(formatDown(2, 4, 4), '2nd & Goal');
  assert.equal(formatSpot(25, 'BUF', 'KC', true, abbr), 'BUF 25');
  assert.equal(formatSpot(80, 'BUF', 'KC', true, abbr), 'KC 20');
  assert.equal(yardsToGoal(80, 1), 20);
  assert.equal(defenseAcceptsHolding(12, false, false), true);
  assert.equal(defenseAcceptsHolding(-14, false, false), false);
  assert.equal(defenseAcceptsHolding(40, true, false), false);
});

test('seventeen-game schedule is a real matching for several seasons', () => {
  for (const year of [2026, 2027, 2028, 2029, 2030]) {
    const errors = scheduleAudit(year);
    assert.deepEqual(errors, [], `year ${year}: ${errors.join('; ')}`);
  }
  const weeks = buildSchedule(2026);
  assert.equal(weeks.length, 18);
  assert.equal(weeks[8].bye, true);
});

test('playoff bracket is fourteen teams and reseeds', () => {
  const weeks = buildSchedule(2026);
  for (const w of weeks) {
    if (w.bye) continue;
    for (const g of w.games) {
      g.played = true;
      const edge = g.home.charCodeAt(0) + g.away.charCodeAt(0);
      g.homeScore = 17 + (edge % 11);
      g.awayScore = 14 + (edge % 7);
      if ((edge + g.home.charCodeAt(1)) % 5 === 0) g.awayScore = g.homeScore + 3;
    }
  }
  const table = computeStandings(weeks);
  const afc = conferenceSeeds(weeks, table, 'AFC');
  const nfc = conferenceSeeds(weeks, table, 'NFC');
  assert.equal(afc.length, 7);
  assert.equal(nfc.length, 7);
  assert.equal(new Set([...afc, ...nfc]).size, 14);
  const bracket = createBracket(weeks);
  assert.equal(bracket.slots.filter((s) => s.round === 'wild').length, 6);
  for (const g of bracket.slots.filter((s) => s.round === 'wild')) {
    g.homeScore = 24;
    g.awayScore = 17;
    g.winner = g.home;
  }
  refreshBracket(bracket);
  const div = bracket.slots.filter((s) => s.round === 'div' && s.conf === 'AFC');
  assert.ok(div[0].home && div[0].away);
  assert.equal(div[0].seedHome, 1);
});

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall tests passed');
