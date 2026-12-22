/** Football bookkeeping: downs, clock, penalties, scoring, and overtime. */

export interface OtState {
  gotBall: Record<string, number>;
  sudden: boolean;
  untimed: boolean;
}

export interface FieldState {
  homeId: string;
  awayId: string;
  playoff: boolean;
  quarter: number;
  clock: number;
  half: 1 | 2;
  homeDefendsLow: boolean;
  twoMinuteFired: boolean;
  pendingTwoMinute: boolean;
  possession: string;
  down: number;
  toGo: number;
  yardLine: number;
  direction: 1 | -1;
  clockRunning: boolean;
  score: Record<string, number>;
  timeouts: Record<string, number>;
  openingReceiver: string;
  ot: OtState | null;
  over: boolean;
  tie: boolean;
  winner: string | null;
  pendingTry: boolean;
  tryTeam: string | null;
  tryDefensive: boolean;
  otCredit: string | null;
  kickoffBy: string | null;
  freeKick: boolean;
  /** One untimed down after a defensive foul as the clock hits 0:00. */
  periodUntimed: boolean;
}

export type LiveResult =
  | { type: 'advance'; endX: number; oob: boolean; sack?: boolean }
  | { type: 'incomplete' }
  | { type: 'fumble'; endX: number; lost: boolean; td?: boolean }
  | { type: 'interception'; endX: number; returnTd?: boolean }
  | { type: 'safety' }
  | { type: 'td' }
  | { type: 'field-goal'; good: boolean }
  | { type: 'punt'; endX: number; touchback: boolean }
  | { type: 'kneel' }
  | { type: 'spike' };

export type NextPhase = 'drive' | 'try' | 'kickoff' | 'halftime' | 'quarter' | 'gameover' | 'ot';

export interface Resolution {
  state: FieldState;
  next: NextPhase;
  banner?: { big: string; sub?: string };
  tags: string[];
}

export type Penalty =
  | { kind: 'false-start' | 'encroachment' | 'delay' | 'holding' | 'offsides' | 'roughing' }
  | { kind: 'grounding'; inEndZone: boolean }
  | { kind: 'dpi'; foulX: number }
  | { kind: 'facemask'; endX: number };

export function cloneState(s: FieldState): FieldState {
  return {
    ...s,
    score: { ...s.score },
    timeouts: { ...s.timeouts },
    ot: s.ot ? { gotBall: { ...s.ot.gotBall }, sudden: s.ot.sudden, untimed: s.ot.untimed } : null,
  };
}

export function otherTeam(homeId: string, awayId: string, team: string): string {
  return team === homeId ? awayId : homeId;
}

export function offenseDirection(s: Pick<FieldState, 'possession' | 'homeId' | 'homeDefendsLow'>): 1 | -1 {
  const homeHasBall = s.possession === s.homeId;
  if (homeHasBall) return s.homeDefendsLow ? 1 : -1;
  return s.homeDefendsLow ? -1 : 1;
}

export function yardsToGoal(x: number, dir: 1 | -1): number {
  return dir === 1 ? 100 - x : x;
}

export function yardsToOwnGoal(x: number, dir: 1 | -1): number {
  return dir === 1 ? x : 100 - x;
}

export function isTouchdown(x: number, dir: 1 | -1): boolean {
  return dir === 1 ? x >= 100 : x <= 0;
}

export function isOwnEndZone(x: number, dir: 1 | -1): boolean {
  return dir === 1 ? x <= 0 : x >= 100;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function formatDown(down: number, toGo: number, ytg: number): string {
  const names = ['1st', '2nd', '3rd', '4th'];
  const d = names[down - 1] ?? `${down}th`;
  if (toGo >= ytg - 0.25) return `${d} & Goal`;
  if (toGo < 1) return `${d} & Inches`;
  return `${d} & ${Math.round(toGo)}`;
}

export function formatSpot(
  x: number,
  homeId: string,
  awayId: string,
  homeDefendsLow: boolean,
  abbr: (id: string) => string,
): string {
  if (Math.abs(x - 50) < 0.6) return '50';
  const lowTeam = homeDefendsLow ? homeId : awayId;
  const highTeam = homeDefendsLow ? awayId : homeId;
  if (x <= 50) return `${abbr(lowTeam)} ${Math.max(1, Math.round(x))}`;
  return `${abbr(highTeam)} ${Math.max(1, Math.round(100 - x))}`;
}

export function fieldGoalDistance(los: number, dir: 1 | -1): number {
  return Math.round(yardsToGoal(los, dir) + 17);
}

export function missedFieldGoalX(los: number, dir: 1 | -1): number {
  const ytg = yardsToGoal(los, dir);
  if (ytg < 20) return dir === 1 ? 80 : 20;
  return los;
}

export function touchbackX(
  receiving: string,
  homeId: string,
  awayId: string,
  homeDefendsLow: boolean,
  kind: 'kickoff' | 'punt',
): number {
  const yards = kind === 'kickoff' ? 30 : 20;
  const defendsLow = (receiving === homeId) === homeDefendsLow;
  return defendsLow ? yards : 100 - yards;
}

export function patLos(dir: 1 | -1): number {
  return dir === 1 ? 85 : 15;
}

export function twoPointLos(dir: 1 | -1): number {
  return dir === 1 ? 98 : 2;
}

export function createOpeningState(opts: {
  homeId: string;
  awayId: string;
  openingReceiver: string;
  playoff?: boolean;
}): FieldState {
  const s: FieldState = {
    homeId: opts.homeId,
    awayId: opts.awayId,
    playoff: !!opts.playoff,
    quarter: 1,
    clock: 15 * 60,
    half: 1,
    homeDefendsLow: true,
    twoMinuteFired: false,
    pendingTwoMinute: false,
    possession: opts.openingReceiver,
    down: 1,
    toGo: 10,
    yardLine: 30,
    direction: 1,
    clockRunning: false,
    score: { [opts.homeId]: 0, [opts.awayId]: 0 },
    timeouts: { [opts.homeId]: 3, [opts.awayId]: 3 },
    openingReceiver: opts.openingReceiver,
    ot: null,
    over: false,
    tie: false,
    winner: null,
    pendingTry: false,
    tryTeam: null,
    tryDefensive: false,
    otCredit: null,
    kickoffBy: otherTeam(opts.homeId, opts.awayId, opts.openingReceiver),
    freeKick: false,
    periodUntimed: false,
  };
  s.direction = offenseDirection(s);
  return s;
}

export function tickGameClock(
  prev: FieldState,
  dt: number,
  live: boolean,
): { state: FieldState; twoMinute: boolean; expired: boolean } {
  if (prev.over || prev.clock <= 0) return { state: prev, twoMinute: false, expired: false };
  if (!live && !prev.clockRunning) return { state: prev, twoMinute: false, expired: false };
  if (prev.ot?.untimed) return { state: prev, twoMinute: false, expired: false };
  const s = cloneState(prev);
  const before = s.clock;
  s.clock = Math.max(0, s.clock - dt);
  let twoMinute = false;
  if ((s.quarter === 2 || s.quarter === 4) && !s.twoMinuteFired && before > 120 && s.clock <= 120) {
    s.twoMinuteFired = true;
    if (!live) {
      s.clock = 120;
      s.clockRunning = false;
      twoMinute = true;
    } else {
      s.pendingTwoMinute = true;
    }
  }
  return { state: s, twoMinute, expired: s.clock <= 0 && !s.pendingTwoMinute };
}

function clampSpot(x: number): number {
  return Math.min(99.4, Math.max(0.6, x));
}

/** Move the ball. Positive yards favor the offense. Half-the-distance applies going backward. */
export function penalize(yardLine: number, dir: 1 | -1, yards: number): number {
  if (yards < 0) {
    const own = dir === 1 ? 0 : 100;
    const dist = Math.abs(yardLine - own);
    const mag = -yards;
    const applied = mag >= dist ? dist / 2 : mag;
    return yardLine - dir * applied;
  }
  let x = yardLine + dir * yards;
  if (dir === 1) x = Math.min(x, 99);
  else x = Math.max(x, 1);
  return x;
}

function giveBall(s: FieldState, team: string, x: number): void {
  s.possession = team;
  s.direction = offenseDirection(s);
  s.yardLine = clampSpot(x);
  s.down = 1;
  s.toGo = Math.min(10, yardsToGoal(s.yardLine, s.direction));
  s.clockRunning = false;
  s.pendingTry = false;
  s.freeKick = false;
}

function series(s: FieldState, x: number): void {
  giveBall(s, s.possession, x);
}

function oobStops(s: FieldState): boolean {
  if (s.quarter === 2 && s.clock <= 120) return true;
  if (s.quarter === 4 && s.clock <= 300) return true;
  return false;
}

function firstDownStops(s: FieldState): boolean {
  return (s.quarter === 2 || s.quarter === 4) && s.clock <= 120;
}

function leaderOf(s: FieldState): string | null {
  if (s.score[s.homeId] > s.score[s.awayId]) return s.homeId;
  if (s.score[s.awayId] > s.score[s.homeId]) return s.awayId;
  return null;
}

function gameOver(s: FieldState, winner: string | null, tie = false): Resolution {
  s.over = true;
  s.tie = tie;
  s.winner = winner;
  s.clockRunning = false;
  s.pendingTry = false;
  s.ot = s.ot ? { ...s.ot, untimed: false } : s.ot;
  return {
    state: s,
    next: 'gameover',
    banner: { big: tie ? 'TIE GAME' : 'FINAL' },
    tags: [tie ? 'tie' : 'final'],
  };
}

function startOt(s: FieldState): Resolution {
  s.quarter = 5;
  s.clock = s.playoff ? 15 * 60 : 10 * 60;
  s.half = 2;
  s.homeDefendsLow = !s.homeDefendsLow;
  s.timeouts[s.homeId] = 2;
  s.timeouts[s.awayId] = 2;
  s.clockRunning = false;
  s.twoMinuteFired = true;
  s.pendingTwoMinute = false;
  s.ot = { gotBall: {}, sudden: false, untimed: false };
  s.over = false;
  s.tie = false;
  s.winner = null;
  s.kickoffBy = otherTeam(s.homeId, s.awayId, s.openingReceiver);
  s.freeKick = false;
  return {
    state: s,
    next: 'ot',
    banner: {
      big: 'OVERTIME',
      sub: s.playoff ? 'Both teams get a possession' : 'A first-drive touchdown can end it',
    },
    tags: ['ot'],
  };
}

function halftime(s: FieldState): Resolution {
  s.quarter = 3;
  s.clock = 15 * 60;
  s.half = 2;
  s.homeDefendsLow = !s.homeDefendsLow;
  s.timeouts[s.homeId] = 3;
  s.timeouts[s.awayId] = 3;
  s.twoMinuteFired = false;
  s.pendingTwoMinute = false;
  s.clockRunning = false;
  s.kickoffBy = s.openingReceiver;
  s.freeKick = false;
  return { state: s, next: 'halftime', banner: { big: 'HALFTIME' }, tags: ['halftime'] };
}

function advanceQuarter(s: FieldState): Resolution {
  s.quarter += 1;
  s.clock = 15 * 60;
  s.clockRunning = false;
  s.pendingTwoMinute = false;
  const label = s.quarter === 2 ? '2ND QUARTER' : '4TH QUARTER';
  return { state: s, next: 'quarter', banner: { big: label }, tags: ['quarter'] };
}

function kickoffTo(s: FieldState, receiving: string, untimed: boolean, banner?: { big: string; sub?: string }): Resolution {
  s.kickoffBy = otherTeam(s.homeId, s.awayId, receiving);
  s.freeKick = false;
  s.clockRunning = false;
  if (s.ot && untimed) s.ot.untimed = true;
  return { state: s, next: 'kickoff', banner, tags: ['kickoff'] };
}

function applyOtRules(s: FieldState, result: 'td' | 'fg' | 'safety' | 'deftd' | 'none', offenseId: string): Resolution {
  const ot = s.ot ?? { gotBall: {}, sudden: false, untimed: false };
  s.ot = ot;
  ot.gotBall[offenseId] = (ot.gotBall[offenseId] || 0) + 1;
  ot.untimed = false;
  const other = otherTeam(s.homeId, s.awayId, offenseId);
  const tied = s.score[s.homeId] === s.score[s.awayId];
  const leader = leaderOf(s);
  const both = (ot.gotBall[s.homeId] || 0) >= 1 && (ot.gotBall[s.awayId] || 0) >= 1;

  if (result === 'safety' || result === 'deftd') {
    return gameOver(s, leader ?? other);
  }

  if (!s.playoff) {
    if (!both && result === 'td') return gameOver(s, offenseId);
    if (!both && result === 'fg') return kickoffTo(s, other, s.clock <= 0, { big: 'FIELD GOAL', sub: 'Opponent gets the ball' });
    if (!both && result === 'none') {
      if (s.clock <= 0) return gameOver(s, null, true);
      ot.sudden = false;
      return { state: s, next: 'drive', tags: ['drive'] };
    }
    if (!tied && leader) return gameOver(s, leader);
    if (s.clock <= 0) return gameOver(s, null, true);
    ot.sudden = true;
    if (result === 'fg' || result === 'td') return kickoffTo(s, other, false, { big: 'SUDDEN DEATH' });
    return { state: s, next: 'drive', banner: { big: 'SUDDEN DEATH' }, tags: ['ot'] };
  }

  if (!both) {
    if (result === 'fg' || result === 'td') {
      return kickoffTo(s, other, s.clock <= 0, { big: result === 'td' ? 'TOUCHDOWN' : 'FIELD GOAL', sub: 'Both teams possess' });
    }
    if (s.clock <= 0) {
      ot.untimed = true;
      return { state: s, next: 'drive', banner: { big: 'OVERTIME', sub: 'Guaranteed possession' }, tags: ['ot'] };
    }
    return { state: s, next: 'drive', tags: ['drive'] };
  }
  if (!tied && leader) return gameOver(s, leader);
  if (s.clock <= 0) {
    s.quarter += 1;
    s.clock = 15 * 60;
    s.timeouts[s.homeId] = 2;
    s.timeouts[s.awayId] = 2;
    s.homeDefendsLow = !s.homeDefendsLow;
    ot.sudden = true;
    ot.untimed = false;
    return kickoffTo(s, s.openingReceiver, false, { big: 'OVERTIME', sub: 'Sudden death' });
  }
  ot.sudden = true;
  if (result === 'fg' || result === 'td') return kickoffTo(s, other, false, { big: 'SUDDEN DEATH' });
  return { state: s, next: 'drive', banner: { big: 'SUDDEN DEATH' }, tags: ['ot'] };
}

function closeIfExpired(s: FieldState, res: Resolution, continuing: boolean): Resolution {
  if (s.pendingTry) return res;
  if (s.periodUntimed) s.periodUntimed = false;
  if (s.ot?.untimed) return res;
  if (s.clock > 0) {
    if (s.pendingTwoMinute) {
      s.pendingTwoMinute = false;
      s.clockRunning = false;
      res.tags = [...res.tags, 'two-minute'];
      if (!res.banner) res.banner = { big: 'TWO-MINUTE WARNING' };
    }
    return res;
  }
  if (s.quarter >= 5) {
    if (!continuing) return res;
    const offense = s.possession;
    return applyOtRules(s, 'none', offense);
  }
  if (s.quarter === 1 || s.quarter === 3) return advanceQuarter(s);
  if (s.quarter === 2) return halftime(s);
  if (s.score[s.homeId] === s.score[s.awayId]) return startOt(s);
  return gameOver(s, leaderOf(s));
}

function turnoverSpot(s: FieldState, spot: number, offenseId: string, banner: { big: string; sub?: string }, tags: string[]): Resolution {
  giveBall(s, otherTeam(s.homeId, s.awayId, offenseId), spot);
  if (s.quarter >= 5) return applyOtRules(s, 'none', offenseId);
  return closeIfExpired(s, { state: s, next: 'drive', banner, tags }, false);
}

function scoreTd(s: FieldState, team: string, deftd: boolean): Resolution {
  const credit = s.possession;
  s.score[team] += 6;
  s.pendingTry = true;
  s.tryTeam = team;
  s.tryDefensive = deftd;
  s.otCredit = credit;
  s.clockRunning = false;
  s.possession = team;
  s.direction = offenseDirection(s);
  return {
    state: s,
    next: 'try',
    banner: { big: 'TOUCHDOWN', sub: 'Kick from the 15, or go for two' },
    tags: [deftd ? 'def-td' : 'td'],
  };
}

function safetyScore(s: FieldState, offenseId: string): Resolution {
  const defense = otherTeam(s.homeId, s.awayId, offenseId);
  s.score[defense] += 2;
  s.clockRunning = false;
  s.pendingTry = false;
  if (s.quarter >= 5) return applyOtRules(s, 'safety', offenseId);
  s.kickoffBy = offenseId;
  s.freeKick = true;
  const res: Resolution = { state: s, next: 'kickoff', banner: { big: 'SAFETY', sub: 'Free kick from the 20' }, tags: ['safety'] };
  if (s.clock <= 0) {
    if (s.quarter === 4) {
      if (s.score[s.homeId] === s.score[s.awayId]) return startOt(s);
      return gameOver(s, leaderOf(s));
    }
    if (s.quarter === 2) return halftime(s);
    if (s.quarter === 1 || s.quarter === 3) {
      const q = advanceQuarter(s);
      q.state.kickoffBy = offenseId;
      q.state.freeKick = true;
      q.next = 'kickoff';
      return q;
    }
  }
  return res;
}

function advanceBall(s: FieldState, endX: number, oob: boolean, tags: string[], big?: string): Resolution {
  const offenseId = s.possession;
  if (isTouchdown(endX, s.direction)) return scoreTd(s, offenseId, false);
  if (isOwnEndZone(endX, s.direction)) return safetyScore(s, offenseId);
  const start = s.yardLine;
  const dir = s.direction;
  const toGo = s.toGo;
  const gain = (endX - start) * dir;
  const spot = clampSpot(endX);
  if (gain >= toGo - 0.05) {
    series(s, spot);
    const stop = (oob && oobStops(s)) || firstDownStops(s);
    s.clockRunning = !stop;
    const ytg = yardsToGoal(s.yardLine, s.direction);
    return closeIfExpired(
      s,
      {
        state: s,
        next: 'drive',
        banner: { big: big ?? 'FIRST DOWN', sub: formatDown(s.down, s.toGo, ytg) },
        tags: [...tags, 'first-down'],
      },
      true,
    );
  }
  s.yardLine = spot;
  s.down += 1;
  s.toGo = Math.max(0.4, toGo - gain);
  if (s.down > 4) return turnoverSpot(s, spot, offenseId, { big: 'TURNOVER', sub: 'On downs' }, [...tags, 'downs']);
  const stop = oob && oobStops(s);
  s.clockRunning = !stop;
  return closeIfExpired(s, { state: s, next: 'drive', banner: big ? { big } : undefined, tags }, true);
}

export function applyLiveResult(prev: FieldState, result: LiveResult): Resolution {
  const s = cloneState(prev);
  const offenseId = s.possession;
  switch (result.type) {
    case 'td':
      return scoreTd(s, offenseId, false);
    case 'safety':
      return safetyScore(s, offenseId);
    case 'incomplete': {
      s.down += 1;
      s.clockRunning = false;
      if (s.down > 4) return turnoverSpot(s, s.yardLine, offenseId, { big: 'TURNOVER', sub: 'On downs' }, ['incomplete', 'downs']);
      return closeIfExpired(s, { state: s, next: 'drive', tags: ['incomplete'] }, true);
    }
    case 'spike': {
      s.down += 1;
      s.clockRunning = false;
      if (s.down > 4) return turnoverSpot(s, s.yardLine, offenseId, { big: 'TURNOVER', sub: 'On downs' }, ['spike', 'downs']);
      return closeIfExpired(s, { state: s, next: 'drive', banner: { big: 'SPIKE', sub: 'Clock stopped' }, tags: ['spike'] }, true);
    }
    case 'kneel': {
      const endX = s.yardLine - s.direction * 0.8;
      return advanceBall(s, endX, false, ['kneel'], undefined);
    }
    case 'advance':
      return advanceBall(s, result.endX, result.oob, result.sack ? ['sack'] : ['carry'], result.sack ? 'SACK' : undefined);
    case 'fumble': {
      if (!result.lost) return advanceBall(s, result.endX, false, ['fumble-kept']);
      if (result.td) return scoreTd(s, otherTeam(s.homeId, s.awayId, offenseId), true);
      return turnoverSpot(s, result.endX, offenseId, { big: 'FUMBLE', sub: 'Lost' }, ['fumble']);
    }
    case 'interception': {
      const defense = otherTeam(s.homeId, s.awayId, offenseId);
      if (result.returnTd) return scoreTd(s, defense, true);
      return turnoverSpot(s, result.endX, offenseId, { big: 'INTERCEPTION' }, ['int']);
    }
    case 'field-goal': {
      if (result.good) {
        s.score[offenseId] += 3;
        s.clockRunning = false;
        if (s.quarter >= 5) return applyOtRules(s, 'fg', offenseId);
        s.kickoffBy = offenseId;
        const res: Resolution = { state: s, next: 'kickoff', banner: { big: 'FIELD GOAL' }, tags: ['fg'] };
        if (s.clock <= 0) {
          if (s.quarter === 1 || s.quarter === 3) {
            const q = advanceQuarter(s);
            q.state.kickoffBy = offenseId;
            q.next = 'kickoff';
            q.banner = { big: 'FIELD GOAL', sub: q.banner?.big };
            return q;
          }
          if (s.quarter === 2) return halftime(s);
          if (s.score[s.homeId] === s.score[s.awayId]) return startOt(s);
          return gameOver(s, leaderOf(s));
        }
        return res;
      }
      const spot = missedFieldGoalX(s.yardLine, s.direction);
      return turnoverSpot(s, spot, offenseId, { big: 'NO GOOD', sub: 'Field goal missed' }, ['fg-miss']);
    }
    case 'punt': {
      const defense = otherTeam(s.homeId, s.awayId, offenseId);
      const x = result.touchback ? touchbackX(defense, s.homeId, s.awayId, s.homeDefendsLow, 'punt') : result.endX;
      giveBall(s, defense, x);
      if (s.quarter >= 5) return applyOtRules(s, 'none', offenseId);
      return closeIfExpired(
        s,
        { state: s, next: 'drive', banner: result.touchback ? { big: 'TOUCHBACK', sub: 'Ball at the 20' } : undefined, tags: ['punt'] },
        false,
      );
    }
    default:
      return { state: s, next: 'drive', tags: [] };
  }
}

export function completeTry(prev: FieldState, good: boolean, two: boolean): Resolution {
  const s = cloneState(prev);
  const team = s.tryTeam ?? s.possession;
  s.pendingTry = false;
  s.tryTeam = null;
  if (good) s.score[team] += two ? 2 : 1;
  s.periodUntimed = false;
  if (s.quarter >= 5) {
    const credit = s.otCredit ?? team;
    const kind = s.tryDefensive ? 'deftd' : 'td';
    const res = applyOtRules(s, kind, s.tryDefensive ? credit : team);
    res.tags = [...res.tags, two ? (good ? 'two-good' : 'two-miss') : good ? 'pat' : 'pat-miss'];
    return res;
  }
  s.kickoffBy = team;
  s.freeKick = false;
  const banner = {
    big: two ? (good ? 'TWO-POINT GOOD' : 'NO GOOD') : good ? 'EXTRA POINT' : 'NO GOOD',
  };
  if (s.clock <= 0) {
    if (s.quarter === 1 || s.quarter === 3) {
      const q = advanceQuarter(s);
      q.state.kickoffBy = team;
      q.next = 'kickoff';
      q.banner = banner;
      return q;
    }
    if (s.quarter === 2) {
      const h = halftime(s);
      h.banner = { big: 'HALFTIME' };
      return h;
    }
    if (s.score[s.homeId] === s.score[s.awayId]) return startOt(s);
    return gameOver(s, leaderOf(s));
  }
  return { state: s, next: 'kickoff', banner, tags: [two ? (good ? 'two-good' : 'two-miss') : good ? 'pat' : 'pat-miss', 'try'] };
}

export function applyKickoff(
  prev: FieldState,
  args: { receiving: string; x: number; touchback: boolean; onsideBy?: string },
): Resolution {
  const s = cloneState(prev);
  s.freeKick = false;
  if (args.onsideBy) {
    giveBall(s, args.onsideBy, args.x);
    return { state: s, next: 'drive', banner: { big: 'ONSIDE', sub: `${args.onsideBy} recovered` }, tags: ['onside'] };
  }
  if (args.touchback) {
    const x = touchbackX(args.receiving, s.homeId, s.awayId, s.homeDefendsLow, 'kickoff');
    giveBall(s, args.receiving, x);
    return { state: s, next: 'drive', banner: { big: 'TOUCHBACK', sub: 'Ball at the 30' }, tags: ['touchback'] };
  }
  giveBall(s, args.receiving, args.x);
  return { state: s, next: 'drive', tags: ['return'] };
}

function replayChains(s: FieldState, newX: number, lossOfDown: boolean): Resolution {
  const offenseId = s.possession;
  const dir = s.direction;
  const oldFirst = s.yardLine + s.toGo * dir;
  const x = clampSpot(newX);
  if (lossOfDown) s.down += 1;
  const remain = (oldFirst - x) * dir;
  if (remain <= 0.05) {
    series(s, x);
    s.clockRunning = false;
    return { state: s, next: 'drive', banner: { big: 'FIRST DOWN' }, tags: ['penalty', 'first-down'] };
  }
  s.yardLine = x;
  s.direction = offenseDirection(s);
  s.toGo = Math.max(0.4, remain);
  s.clockRunning = false;
  if (s.down > 4) return turnoverSpot(s, x, offenseId, { big: 'TURNOVER', sub: 'On downs' }, ['penalty', 'downs']);
  return { state: s, next: 'drive', tags: ['penalty'] };
}

export function applyPenalty(prev: FieldState, pen: Penalty): Resolution {
  const s = cloneState(prev);
  s.clockRunning = false;
  s.pendingTwoMinute = false;
  if (pen.kind === 'grounding' && pen.inEndZone) return safetyScore(s, s.possession);
  if (pen.kind === 'dpi') {
    const x = s.direction === 1 ? (pen.foulX >= 100 ? 99 : Math.min(99, Math.max(1, pen.foulX))) : pen.foulX <= 0 ? 1 : Math.max(1, Math.min(99, pen.foulX));
    series(s, x);
    return finishPenalty(s, {
      state: s,
      next: 'drive',
      banner: { big: 'PASS INTERFERENCE', sub: 'Spot foul, automatic first down' },
      tags: ['penalty', 'dpi', 'first-down'],
    }, true);
  }
  if (pen.kind === 'roughing') {
    const x = penalize(s.yardLine, s.direction, 15);
    series(s, x);
    return finishPenalty(s, { state: s, next: 'drive', banner: { big: 'ROUGHING THE PASSER', sub: '15 yards, automatic first down' }, tags: ['penalty', 'first-down'] }, true);
  }
  if (pen.kind === 'facemask') {
    const x = penalize(pen.endX, s.direction, 15);
    series(s, x);
    return finishPenalty(s, { state: s, next: 'drive', banner: { big: 'FACEMASK', sub: '15 yards, automatic first down' }, tags: ['penalty', 'first-down'] }, true);
  }
  const table: Record<string, { yards: number; loss: boolean; label: string }> = {
    'false-start': { yards: -5, loss: false, label: 'FALSE START' },
    encroachment: { yards: 5, loss: false, label: 'ENCROACHMENT' },
    delay: { yards: -5, loss: false, label: 'DELAY OF GAME' },
    holding: { yards: -10, loss: false, label: 'HOLDING' },
    offsides: { yards: 5, loss: false, label: 'OFFSIDES' },
    grounding: { yards: -10, loss: true, label: 'INTENTIONAL GROUNDING' },
  };
  const spec = table[pen.kind];
  const x = penalize(s.yardLine, s.direction, spec.yards);
  const res = replayChains(s, x, spec.loss);
  res.banner = { big: spec.label, sub: spec.loss ? 'Loss of down' : 'Replay the down' };
  const defensive = pen.kind === 'encroachment' || pen.kind === 'offsides';
  return finishPenalty(s, res, defensive);
}

function finishPenalty(s: FieldState, res: Resolution, defensive: boolean): Resolution {
  if (s.over || res.next === 'gameover' || res.next === 'halftime' || res.next === 'ot') return res;
  if (s.clock > 0 || s.quarter >= 5) return res;
  if (defensive) {
    s.periodUntimed = true;
    s.clockRunning = false;
    res.tags = [...res.tags, 'untimed'];
    res.banner = { big: res.banner?.big ?? 'PENALTY', sub: 'Untimed down' };
    return res;
  }
  return closeIfExpired(s, res, true);
}

export function penaltyName(pen: Penalty): string {
  switch (pen.kind) {
    case 'false-start':
      return 'False Start';
    case 'encroachment':
      return 'Encroachment';
    case 'delay':
      return 'Delay of Game';
    case 'holding':
      return 'Offensive Holding';
    case 'offsides':
      return 'Offsides';
    case 'grounding':
      return 'Intentional Grounding';
    case 'dpi':
      return 'Defensive Pass Interference';
    case 'roughing':
      return 'Roughing the Passer';
    case 'facemask':
      return 'Facemask';
  }
}

export function canDecline(pen: Penalty): boolean {
  return pen.kind === 'offsides' || pen.kind === 'dpi' || pen.kind === 'roughing' || pen.kind === 'facemask';
}

/** Defense accepts an offensive foul when the play result is better for the offense than the penalty. */
export function defenseAcceptsHolding(gain: number, turnover: boolean, td: boolean): boolean {
  if (turnover) return false;
  if (td) return true;
  return gain > -10;
}

/** The game clock hit 0:00 between snaps. The down and spot stay put. */
export function windClockExpired(prev: FieldState): Resolution {
  const s = cloneState(prev);
  s.clock = 0;
  s.clockRunning = false;
  return closeIfExpired(s, { state: s, next: 'drive', tags: ['clock'] }, true);
}

export function callTimeout(prev: FieldState, team: string): FieldState | null {
  if ((prev.timeouts[team] ?? 0) <= 0 || prev.over) return null;
  const s = cloneState(prev);
  s.timeouts[team] -= 1;
  s.clockRunning = false;
  return s;
}

export function stateSummary(s: FieldState, abbr: (id: string) => string): string {
  if (s.pendingTry) return 'Extra point';
  if (s.over) return s.tie ? 'Final, tie' : `Final, ${abbr(s.winner ?? '')}`;
  const ytg = yardsToGoal(s.yardLine, s.direction);
  return `${formatDown(s.down, s.toGo, ytg)} at ${formatSpot(s.yardLine, s.homeId, s.awayId, s.homeDefendsLow, abbr)}`;
}

export function rollPresnap(rng: () => number, ol: number, dl: number): 'none' | 'false-start' | 'encroachment' | 'offsides' {
  const fs = 0.02 + Math.max(0, 78 - ol) * 0.00045;
  const off = 0.018 + Math.max(0, 78 - dl) * 0.0004;
  const r = rng();
  if (r < fs) return 'false-start';
  if (r < fs + off * 0.55) return 'encroachment';
  if (r < fs + off) return 'offsides';
  return 'none';
}
