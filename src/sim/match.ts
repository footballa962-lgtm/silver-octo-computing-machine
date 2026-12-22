import { PLAY_MAP, type PlayDef } from '../data/plays';
import { teamById } from '../data/teams';
import { lastName, mulberry32 } from '../data/names';
import type { Player, Team, Weather } from '../types';
import { announce, type Call, type Feed } from './commentary';
import { buildLineup, type Lineup } from './roster';
import {
  applyKickoff,
  applyLiveResult,
  applyPenalty,
  callTimeout,
  cloneState,
  completeTry,
  createOpeningState,
  defenseAcceptsHolding,
  fieldGoalDistance,
  formatClock,
  formatDown,
  formatSpot,
  isOwnEndZone,
  isTouchdown,
  offenseDirection,
  penaltyName,
  rollPresnap,
  stateSummary,
  tickGameClock,
  windClockExpired,
  yardsToGoal,
  type FieldState,
  type LiveResult,
  type NextPhase,
  type Penalty,
  type Resolution,
} from './rules';

export interface FrameInput {
  aimX: number | null;
  aimY: number | null;
  release: boolean;
  moveX: number;
  moveY: number;
  sprint: boolean;
  juke: boolean;
  dive: boolean;
  stiff: boolean;
  scramble: boolean;
}

export interface Guy {
  x: number;
  y: number;
  num: number;
  name: string;
  side: 'off' | 'def';
  slot: string;
  ball: boolean;
  dive: boolean;
  stumble: boolean;
  highlight: boolean;
  jersey: string;
  helmet: string;
  pants: string;
}

export interface Box {
  comp: number;
  att: number;
  passYds: number;
  passTd: number;
  ints: number;
  rushAtt: number;
  rushYds: number;
  rushTd: number;
  sacks: number;
  rec: Record<string, { name: string; c: number; y: number; td: number }>;
  fg: number;
  fgAtt: number;
  xp: Record<string, number>;
}

export interface DriveRow {
  team: string;
  start: string;
  lines: string[];
  result: string;
}

export interface Snapshot {
  phase: string;
  quarter: number;
  clock: number;
  playClock: number;
  playClockMax: number;
  down: number;
  toGo: number;
  yardLine: number;
  direction: 1 | -1;
  possession: string;
  homeId: string;
  awayId: string;
  homeDefendsLow: boolean;
  score: Record<string, number>;
  timeouts: Record<string, number>;
  clockRunning: boolean;
  weather: Weather;
  players: Guy[];
  ball: { x: number; y: number; z: number };
  routes: { x: number; y: number }[][];
  aim: { x: number; y: number } | null;
  losX: number;
  firstX: number;
  focusX: number;
  banner: { big: string; sub?: string } | null;
  toast: string | null;
  flag: { x: number; y: number } | null;
  shake: number;
  playName: string;
  read: string;
  audibles: number;
  feed: Feed[];
  prompt: string;
  meter: number | null;
  meterLabel: string;
  penalty: { name: string; detail: string; accept: string; decline: string } | null;
  drives: DriveRow[];
  box: Box;
  userTeam: string;
  offPri: string;
  offSec: string;
  defPri: string;
  defSec: string;
  fgDistance: number;
  canKneel: boolean;
  canSpike: boolean;
  canOnside: boolean;
  redzone: boolean;
  twoMinute: boolean;
  selected: string;
  simLines: string[];
  waitingOn: string;
  liveMode: string;
  userKicks: boolean;
}

interface Ath {
  id: string;
  playerId: string;
  name: string;
  num: number;
  slot: string;
  side: 'off' | 'def';
  role: 'qb' | 'skill' | 'ol' | 'rush' | 'cover' | 'lb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  ox: number;
  oy: number;
  speed: number;
  acc: number;
  arm: number;
  hands: number;
  power: number;
  cov: number;
  rush: number;
  block: number;
  route: { x: number; y: number }[];
  ri: number;
  assign: 'route' | 'block' | 'rush' | 'man' | 'zone';
  man: number;
  zoneX: number;
  zoneY: number;
  stumble: number;
  juke: number;
  stiff: number;
  dive: number;
  shed: number;
  free: boolean;
  eligible: boolean;
  highlight: boolean;
}

interface SimStep {
  text: string;
  state: FieldState;
  next: NextPhase;
  banner?: { big: string; sub?: string };
}

const MID = 26.65;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const hypot = (x: number, y: number) => Math.hypot(x, y) || 0.0001;

function yps(rating: number, kind: Ath['role']): number {
  const base = { skill: 8.2, qb: 7.2, lb: 7.6, rush: 6.7, cover: 8.0, ol: 5.5 }[kind];
  return base + Math.max(0, rating - 68) * 0.052;
}

const OFF: { slot: string; dx: number; dy: number; role: Ath['role'] }[] = [
  { slot: 'LT', dx: -1.1, dy: -4, role: 'ol' },
  { slot: 'LG', dx: -1.1, dy: -2, role: 'ol' },
  { slot: 'C', dx: -1.1, dy: 0, role: 'ol' },
  { slot: 'RG', dx: -1.1, dy: 2, role: 'ol' },
  { slot: 'RT', dx: -1.1, dy: 4, role: 'ol' },
  { slot: 'QB', dx: -5.3, dy: 0.2, role: 'qb' },
  { slot: 'RB', dx: -7.2, dy: -2.2, role: 'skill' },
  { slot: 'WR1', dx: 0.6, dy: -21.2, role: 'skill' },
  { slot: 'WR2', dx: 0.6, dy: 21.2, role: 'skill' },
  { slot: 'SLOT', dx: 0.5, dy: -10, role: 'skill' },
  { slot: 'TE', dx: 0.3, dy: 6.5, role: 'skill' },
];

const DEF: { slot: string; dx: number; dy: number; role: Ath['role'] }[] = [
  { slot: 'DE1', dx: 0.9, dy: -5.2, role: 'rush' },
  { slot: 'DT1', dx: 0.9, dy: -1.7, role: 'rush' },
  { slot: 'DT2', dx: 0.9, dy: 1.7, role: 'rush' },
  { slot: 'DE2', dx: 0.9, dy: 5.2, role: 'rush' },
  { slot: 'MLB', dx: 4.4, dy: -2.4, role: 'lb' },
  { slot: 'WLB', dx: 4.4, dy: 3.4, role: 'lb' },
  { slot: 'CB1', dx: 1.6, dy: -21.2, role: 'cover' },
  { slot: 'CB2', dx: 1.6, dy: 21.2, role: 'cover' },
  { slot: 'NB', dx: 3.6, dy: -10, role: 'cover' },
  { slot: 'SS', dx: 8, dy: 7, role: 'cover' },
  { slot: 'FS', dx: 12.5, dy: -1, role: 'cover' },
];

export interface MatchConfig {
  homeId: string;
  awayId: string;
  userTeam: string;
  playoff: boolean;
  weather: Weather;
  playClockMax: number;
  seed: number;
  homeRoster: Player[];
  awayRoster: Player[];
  oc: number;
  dc: number;
  hc: number;
}

export class Match {
  cfg: MatchConfig;
  state: FieldState;
  user: string;
  phase = 'kickoff';
  paused = false;
  weather: Weather;
  homeTeam: Team;
  awayTeam: Team;
  homeLine: Lineup;
  awayLine: Lineup;
  rng: () => number;
  athletes: Ath[] = [];
  ball = { x: 30, y: MID, z: 0, vx: 0, vy: 0 };
  air: { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; target: number } | null = null;
  carrier = -1;
  mode: 'idle' | 'pass' | 'run' | 'air' | 'carry' | 'return' = 'idle';
  playT = 0;
  selected = '';
  lastPlay = '';
  audibles = 2;
  read = 'Defense is settling.';
  trueShell = 'cover3';
  playClock: number;
  playClockMax: number;
  banner: { big: string; sub?: string; life: number } | null = null;
  afterBanner: (() => void) | null = null;
  toast: { text: string; life: number } | null = null;
  flag: { x: number; y: number; life: number } | null = null;
  shake = 0;
  feed: Feed[] = [];
  pendingLines: Feed[] = [];
  pendingSounds: string[] = [];
  callN = 1;
  box: Box = { comp: 0, att: 0, passYds: 0, passTd: 0, ints: 0, rushAtt: 0, rushYds: 0, rushTd: 0, sacks: 0, rec: {}, fg: 0, fgAtt: 0, xp: {} };
  drives: DriveRow[] = [];
  drive: DriveRow | null = null;
  driveTeam = '';
  sawRed = false;
  sawFourth = false;
  aim: { x: number; y: number } | null = null;
  snapped = false;
  snapState: FieldState | null = null;
  freePlay = false;
  held = false;
  dpi: { x: number } | null = null;
  rtp = false;
  face: { x: number } | null = null;
  meter = 0;
  meterDir = 1;
  meterKind: 'fg' | 'punt' | 'kick' | 'pat' | '' = '';
  trying: 'pat' | 'two' | '' = '';
  choice: { pen: Penalty; natural: LiveResult; base: FieldState } | null = null;
  simSteps: SimStep[] = [];
  simAt = 0;
  simWait = 0;
  simShown: string[] = [];
  kickT = 0;
  kickFlying = false;
  kickTB = false;
  kickLand = 30;
  kickFrom = 35;
  kickDir: 1 | -1 = 1;
  fair = false;
  canOnside = false;
  userOff = 80;
  userDef = 80;
  oppOff = 80;
  oppDef = 80;
  control: 'none' | 'user' = 'none';
  returnDef = false;
  broken = 0;
  los = 25;
  dir: 1 | -1 = 1;
  pressure = 0;
  thrown = false;
  playName = '';
  focusX = 30;

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.user = cfg.userTeam;
    this.weather = cfg.weather;
    this.homeTeam = teamById(cfg.homeId);
    this.awayTeam = teamById(cfg.awayId);
    this.homeLine = buildLineup(cfg.homeRoster);
    this.awayLine = buildLineup(cfg.awayRoster);
    this.rng = mulberry32(cfg.seed || 1);
    this.playClockMax = cfg.playClockMax;
    this.playClock = cfg.playClockMax;
    const receive = cfg.userTeam;
    this.state = createOpeningState({
      homeId: cfg.homeId,
      awayId: cfg.awayId,
      openingReceiver: receive,
      playoff: cfg.playoff,
    });
    const userLine = cfg.userTeam === cfg.homeId ? this.homeLine : this.awayLine;
    const oppLine = cfg.userTeam === cfg.homeId ? this.awayLine : this.homeLine;
    this.userOff = userLine.qb.ovr * 0.4 + userLine.wr[0].ovr * 0.25 + userLine.olRating * 0.35 + cfg.oc * 1.2;
    this.userDef = userLine.dlRating * 0.4 + userLine.dbRating * 0.45 + userLine.lbRating * 0.15 + cfg.dc * 2.2;
    this.oppOff = oppLine.qb.ovr * 0.4 + oppLine.wr[0].ovr * 0.25 + oppLine.olRating * 0.35;
    this.oppDef = oppLine.dlRating * 0.4 + oppLine.dbRating * 0.45 + oppLine.lbRating * 0.15;
    this.say({
      t: 'intro',
      home: `${this.homeTeam.city} ${this.homeTeam.name}`,
      away: `${this.awayTeam.city} ${this.awayTeam.name}`,
      weather: cfg.weather,
    });
    this.beginKickoff();
  }

  consume(): { sounds: string[]; lines: Feed[] } {
    const sounds = this.pendingSounds.splice(0);
    const lines = this.pendingLines.splice(0);
    return { sounds, lines };
  }

  update(dt: number, input: FrameInput): void {
    if (this.paused) return;
    const step = clamp(dt, 0, 0.05);
    if (this.banner) {
      this.banner.life -= step;
      if (this.banner.life <= 0) this.banner = null;
    }
    if (this.toast) {
      this.toast.life -= step;
      if (this.toast.life <= 0) this.toast = null;
    }
    if (this.flag) {
      this.flag.life -= step;
      if (this.flag.life <= 0) this.flag = null;
    }
    this.shake = Math.max(0, this.shake - step * 18);
    if (this.phase === 'celebrate') {
      const phase = this.phase;
      this.runClocks(step, false);
      if (this.phase !== phase) return;
      if (!this.banner) {
        const fn = this.afterBanner;
        this.afterBanner = null;
        fn?.();
      }
      return;
    }
    if (this.phase === 'playcall' || this.phase === 'presnap') {
      const phase = this.phase;
      this.runClocks(step, false);
      if (this.phase !== phase || this.state.over) return;
      this.playClock -= step;
      if (this.playClock <= 0 && !this.state.over) {
        this.playClock = this.playClockMax;
        this.sfx('flag');
        this.say({ t: 'penalty', name: 'Delay of Game', decision: 'Five yards. The play clock ran out.' });
        this.follow(applyPenalty(this.state, { kind: 'delay' }));
      }
      this.idleShift(step);
      return;
    }
    if (this.phase === 'live') this.simLive(step, input);
    else if (this.phase === 'meter') this.simMeter(step);
    else if (this.phase === 'kickoff') this.simKick(step);
    else if (this.phase === 'return') this.simReturn(step, input);
    else if (this.phase === 'sim') this.simCpu(step);
    else if (this.phase === 'choice' && (this.choiceWait = (this.choiceWait ?? 0) + step) > 12) {
      this.acceptFlag(true);
    }
  }

  private choiceWait = 0;

  private runClocks(dt: number, live: boolean): void {
    if (this.trying || this.state.periodUntimed) return;
    const before = this.state.clock;
    const t = tickGameClock(this.state, dt, live);
    this.state = t.state;
    if (t.twoMinute) {
      this.banner = { big: 'TWO-MINUTE WARNING', sub: 'Clock stopped', life: 1.4 };
      this.say({ t: 'two' });
      this.sfx('whistle');
      this.playClock = this.playClockMax;
    }
    if (!live && before > 0 && this.state.clock <= 0 && !this.state.over && !this.state.pendingTry) {
      this.follow(windClockExpired(this.state));
    }
  }

  private sfx(id: string): void {
    this.pendingSounds.push(id);
  }

  private say(ev: Call): void {
    const q = this.state.quarter;
    const diff = Math.abs(this.state.score[this.state.homeId] - this.state.score[this.state.awayId]);
    const clutch = q >= 4 && diff <= 8;
    const ytg = yardsToGoal(this.state.yardLine, this.state.direction || 1);
    const line = announce(ev, {
      q,
      clock: formatClock(this.state.clock),
      clutch,
      down: formatDown(this.state.down, this.state.toGo, ytg),
      n: this.callN++,
    });
    this.feed.unshift(line);
    this.feed = this.feed.slice(0, 8);
    this.pendingLines.push(line);
  }

  private pop(big: string, sub?: string): void {
    this.banner = { big, sub, life: big === 'TOUCHDOWN' ? 1.6 : 1.15 };
    this.shake = big === 'SACK' || big === 'TACKLE' ? 7 : this.shake;
  }

  private follow(res: Resolution): void {
    this.state = res.state;
    if (res.tags.includes('two-minute')) this.say({ t: 'two' });
    if (res.tags.includes('safety')) this.say({ t: 'safety' });
    if (res.tags.includes('downs')) this.say({ t: 'downs' });
    if (res.tags.includes('halftime')) this.say({ t: 'half' });
    if (res.tags.includes('quarter')) this.say({ t: 'quarter', label: res.banner?.big ?? 'Next quarter' });
    const go = () => this.route(res.next);
    if (res.banner && res.next !== 'gameover') {
      this.banner = { big: res.banner.big, sub: res.banner.sub, life: 1.05 };
      this.afterBanner = go;
      this.phase = 'celebrate';
      if (res.banner.big === 'TOUCHDOWN' || res.banner.big === 'FIELD GOAL') this.sfx('td');
      else if (res.banner.big === 'INTERCEPTION' || res.banner.big === 'FUMBLE' || res.banner.big === 'SACK') this.sfx('whistle');
      else this.sfx('whistle');
    } else go();
  }

  skipCelebrate(): void {
    if (this.phase !== 'celebrate') return;
    this.banner = null;
    const fn = this.afterBanner;
    this.afterBanner = null;
    fn?.();
  }

  private route(next: NextPhase): void {
    this.afterBanner = null;
    if (this.state.over || next === 'gameover') {
      this.phase = 'gameover';
      const h = this.state.score[this.state.homeId];
      const a = this.state.score[this.state.awayId];
      const winner = this.state.tie ? 'Tie game' : `${teamById(this.state.winner ?? this.user).name} win`;
      this.say({ t: 'final', text: `${winner}. ${this.homeTeam.abbr} ${h}, ${this.awayTeam.abbr} ${a}.` });
      this.sfx('td');
      return;
    }
    if (next === 'try') {
      this.phase = 'try';
      this.trying = '';
      return;
    }
    if (next === 'kickoff') {
      this.beginKickoff();
      return;
    }
    if (next === 'halftime') {
      this.phase = 'halftime';
      return;
    }
    if (next === 'quarter') {
      this.phase = 'quarter';
      return;
    }
    if (next === 'ot') {
      this.phase = 'ot';
      this.say({ t: 'ot', playoff: this.state.playoff });
      return;
    }
    this.goDrive();
  }

  private goDrive(): void {
    if (this.state.possession !== this.driveTeam) {
      this.driveTeam = this.state.possession;
      this.audibles = 2;
      this.sawRed = false;
      this.sawFourth = false;
      this.openDrive();
    }
    if (this.state.possession === this.user) this.enterOffense();
    else this.startCpu();
  }

  private openDrive(): void {
    const abbr = (id: string) => teamById(id).abbr;
    this.drive = {
      team: this.state.possession,
      start: formatSpot(this.state.yardLine, this.state.homeId, this.state.awayId, this.state.homeDefendsLow, abbr),
      lines: [],
      result: '',
    };
    this.drives.unshift(this.drive);
    this.drives = this.drives.slice(0, 12);
  }

  private notePlay(text: string, result: string): void {
    if (!this.drive || this.drive.team !== this.state.possession || !text) return;
    this.drive.lines.push(text);
    if (result) this.drive.result = result;
  }

  continueBreak(): void {
    if (this.phase === 'halftime') this.beginKickoff();
    else if (this.phase === 'quarter' || this.phase === 'ot') this.goDrive();
    else if (this.phase === 'celebrate') this.skipCelebrate();
  }

  private enterOffense(): void {
    this.phase = 'playcall';
    this.playClock = this.playClockMax;
    this.selected = '';
    this.snapped = false;
    this.mode = 'idle';
    this.air = null;
    this.control = 'none';
    this.buildStanding(null);
    const ytg = yardsToGoal(this.state.yardLine, this.state.direction);
    if (!this.sawRed && ytg <= 20) {
      this.sawRed = true;
      this.say({ t: 'redzone' });
    }
    if (!this.sawFourth && this.state.down === 4) {
      this.sawFourth = true;
      this.say({ t: 'fourth', n: Math.round(this.state.toGo) });
    }
    const abbr = (id: string) => teamById(id).abbr;
    this.notePlay('', '');
    if (this.drive && this.drive.lines.length === 0) {
      this.drive.lines.push(`Ball at ${formatSpot(this.state.yardLine, this.state.homeId, this.state.awayId, this.state.homeDefendsLow, abbr)}`);
    }
  }

  choosePlay(id: string): void {
    if (this.phase !== 'playcall' && this.phase !== 'presnap') return;
    const play = PLAY_MAP[id];
    if (!play) return;
    if (!this.legal(play)) return;
    if (this.phase === 'presnap' && this.selected && this.selected !== id) {
      if (this.audibles <= 0) return;
      this.audibles -= 1;
    }
    this.selected = id;
    this.phase = 'presnap';
    this.buildStanding(play);
    this.playName = play.name;
  }

  private legal(play: PlayDef): boolean {
    if (play.kind === 'kneel') return this.canKneel();
    if (play.kind === 'spike') return this.canSpike();
    if (play.kind === 'fg') return fieldGoalDistance(this.state.yardLine, this.state.direction) <= 68;
    return true;
  }

  canKneel(): boolean {
    const mine = this.state.score[this.user] ?? 0;
    const opp = this.state.score[this.user === this.state.homeId ? this.state.awayId : this.state.homeId] ?? 0;
    return mine > opp && (this.state.quarter >= 4 || this.state.quarter === 2) && this.state.clock < 150;
  }

  canSpike(): boolean {
    return this.state.down < 4 && (this.state.quarter === 2 || this.state.quarter === 4) && this.state.clock <= 150;
  }

  noHuddle(): void {
    const id = this.selected || this.lastPlay || 'inside-zone';
    if (!PLAY_MAP[id]) return;
    this.selected = id;
    this.phase = 'presnap';
    this.buildStanding(PLAY_MAP[id]);
    this.snap();
  }

  audible(): void {
    if (this.phase !== 'presnap' || this.audibles <= 0) return;
    const play = PLAY_MAP[this.selected];
    if (!play) return;
    const mates = Object.values(PLAY_MAP).filter((p) => p.category === play.category && p.id !== play.id && this.legal(p));
    if (!mates.length) return;
    this.audibles -= 1;
    const next = mates[Math.floor(this.rng() * mates.length)];
    this.selected = next.id;
    this.buildStanding(next);
    this.playName = next.name;
  }

  timeout(): void {
    if (!['playcall', 'presnap', 'celebrate'].includes(this.phase)) return;
    const next = callTimeout(this.state, this.user);
    if (!next) return;
    this.state = next;
    this.playClock = this.playClockMax;
    this.say({ t: 'timeout', team: teamById(this.user).name, left: this.state.timeouts[this.user] });
    this.sfx('whistle');
  }

  snap(): void {
    if (this.phase !== 'presnap') return;
    const play = PLAY_MAP[this.selected];
    if (!play) return;
    this.lastPlay = play.id;
    this.playName = play.name;
    if (play.kind === 'spike') {
      this.say({ t: 'spike' });
      this.notePlay('Spike', 'Clock stopped');
      this.follow(applyLiveResult(this.state, { type: 'spike' }));
      return;
    }
    if (play.kind === 'kneel') {
      this.say({ t: 'kneel' });
      this.notePlay('Kneel', 'Clock');
      this.follow(applyLiveResult(this.state, { type: 'kneel' }));
      return;
    }
    if (play.kind === 'fg' || play.kind === 'punt') {
      this.meterKind = play.kind;
      this.meter = 0;
      this.meterDir = 1;
      this.phase = 'meter';
      this.sfx('whistle');
      return;
    }
    const line = this.offenseLine();
    const foul = this.trying ? 'none' : rollPresnap(this.rng, line.olRating, this.defenseLine().dlRating);
    if (foul === 'false-start' || foul === 'encroachment') {
      this.flag = { x: this.state.yardLine, y: MID, life: 1.6 };
      this.sfx('flag');
      this.say({
        t: 'penalty',
        name: penaltyName({ kind: foul }),
        decision: foul === 'false-start' ? 'Five yards, replay the down.' : 'Five yards. Dead ball.',
      });
      this.follow(applyPenalty(this.state, { kind: foul }));
      return;
    }
    this.freePlay = foul === 'offsides';
    if (this.freePlay) this.flag = { x: this.state.yardLine + this.state.direction * 0.5, y: MID - 4, life: 2.2 };
    this.snapState = cloneState(this.state);
    this.held = false;
    this.dpi = null;
    this.rtp = false;
    this.face = null;
    this.thrown = false;
    this.broken = 0;
    this.snapped = true;
    this.playT = 0;
    this.mode = play.kind === 'pass' ? 'pass' : 'run';
    this.control = play.kind === 'qb-run' ? 'user' : 'none';
    this.carrier = this.idx('QB');
    this.los = this.state.yardLine;
    this.dir = this.state.direction;
    this.phase = 'live';
    this.state.clockRunning = !this.trying && !this.state.periodUntimed && this.state.clock > 0;
    this.say({ t: 'snap', qb: lastName(this.bySlot('QB')?.name ?? 'Quarterback'), play: play.name });
    this.sfx('hike');
    if (play.kind !== 'pass') {
      this.carrier = play.kind === 'qb-run' ? this.idx('QB') : this.idx('RB');
      this.control = 'user';
      this.mode = 'carry';
    }
  }

  private simMeter(dt: number): void {
    this.meter += this.meterDir * dt * 0.9;
    if (this.meter >= 1) {
      this.meter = 1;
      this.meterDir = -1;
    } else if (this.meter <= 0) {
      this.meter = 0;
      this.meterDir = 1;
    }
  }

  kickTap(): void {
    if (this.phase !== 'meter') return;
    const err = Math.abs(this.meter - 0.5) * 2;
    if (this.meterKind === 'pat') {
      const dist = 32;
      const k = this.offenseLine().k.kick / 100;
      const chance = clamp((0.97 - err * 0.55) * (0.9 + k * 0.1) * (this.weather === 'rain' ? 0.94 : 1), 0.08, 0.98);
      const good = this.rng() < chance;
      this.box.fgAtt += 1;
      if (good) this.box.fg += 1;
      this.say({ t: 'try', good, two: false });
      this.say({ t: 'fg', good, dist, name: lastName(this.offenseLine().k.name) });
      this.follow(completeTry(this.state, good, false));
      return;
    }
    if (this.meterKind === 'fg') {
      const dist = fieldGoalDistance(this.state.yardLine, this.state.direction);
      const k = this.offenseLine().k.kick / 100;
      const base = 1.02 - dist / (40 + k * 30);
      const chance = clamp(base * (0.45 + (1 - err) * 0.6) * (this.weather === 'rain' ? 0.9 : this.weather === 'snow' ? 0.92 : 1), 0.04, 0.96);
      const good = this.rng() < chance;
      this.box.fgAtt += 1;
      if (good) {
        this.box.fg += 1;
        this.gainXp(this.offenseLine().k.id, 12);
      }
      this.say({ t: 'fg', good, dist, name: lastName(this.offenseLine().k.name) });
      this.notePlay(`${dist}-yard field goal`, good ? 'FG' : 'Miss');
      if (this.drive) this.drive.result = good ? 'Field goal' : 'Missed FG';
      this.follow(applyLiveResult(this.state, { type: 'field-goal', good }));
      return;
    }
    if (this.meterKind === 'punt') {
      const power = 40 + (1 - err) * 12 + (this.offenseLine().p.kick - 70) * 0.08;
      const endX = this.state.yardLine + this.state.direction * power;
      const tb = this.state.direction === 1 ? endX >= 100 : endX <= 0;
      this.say({ t: 'punt', tb, yds: power });
      if (this.drive) this.drive.result = tb ? 'Punt, touchback' : `Punt ${Math.round(power)}`;
      this.follow(applyLiveResult(this.state, { type: 'punt', endX, touchback: tb }));
      return;
    }
    if (this.meterKind === 'kick') this.launchKick(false, err);
  }

  armKick(): void {
    if (this.phase !== 'kickoff') return;
    const kickTeam = this.state.kickoffBy ?? this.other(this.user);
    if (kickTeam !== this.user) return;
    this.meterKind = 'kick';
    this.meter = 0;
    this.meterDir = 1;
    this.phase = 'meter';
  }

  onside(): void {
    if (this.phase !== 'kickoff' || !this.canOnside) return;
    this.launchKick(true, 0.35);
  }

  fairCatch(): void {
    if (this.phase === 'kickoff') this.fair = true;
  }

  private beginKickoff(): void {
    this.phase = 'kickoff';
    this.kickFlying = false;
    this.kickT = 0;
    this.fair = false;
    this.athletes = [];
    this.air = null;
    const kickTeam = this.state.kickoffBy ?? (this.user === this.state.homeId ? this.state.awayId : this.state.homeId);
    const kickingLow = (kickTeam === this.state.homeId) === this.state.homeDefendsLow;
    this.kickDir = kickingLow ? 1 : -1;
    this.kickFrom = this.state.freeKick ? (kickingLow ? 20 : 80) : kickingLow ? 35 : 65;
    this.ball = { x: this.kickFrom, y: MID, z: 0, vx: 0, vy: 0 };
    this.focusX = this.kickFrom;
    const trailing = this.scoreOf(this.user) < this.scoreOf(this.other(this.user));
    this.canOnside = kickTeam === this.user && trailing && (this.state.quarter >= 4 || this.state.quarter >= 5);
    if (kickTeam !== this.user) {
      this.kickT = 0.35;
    }
  }

  private scoreOf(id: string): number {
    return this.state.score[id] ?? 0;
  }

  private other(id: string): string {
    return id === this.state.homeId ? this.state.awayId : this.state.homeId;
  }

  private launchKick(onside: boolean, err: number): void {
    this.kickFlying = true;
    this.kickT = 0;
    const kickTeam = this.state.kickoffBy ?? this.user;
    const receive = this.other(kickTeam);
    if (onside) {
      const ok = this.rng() < 0.34 + (1 - err) * 0.2;
      const x = this.kickFrom + this.kickDir * (10 + this.rng() * 6);
      this.follow(applyKickoff(this.state, { receiving: receive, x, touchback: false, onsideBy: ok ? kickTeam : receive }));
      this.say({ t: 'big', text: ok ? 'Onside kick recovered!' : 'Onside kick failed.', color: ok ? 'They stole it.' : 'The coverage team falls on it.' });
      return;
    }
    const travel = (this.state.freeKick ? 42 : 62) + this.rng() * 14 - err * 6;
    const land = this.kickFrom + this.kickDir * travel;
    this.kickTB = this.kickDir === 1 ? land >= 100 : land <= 0;
    this.kickLand = this.kickTB ? (this.kickDir === 1 ? 104 : -4) : land;
    this.ball.vx = this.kickDir * (this.kickTB ? 28 : 22);
  }

  private simKick(dt: number): void {
    const kickTeam = this.state.kickoffBy ?? this.other(this.user);
    if (!this.kickFlying) {
      this.kickT += dt;
      if (kickTeam !== this.user && this.kickT > 0.7) this.launchKick(false, 0.2);
      else if (kickTeam === this.user && this.kickT > 6) this.launchKick(false, 0.28);
      return;
    }
    this.kickT += dt;
    const dur = 1.15;
    const u = clamp(this.kickT / dur, 0, 1);
    this.ball.x = this.kickFrom + (this.kickLand - this.kickFrom) * u;
    this.ball.y = MID;
    this.ball.z = Math.sin(u * Math.PI) * 8;
    this.focusX = this.ball.x;
    if (u < 1) return;
    if (this.fair || this.kickTB || kickTeam === this.user) {
      const receive = this.other(kickTeam);
      this.say(this.kickTB ? { t: 'touchback', spot: 'the 30' } : { t: 'big', text: 'Fair catch.', color: 'They will take the spot and line up.' });
      this.follow(applyKickoff(this.state, { receiving: receive, x: this.kickLand, touchback: this.kickTB || this.fair }));
      return;
    }
    this.startReturn();
  }

  private startReturn(): void {
    this.phase = 'return';
    this.mode = 'return';
    this.playT = 0;
    this.returnDef = false;
    this.dir = this.kickDir === 1 ? -1 : 1;
    this.athletes = [];
    const receive = this.other(this.state.kickoffBy ?? this.user);
    const line = receive === this.cfg.homeId ? this.homeLine : this.awayLine;
    const ret = this.makeAth(line.rb, 'RET', 'off', 'skill', this.kickLand, MID, true);
    ret.speed = yps(line.rb.spd, 'skill');
    this.athletes.push(ret);
    this.carrier = 0;
    this.control = 'user';
    for (let i = 0; i < 6; i++) {
      const g = this.makeAth(line.db[i % line.db.length], `G${i}`, 'def', 'cover', this.kickLand - this.dir * (6 + i * 2), MID + (i - 2.5) * 4, false);
      g.speed = yps(78, 'cover');
      this.athletes.push(g);
    }
    this.ball = { x: ret.x, y: ret.y, z: 0, vx: 0, vy: 0 };
    this.sfx('catch');
  }

  private simReturn(dt: number, input: FrameInput): void {
    this.playT += dt;
    const ret = this.athletes[0];
    if (!ret) return;
    this.steerUser(ret, input, dt, this.dir);
    ret.x += ret.vx * dt;
    ret.y = clamp(ret.y + ret.vy * dt, 0.4, 52.9);
    this.ball.x = ret.x;
    this.ball.y = ret.y;
    this.focusX = ret.x;
    let tackled = false;
    for (let i = 1; i < this.athletes.length; i++) {
      const d = this.athletes[i];
      this.steer(d, ret.x + ret.vx * 0.25, ret.y, d.speed);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (hypot(d.x - ret.x, d.y - ret.y) < 1.15) tackled = true;
    }
    const attack = this.dir;
    const scored = attack === 1 ? ret.x >= 100 : ret.x <= 0;
    const oob = ret.y <= 0.45 || ret.y >= 52.85;
    if (scored) {
      const team = this.other(this.state.kickoffBy ?? this.user);
      this.state.score[team] += 6;
      this.state.pendingTry = true;
      this.state.tryTeam = team;
      this.state.tryDefensive = false;
      this.state.possession = team;
      this.state.direction = offenseDirection(this.state);
      this.pop('TOUCHDOWN', 'Kickoff return');
      this.say({ t: 'td', name: lastName(ret.name), yds: 90 });
      this.sfx('td');
      this.phase = 'try';
      return;
    }
    if (tackled || oob || this.playT > 6 || input.dive) {
      const receive = this.other(this.state.kickoffBy ?? this.user);
      this.follow(applyKickoff(this.state, { receiving: receive, x: ret.x, touchback: false }));
    }
  }

  private startCpu(): void {
    this.simSteps = this.planCpu(cloneState(this.state));
    this.simAt = 0;
    this.simWait = 0.45;
    this.simShown = [];
    this.phase = 'sim';
    this.say({ t: 'defense', text: `${teamById(this.state.possession).name} take over.` });
  }

  private planCpu(start: FieldState): SimStep[] {
    const steps: SimStep[] = [];
    let s = start;
    const offense = s.possession;
    let guard = 0;
    while (guard++ < 16 && !s.over && s.possession === offense && !s.pendingTry) {
      const offR = offense === this.user ? this.userOff : this.oppOff;
      const defR = (offense === this.user ? this.oppDef : this.userDef) + (offense !== this.user ? 0 : 0);
      const userD = offense !== this.user;
      const def = defR + (userD ? this.cfg.dc * 1.4 : 0);
      const off = offR + (offense === this.user ? this.cfg.oc : 0);
      const ytg = yardsToGoal(s.yardLine, s.direction);
      const p = clamp(0.44 + (off - def) * 0.012, 0.25, 0.74);
      const drain = 18 + this.rng() * 14;
      s = cloneState(s);
      if (!s.ot?.untimed) s.clock = Math.max(0, s.clock - (s.clockRunning || s.quarter > 0 ? drain * 0.15 : drain));
      // Drives burn realistic time. Apply a chunk directly.
      s.clock = Math.max(0, s.clock - drain * 0.55);
      let result: LiveResult;
      const roll = this.rng();
      if (s.clock <= 0 && s.down !== 4 && roll > 0.4) {
        result = { type: 'incomplete' };
      } else if (s.down === 4) {
        const dist = fieldGoalDistance(s.yardLine, s.direction);
        if (dist <= 52 || (ytg <= 8 && dist <= 60)) {
          const good = this.rng() < clamp(0.92 - dist / 78, 0.18, 0.9);
          result = { type: 'field-goal', good };
        } else if (ytg <= 2 && this.rng() < 0.55) {
          result = { type: 'advance', endX: s.yardLine + s.direction * (ytg + 0.4), oob: false };
        } else {
          const travel = 36 + this.rng() * 14;
          const endX = s.yardLine + s.direction * travel;
          result = { type: 'punt', endX, touchback: s.direction === 1 ? endX >= 100 : endX <= 0 };
        }
      } else if (roll < p * 0.55) {
        const gain = 2 + this.rng() * (ytg < 15 ? 7 : 11);
        const endX = s.yardLine + s.direction * gain;
        result = gain >= ytg - 0.2 ? { type: 'td' } : { type: 'advance', endX, oob: this.rng() < 0.1 };
      } else if (roll < p) {
        const gain = 6 + this.rng() * 14;
        const endX = s.yardLine + s.direction * gain;
        result = gain >= ytg - 0.2 ? { type: 'td' } : { type: 'advance', endX, oob: false };
      } else if (roll < p + 0.07) {
        const endX = s.yardLine - s.direction * (1 + this.rng() * 6);
        result = { type: 'advance', endX, oob: false, sack: true };
      } else if (roll < p + 0.11) {
        result = { type: 'interception', endX: clamp(s.yardLine + s.direction * 8, 8, 92), returnTd: this.rng() < 0.06 };
      } else result = { type: 'incomplete' };
      const res = applyLiveResult(s, result);
      const text = this.cpuText(result, s, res.state);
      steps.push({ text, state: cloneState(res.state), next: res.next, banner: res.banner });
      s = res.state;
      if (res.next === 'try') {
        const good = this.rng() < 0.95;
        const after = completeTry(s, good, false);
        steps.push({
          text: good ? 'Extra point is good.' : 'Extra point missed.',
          state: cloneState(after.state),
          next: after.next,
          banner: after.banner,
        });
        s = after.state;
        break;
      }
      if (res.next !== 'drive') break;
      if (s.clock <= 0) break;
    }
    if (!steps.length) steps.push({ text: 'The drive stalls.', state: cloneState(s), next: 'drive' });
    return steps;
  }

  private cpuText(result: LiveResult, before: FieldState, after: FieldState): string {
    if (result.type === 'td') return 'Touchdown.';
    if (result.type === 'field-goal') return result.good ? 'Field goal is good.' : 'Field goal misses.';
    if (result.type === 'punt') return result.touchback ? 'Punt, touchback.' : 'Punt downed.';
    if (result.type === 'interception') return result.returnTd ? 'Pick-six!' : 'Intercepted.';
    if (result.type === 'incomplete') return `${formatDown(before.down, before.toGo, yardsToGoal(before.yardLine, before.direction))} incomplete.`;
    if (result.type === 'advance') {
      const gain = Math.round((result.endX - before.yardLine) * before.direction);
      return result.sack ? `Sack, loss of ${Math.abs(gain)}.` : `${gain >= 0 ? 'Gain' : 'Loss'} of ${Math.abs(gain)}.`;
    }
    if (after.score[before.possession] !== before.score[before.possession]) return 'Score.';
    return 'Next play.';
  }

  private simCpu(dt: number): void {
    this.simWait -= dt;
    if (this.simWait > 0) return;
    if (this.simAt >= this.simSteps.length) {
      this.finishSim();
      return;
    }
    const step = this.simSteps[this.simAt++];
    this.state = cloneState(step.state);
    this.simShown.push(step.text);
    this.say({ t: 'defense', text: step.text });
    if (step.banner) this.banner = { big: step.banner.big, sub: step.banner.sub, life: 0.8 };
    this.simWait = 0.72;
    this.focusX = this.state.yardLine;
    if (this.simAt >= this.simSteps.length) this.simWait = 0.35;
  }

  skipSim(): void {
    if (this.phase !== 'sim' || !this.simSteps.length) return;
    const last = this.simSteps[this.simSteps.length - 1];
    this.simShown = this.simSteps.map((s) => s.text);
    this.state = cloneState(last.state);
    this.simAt = this.simSteps.length;
    this.finishSim();
  }

  private finishSim(): void {
    const last = this.simSteps[this.simSteps.length - 1];
    if (!last) return;
    this.state = cloneState(last.state);
    this.route(last.next);
  }

  simRest(): void {
    let guard = 0;
    let s = cloneState(this.state);
    while (!s.over && guard++ < 40) {
      if (s.pendingTry) {
        s = completeTry(s, this.rng() < 0.94, false).state;
        continue;
      }
      const steps = this.planCpu(s);
      s = steps[steps.length - 1]?.state ?? s;
      if (steps[steps.length - 1]?.next === 'halftime') {
        s.clock = 15 * 60;
      }
    }
    this.state = s;
    this.phase = 'gameover';
    this.route('gameover');
  }

  private simLive(dt: number, input: FrameInput): void {
    if (!this.trying) this.runClocks(dt, true);
    this.playT += dt;
    const play = PLAY_MAP[this.selected];
    if (this.mode === 'pass' && play?.kind === 'pass') {
      if (input.scramble || Math.abs(input.moveX) + Math.abs(input.moveY) > 0.35) {
        this.mode = 'carry';
        this.control = 'user';
        this.carrier = this.idx('QB');
      } else if (input.release && this.aim && this.playT > 0.12) {
        this.throwBall(this.aim.x, this.aim.y);
      } else if (input.aimX !== null && input.aimY !== null) {
        this.aim = { x: input.aimX, y: input.aimY };
      }
    }
    this.moveAthletes(dt, input);
    if (this.mode === 'air' && this.air) this.fly(dt);
    this.ballFollow();
    if (this.carrier >= 0) {
      const c = this.athletes[this.carrier];
      if (c && (this.mode === 'carry' || this.mode === 'return')) this.endChecks(c, input);
    }
    if (this.mode === 'pass') this.sackCheck();
    if (this.playT > 7.6 && this.mode !== 'air') {
      const c = this.athletes[this.carrier] ?? this.bySlot('QB');
      if (c) this.whistleCarry(c.x, false, false);
    }
  }

  private moveAthletes(dt: number, input: FrameInput): void {
    const qb = this.bySlot('QB');
    for (const a of this.athletes) {
      a.stumble = Math.max(0, a.stumble - dt);
      a.juke = Math.max(0, a.juke - dt);
      a.stiff = Math.max(0, a.stiff - dt);
      if (a.dive > 0) a.dive -= dt;
    }
    for (const a of this.athletes) {
      if (a.side === 'off' && a.role === 'ol') this.block(a, dt);
      else if (a.side === 'def' && (a.assign === 'rush' || a.role === 'rush')) this.rush(a, qb, dt);
      else if (a === this.athletes[this.carrier] && this.control === 'user' && (this.mode === 'carry' || this.mode === 'run')) {
        this.steerUser(a, input, dt, this.dir);
      } else if (a.side === 'off' && a.assign === 'route') this.followRoute(a, dt);
      else if (a.side === 'def' && this.mode !== 'carry' && this.mode !== 'return') this.cover(a, dt);
      else if (a.side === 'def') this.pursue(a, dt);
      if (a !== this.athletes[this.carrier] || this.control !== 'user') {
        a.x += a.vx * dt;
        a.y += a.vy * dt;
      } else {
        a.x += a.vx * dt;
        a.y += a.vy * dt;
      }
      a.y = clamp(a.y, -1, 54.4);
    }
    this.separate();
    if (qb && this.mode === 'pass') {
      let rushers = 0;
      for (const a of this.athletes) {
        if (a.side === 'def' && a.role === 'rush' && !a.free && hypot(a.x - qb.x, a.y - qb.y) < 3.1) rushers++;
      }
      this.pressure = clamp(rushers * 0.28, 0, 1);
    }
  }

  private steer(a: Ath, tx: number, ty: number, speed: number): void {
    const dx = tx - a.x;
    const dy = ty - a.y;
    const d = hypot(dx, dy);
    const sp = speed * (a.stumble > 0 ? 0.4 : 1);
    if (d < 0.25) {
      a.vx = 0;
      a.vy = 0;
      return;
    }
    a.vx = (dx / d) * sp;
    a.vy = (dy / d) * sp;
  }

  private steerUser(a: Ath, input: FrameInput, dt: number, dir: 1 | -1): void {
    if (input.juke && a.juke <= 0) {
      const side = input.moveX === 0 ? (this.rng() < 0.5 ? -1 : 1) : Math.sign(input.moveX);
      a.vy += side * a.speed * 1.45;
      a.juke = 0.46;
      for (const d of this.athletes) {
        if (d.side === 'def' && hypot(d.x - a.x, d.y - a.y) < 2.3) d.stumble = 0.34;
      }
      this.broken += 1;
      this.toast = { text: 'JUKE', life: 0.45 };
      this.sfx('juke');
    }
    if (input.stiff && a.stiff <= 0) {
      const near = this.athletes.find((d) => d.side === 'def' && hypot(d.x - a.x, d.y - a.y) < 1.8);
      if (near) {
        near.y += Math.sign(near.y - a.y || 1) * 1.7;
        near.stumble = 0.4;
        a.stiff = 0.7;
        this.toast = { text: 'STIFF ARM', life: 0.45 };
        this.broken += 1;
      }
    }
    if (input.dive && a.dive <= 0) {
      a.dive = 0.34;
      this.sfx('dive');
    }
    const sprint = input.sprint;
    let forward = 0.8;
    if (input.moveY > 0) forward += input.moveY * 0.34;
    if (input.moveY < 0) forward = 0.18;
    if (sprint) forward += 0.16;
    if (a.dive > 0) {
      a.vx = dir * a.speed * 1.22;
      a.vy *= 0.82;
      return;
    }
    a.vx = dir * a.speed * clamp(forward, 0.15, 1.28);
    a.vy = input.moveX * a.speed * 0.96;
    void dt;
  }

  private followRoute(a: Ath, dt: number): void {
    if (this.mode === 'air' || this.mode === 'carry') {
      if (this.air && a.eligible) this.steer(a, this.air.x1, this.air.y1, a.speed * 0.92);
      return;
    }
    const pt = a.route[Math.min(a.ri, a.route.length - 1)];
    if (!pt) return;
    const boost = 1 + this.cfg.oc * 0.02;
    this.steer(a, pt.x, pt.y, a.speed * boost);
    if (hypot(pt.x - a.x, pt.y - a.y) < 0.7 && a.ri < a.route.length - 1) a.ri++;
    void dt;
  }

  private block(a: Ath, dt: number): void {
    let best = -1;
    let bestD = 8;
    for (let i = 0; i < this.athletes.length; i++) {
      const d = this.athletes[i];
      if (d.side !== 'def' || d.role !== 'rush') continue;
      const dd = hypot(d.x - a.x, d.y - a.y);
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    const qb = this.bySlot('QB');
    if (best < 0 || !qb) {
      this.steer(a, a.ox + this.dir * 1.2, a.oy, a.speed);
      return;
    }
    const rusher = this.athletes[best];
    const mx = (rusher.x + qb.x) / 2;
    const my = (rusher.y + qb.y) / 2;
    this.steer(a, mx, my, a.speed);
    if (bestD < 1.45 && !rusher.free) {
      rusher.vx *= 0.35;
      rusher.vy *= 0.35;
      a.shed += dt * (0.35 + (rusher.rush - a.block) * 0.9);
      if (a.shed > 1) {
        if (!this.held && !this.freePlay && !this.trying && this.rng() < 0.16) {
          this.held = true;
          this.flag = { x: a.x, y: a.y, life: 2 };
        } else rusher.free = true;
      }
    }
  }

  private rush(a: Ath, qb: Ath | undefined, dt: number): void {
    if (!qb) return;
    const sp = a.speed * (a.free ? 1.15 : 0.72) * (1 + a.rush * 0.15);
    this.steer(a, qb.x, qb.y, sp);
    void dt;
  }

  private cover(a: Ath, dt: number): void {
    if (this.mode === 'air' && this.air) {
      this.steer(a, this.air.x1, this.air.y1, a.speed * (0.9 + a.cov * 0.2));
      return;
    }
    if (a.assign === 'man' && this.athletes[a.man]) {
      const m = this.athletes[a.man];
      const cushion = this.trueShell === 'blitz' ? 0.7 : 2.3;
      this.steer(a, m.x - this.dir * cushion, m.y, Math.min(a.speed, m.speed * (0.96 + a.cov * 0.08)));
    } else {
      this.steer(a, a.zoneX, a.zoneY, a.speed * 0.9);
    }
    void dt;
  }

  private pursue(a: Ath, dt: number): void {
    const c = this.athletes[this.carrier];
    if (!c) return;
    const lead = 0.35;
    this.steer(a, c.x + c.vx * lead, c.y + c.vy * lead * 0.7, a.speed * (a.stumble > 0 ? 0.45 : 1));
    void dt;
  }

  private separate(): void {
    for (let i = 0; i < this.athletes.length; i++) {
      for (let j = i + 1; j < this.athletes.length; j++) {
        const a = this.athletes[i];
        const b = this.athletes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.92 || d < 0.001) continue;
        const push = (0.92 - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        if (i !== this.carrier) {
          a.x -= ux * push;
          a.y -= uy * push;
        }
        if (j !== this.carrier) {
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }
  }

  private throwBall(x: number, y: number): void {
    const qb = this.bySlot('QB');
    if (!qb) return;
    const oc = 1 + this.cfg.oc * 0.045;
    let aimX = x;
    let aimY = y;
    let best = 99;
    let target = -1;
    const armSpeed = 23 + qb.arm * 16;
    for (let i = 0; i < this.athletes.length; i++) {
      const r = this.athletes[i];
      if (!r.eligible) continue;
      const flightGuess = clamp(hypot(r.x - qb.x, r.y - qb.y) / armSpeed, 0.3, 1.8);
      const lx = r.x + r.vx * flightGuess;
      const ly = r.y + r.vy * flightGuess;
      const d = hypot(lx - x, ly - y);
      if (d < best) {
        best = d;
        target = i;
        if (d < 7.5) {
          const pull = clamp((0.42 + qb.acc * 0.5) * oc, 0, 0.92);
          aimX = x + (lx - x) * pull;
          aimY = y + (ly - y) * pull;
        }
      }
    }
    const airDist = hypot(aimX - qb.x, aimY - qb.y);
    let err = (1 - qb.acc) * (1.05 + airDist * 0.05) + this.pressure * 2.15;
    if (this.mode === 'carry') err += 1.15;
    if (this.weather === 'rain') err *= 1.18;
    if (this.weather === 'snow') err *= 1.08;
    aimX += (this.rng() * 2 - 1) * err;
    aimY += (this.rng() * 2 - 1) * err * 0.75;
    const outside = Math.abs(qb.y - MID) > 9 || (qb.x - this.los) * this.dir > 0.4;
    if (this.pressure > 0.62 && best > 8.4 && !outside && !this.trying && !this.freePlay) {
      this.say({ t: 'grounding' });
      this.sfx('flag');
      this.flag = { x: qb.x, y: qb.y, life: 1.8 };
      const base = this.baseNow();
      this.finishApply(applyPenalty(base, { kind: 'grounding', inEndZone: isOwnEndZone(qb.x, this.dir) }));
      return;
    }
    if (this.pressure > 0.75 && this.rng() < 0.14 && !this.trying) this.rtp = true;
    const dur = clamp(airDist / armSpeed, 0.26, 2.15);
    this.air = { x0: qb.x, y0: qb.y, x1: aimX, y1: aimY, t: 0, dur, target };
    this.mode = 'air';
    this.thrown = true;
    this.box.att += 1;
    this.aim = null;
    this.sfx('throw');
    this.gainXp(qb.playerId, 1.2);
  }

  private fly(dt: number): void {
    if (!this.air) return;
    this.air.t += dt;
    const u = clamp(this.air.t / this.air.dur, 0, 1);
    this.ball.x = this.air.x0 + (this.air.x1 - this.air.x0) * u;
    this.ball.y = this.air.y0 + (this.air.y1 - this.air.y0) * u;
    this.ball.z = Math.sin(u * Math.PI) * clamp(this.air.dur * 4.2, 1.2, 7);
    this.focusX = this.ball.x;
    if (u < 1) return;
    this.resolveCatch();
  }

  private resolveCatch(): void {
    const spot = { x: this.ball.x, y: this.ball.y };
    const downfield = (spot.x - this.los) * this.dir;
    let rec = -1;
    let recD = 99;
    let def = -1;
    let defD = 99;
    for (let i = 0; i < this.athletes.length; i++) {
      const a = this.athletes[i];
      const d = hypot(a.x - spot.x, a.y - spot.y);
      if (a.eligible && d < recD) {
        recD = d;
        rec = i;
      }
      if (a.side === 'def' && d < defD) {
        defD = d;
        def = i;
      }
    }
    const catchR = (i: number) => 1.35 + this.athletes[i].hands * 1.45 + this.cfg.oc * 0.08;
    const qb = this.bySlot('QB');
    if (rec >= 0 && def >= 0 && downfield > 5 && defD < 1.25 && recD < 3.1 && !this.trying && !this.freePlay && !this.held && this.rng() < 0.11) {
      this.dpi = { x: this.athletes[rec].x };
      this.flag = { x: this.athletes[rec].x, y: this.athletes[rec].y, life: 2 };
      this.whistleCatch({ type: 'incomplete' }, qb, rec);
      return;
    }
    if (def >= 0 && defD < 1.55 && (rec < 0 || defD < recD - 0.15)) {
      const db = this.athletes[def];
      const hands = rec >= 0 ? this.athletes[rec].hands : 0.7;
      const intChance = clamp(0.22 + db.cov * 0.5 - hands * 0.2, 0.08, 0.72);
      if (this.rng() < intChance) {
        this.sfx('int');
        this.carrier = def;
        this.mode = 'return';
        this.returnDef = true;
        this.control = 'none';
        this.playT = Math.min(this.playT, 5);
        this.box.ints += 1;
        this.toast = { text: 'INTERCEPTION', life: 0.8 };
        return;
      }
      this.whistleCatch({ type: 'incomplete' }, qb, rec);
      return;
    }
    if (rec >= 0 && recD <= catchR(rec)) {
      const r = this.athletes[rec];
      const drop = (1 - r.hands) * 0.18 + (this.weather === 'rain' ? 0.04 : 0);
      if (this.rng() < drop) {
        this.say({ t: 'drop', to: lastName(r.name) });
        this.whistleCatch({ type: 'incomplete' }, qb, rec);
        return;
      }
      this.carrier = rec;
      this.mode = 'carry';
      this.control = 'user';
      this.air = null;
      this.ball.z = 0;
      this.sfx('catch');
      this.gainXp(r.playerId, 2);
      if (isTouchdown(r.x, this.dir)) this.whistleCarry(r.x, false, false);
      return;
    }
    this.whistleCatch({ type: 'incomplete' }, qb, rec);
  }

  private whistleCatch(result: LiveResult, qb: Ath | undefined, rec: number): void {
    if (result.type === 'incomplete' && qb) {
      this.say({ t: 'incomplete', qb: lastName(qb.name) });
      this.notePlay('Incomplete', '');
    }
    void rec;
    this.finishNatural(result, 0, this.los);
  }

  private sackCheck(): void {
    const qb = this.bySlot('QB');
    if (!qb || this.mode !== 'pass') return;
    for (const a of this.athletes) {
      if (a.side !== 'def' || a.role !== 'rush' || a.stumble > 0) continue;
      if (!a.free && a.shed < 1 && hypot(a.x - qb.x, a.y - qb.y) > 1.15) continue;
      if (hypot(a.x - qb.x, a.y - qb.y) < 1.05 && this.playT > 0.28) {
        this.sfx('tackle');
        this.box.sacks += 1;
        const yds = Math.round((qb.x - this.los) * this.dir);
        this.say({ t: 'sack', qb: lastName(qb.name), yds });
        this.notePlay(`Sack ${yds}`, 'Sack');
        this.pop('SACK');
        this.finishNatural({ type: 'advance', endX: qb.x, oob: false, sack: true }, yds, qb.x);
        return;
      }
    }
  }

  private endChecks(c: Ath, input: FrameInput): void {
    if (c.dive > 0 && c.dive < 0.02) {
      this.whistleCarry(c.x, false, false);
      return;
    }
    if (isTouchdown(c.x, this.returnDef ? (this.dir === 1 ? -1 : 1) : this.dir)) {
      if (this.returnDef) {
        this.finishNatural({ type: 'interception', endX: c.x, returnTd: true }, 0, c.x);
        return;
      }
      this.whistleCarry(c.x, false, false);
      return;
    }
    if (!this.returnDef && isOwnEndZone(c.x, this.dir) && this.mode === 'carry') {
      this.finishNatural({ type: 'safety' }, 0, c.x);
      return;
    }
    if (c.y <= 0.35 || c.y >= 52.95) {
      this.whistleCarry(clamp(c.x, -2, 102), true, false);
      return;
    }
    let meter = 0;
    let hit = 0;
    for (const d of this.athletes) {
      if (d.side === c.side || d.stumble > 0) continue;
      const dd = hypot(d.x - c.x, d.y - c.y);
      if (dd < 1.2) {
        meter += 0.5 + d.power;
        hit = Math.max(hit, d.power);
        if (this.rng() < 0.02 && !this.face && !this.trying) this.face = { x: c.x };
      }
    }
    if (meter > 1.15) {
      const brk = c.power * 0.2 * (1.05 - hit);
      if (this.rng() < brk) {
        this.broken += 1;
        this.toast = { text: 'BROKEN TACKLE', life: 0.6 };
        this.say({ t: 'broken', name: lastName(c.name) });
        for (const d of this.athletes) if (d.side !== c.side && hypot(d.x - c.x, d.y - c.y) < 1.6) d.stumble = 0.4;
        this.sfx('break');
        return;
      }
      if (this.rng() < 0.045 * (0.6 + hit) * (this.weather === 'rain' ? 1.35 : 1)) {
        this.fumbleNow(c);
        return;
      }
      this.sfx('tackle');
      this.whistleCarry(c.x, false, false);
    }
    void input;
  }

  private fumbleNow(c: Ath): void {
    let best = c;
    let bestD = 99;
    for (const a of this.athletes) {
      const d = hypot(a.x - c.x, a.y - c.y);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    const lost = best.side === 'def';
    this.sfx('whistle');
    this.pop('FUMBLE');
    this.say({ t: 'fumble', lost, name: lastName(c.name) });
    if (lost && isTouchdown(best.x, this.dir === 1 ? -1 : 1)) {
      this.finishNatural({ type: 'fumble', endX: best.x, lost: true, td: true }, 0, best.x);
      return;
    }
    this.finishNatural({ type: 'fumble', endX: c.x, lost }, Math.round((c.x - this.los) * this.dir), c.x);
  }

  private whistleCarry(x: number, oob: boolean, sack: boolean): void {
    const c = this.athletes[this.carrier];
    if (this.returnDef) {
      this.finishNatural({ type: 'interception', endX: clamp(x, 2, 98), returnTd: false }, 0, x);
      return;
    }
    if (this.mode === 'carry' && this.trying === 'two') {
      const scored = isTouchdown(x, this.dir);
      this.say({ t: 'try', good: scored, two: true });
      this.finishApply(completeTry(this.state, scored, true));
      return;
    }
    const start = this.los;
    const gain = (x - start) * this.dir;
    const runner = c ? lastName(c.name) : 'Ball carrier';
    if (isTouchdown(x, this.dir)) {
      this.say({ t: 'td', name: runner, yds: Math.max(1, gain) });
      this.notePlay(`${runner} touchdown`, 'TD');
      if (this.drive) this.drive.result = 'Touchdown';
      this.statScore(c, gain, true);
      this.pop('TOUCHDOWN');
      this.finishNatural({ type: 'td' }, gain, x);
      return;
    }
    if (isOwnEndZone(x, this.dir)) {
      this.finishNatural({ type: 'safety' }, gain, x);
      return;
    }
    const first = gain >= this.state.toGo - 0.05;
    if (c && this.selected && PLAY_MAP[this.selected]?.kind !== 'pass') {
      this.box.rushAtt += 1;
      this.box.rushYds += Math.round(gain);
      this.gainXp(c.playerId, Math.max(0, gain) * 0.2 + 1);
    } else if (c && this.thrown) {
      this.box.comp += 1;
      this.box.passYds += Math.round(gain);
      const rec = this.box.rec[c.playerId] ?? { name: c.name, c: 0, y: 0, td: 0 };
      rec.c += 1;
      rec.y += Math.round(gain);
      this.box.rec[c.playerId] = rec;
      this.gainXp(c.playerId, Math.max(0, gain) * 0.15 + 2);
      this.say({ t: 'complete', qb: lastName(this.bySlot('QB')?.name ?? 'QB'), to: runner, yds: gain, first });
    } else if (c) {
      this.box.rushAtt += 1;
      this.box.rushYds += Math.round(gain);
      this.say({ t: 'run', name: runner, yds: gain, first });
      this.gainXp(c.playerId, Math.max(0, gain) * 0.18 + 1);
    }
    this.notePlay(`${runner} ${Math.round(gain)}`, first ? 'First down' : '');
    if (first) this.pop('FIRST DOWN');
    if (oob) this.sfx('whistle');
    this.finishNatural({ type: 'advance', endX: x, oob, sack }, gain, x);
  }

  private statScore(c: Ath | undefined, gain: number, td: boolean): void {
    if (!c || !td) return;
    if (this.thrown) {
      this.box.comp += 1;
      this.box.passYds += Math.round(gain);
      this.box.passTd += 1;
      const rec = this.box.rec[c.playerId] ?? { name: c.name, c: 0, y: 0, td: 0 };
      rec.c += 1;
      rec.y += Math.round(gain);
      rec.td += 1;
      this.box.rec[c.playerId] = rec;
      this.gainXp(this.bySlot('QB')?.playerId ?? '', 8);
    } else {
      this.box.rushAtt += 1;
      this.box.rushYds += Math.round(gain);
      this.box.rushTd += 1;
    }
    this.gainXp(c.playerId, 10);
  }

  private finishNatural(result: LiveResult, gain: number, endX: number): void {
    if (this.returnDef && result.type === 'interception') {
      const db = this.athletes[this.carrier];
      this.say({ t: 'int', by: lastName(db?.name ?? 'Defense'), qb: lastName(this.bySlot('QB')?.name ?? 'QB') });
      this.pop(result.returnTd ? 'TOUCHDOWN' : 'INTERCEPTION');
      if (this.drive) this.drive.result = 'Interception';
    }
    if (this.trying === 'two') {
      const scored = result.type === 'td';
      this.say({ t: 'try', good: scored, two: true });
      this.finishApply(completeTry(this.state, scored, true));
      return;
    }
    const base = this.baseNow();
    if (this.freePlay) {
      this.offer({ kind: 'offsides' }, result, base, gain);
      return;
    }
    if (this.held) {
      const td = result.type === 'td';
      const turnover = result.type === 'interception' || (result.type === 'fumble' && result.lost);
      if (defenseAcceptsHolding(gain, turnover, td)) {
        this.say({ t: 'penalty', name: 'Offensive Holding', decision: 'Defense accepts. Ten yards, replay the down.' });
        this.sfx('flag');
        this.finishApply(applyPenalty(base, { kind: 'holding' }));
      } else {
        this.say({ t: 'penalty', name: 'Offensive Holding', decision: 'Defense declines. The play stands.' });
        this.finishApply(applyLiveResult(base, result));
      }
      return;
    }
    if (this.dpi) {
      this.offer({ kind: 'dpi', foulX: this.dpi.x }, result, base, gain);
      return;
    }
    if (this.rtp && result.type !== 'td') {
      this.offer({ kind: 'roughing' }, result, base, gain);
      return;
    }
    if (this.face && result.type !== 'td') {
      this.offer({ kind: 'facemask', endX: this.face.x }, result, base, gain);
      return;
    }
    this.finishApply(applyLiveResult(base, result));
  }

  private offer(pen: Penalty, natural: LiveResult, base: FieldState, _gain: number): void {
    this.choice = { pen, natural, base };
    this.choiceWait = 0;
    this.phase = 'choice';
    this.mode = 'idle';
    this.sfx('flag');
    this.say({
      t: 'penalty',
      name: penaltyName(pen),
      decision: 'Accept the flag, or decline and take the play.',
    });
  }

  acceptFlag(accept: boolean): void {
    if (!this.choice) return;
    const { pen, natural, base } = this.choice;
    this.choice = null;
    if (accept) this.finishApply(applyPenalty(base, pen));
    else this.finishApply(applyLiveResult(base, natural));
  }

  private finishApply(res: Resolution): void {
    this.mode = 'idle';
    this.air = null;
    this.control = 'none';
    this.trying = '';
    this.athletes.forEach((a) => {
      a.vx = 0;
      a.vy = 0;
    });
    this.follow(res);
  }

  private baseNow(): FieldState {
    const s = cloneState(this.snapState ?? this.state);
    s.clock = this.state.clock;
    s.clockRunning = this.state.clockRunning;
    s.twoMinuteFired = this.state.twoMinuteFired;
    s.pendingTwoMinute = this.state.pendingTwoMinute;
    s.score = { ...this.state.score };
    s.timeouts = { ...this.state.timeouts };
    return s;
  }

  chooseTry(kind: 'pat' | 'two'): void {
    if (this.phase !== 'try') return;
    if (kind === 'pat') {
      this.meterKind = 'pat';
      this.meter = 0;
      this.meterDir = 1;
      this.phase = 'meter';
      this.trying = 'pat';
      return;
    }
    this.trying = 'two';
    this.state.yardLine = this.state.direction === 1 ? 98 : 2;
    this.state.down = 1;
    this.state.toGo = 2;
    this.state.clockRunning = false;
    this.phase = 'playcall';
    this.playClock = this.playClockMax;
    this.selected = '';
    this.buildStanding(null);
    this.say({ t: 'big', text: 'Two-point try from the 2.', color: 'One play. Get in the end zone.' });
  }

  private buildStanding(play: PlayDef | null): void {
    this.athletes = [];
    this.los = this.state.yardLine;
    this.dir = this.state.direction;
    this.ball = { x: this.los + this.dir * -5.3, y: MID, z: 0, vx: 0, vy: 0 };
    this.focusX = this.los;
    const off = this.offenseLine();
    const def = this.defenseLine();
    const map: Record<string, Player | undefined> = {
      QB: off.qb, RB: off.rb, WR1: off.wr[0], WR2: off.wr[1], SLOT: off.wr[2], TE: off.te,
      LT: off.ol[0], LG: off.ol[1], C: off.ol[2], RG: off.ol[3], RT: off.ol[4],
    };
    for (const spot of OFF) {
      const p = map[spot.slot] ?? off.ol[0];
      const wx = this.los + spot.dx * this.dir;
      const wy = clamp(MID + spot.dy, 1.4, 51.8);
      this.athletes.push(this.makeAth(p, spot.slot, 'off', spot.role, wx, wy, ['WR1', 'WR2', 'SLOT', 'TE', 'RB'].includes(spot.slot)));
    }
    const shells = ['cover1', 'cover2', 'cover3', 'blitz'] as const;
    this.trueShell = shells[Math.floor(this.rng() * shells.length)];
    const honest = this.rng() < 0.62 + this.offenseLine().qb.acc / 99 * 0.25;
    const shown = honest ? this.trueShell : shells[Math.floor(this.rng() * shells.length)];
    this.read = shown === 'blitz' ? 'Blitz look' : shown === 'cover1' ? 'Man coverage' : shown === 'cover2' ? 'Two-deep zone' : 'Zone shell';
    const dPlayers = [def.dl[0], def.dl[1], def.dl[2], def.dl[3], def.lb[0], def.lb[1], def.db[0], def.db[1], def.db[2], def.db[3], def.db[4]];
    DEF.forEach((spot, i) => {
      const wx = this.los + spot.dx * this.dir;
      const wy = clamp(MID + spot.dy, 1.4, 51.8);
      const ath = this.makeAth(dPlayers[i] ?? def.db[0], spot.slot, 'def', spot.role, wx, wy, false);
      this.athletes.push(ath);
    });
    this.assignDefense();
    if (play) this.paintRoutes(play);
    this.carrier = this.idx('QB');
  }

  private assignDefense(): void {
    const man: Record<string, string> = { CB1: 'WR1', CB2: 'WR2', NB: 'SLOT', SS: 'TE', FS: 'RB' };
    for (const a of this.athletes) {
      if (a.side !== 'def') continue;
      if (a.role === 'rush') a.assign = 'rush';
      else if (this.trueShell === 'blitz' && a.role === 'lb') a.assign = 'rush';
      else if (this.trueShell === 'cover1' || this.trueShell === 'blitz') {
        const slot = man[a.slot];
        a.assign = slot ? 'man' : 'zone';
        a.man = slot ? this.idx(slot) : -1;
      } else {
        a.assign = 'zone';
        const deep = this.trueShell === 'cover2' ? 16 : 14;
        if (a.slot === 'FS') this.zone(a, deep, 0);
        else if (a.slot === 'SS') this.zone(a, this.trueShell === 'cover2' ? deep : 8, 8);
        else if (a.slot === 'CB1') this.zone(a, this.trueShell === 'cover2' ? 5 : deep, -16);
        else if (a.slot === 'CB2') this.zone(a, this.trueShell === 'cover2' ? 5 : deep, 16);
        else if (a.slot === 'NB') this.zone(a, 5, -18);
        else if (a.slot === 'MLB') this.zone(a, 6, -3);
        else if (a.slot === 'WLB') this.zone(a, 6, 5);
      }
    }
  }

  private zone(a: Ath, dx: number, dy: number): void {
    a.zoneX = this.los + dx * this.dir;
    a.zoneY = clamp(MID + dy, 2, 51);
  }

  private paintRoutes(play: PlayDef): void {
    for (const route of play.routes) {
      const a = this.bySlot(route.slot);
      if (!a) continue;
      let x = a.ox;
      let y = a.oy;
      a.route = route.points.map((p) => {
        x = a.ox + p.dx * this.dir;
        y = clamp(a.oy + p.dy, 1.2, 52);
        return { x, y };
      });
      a.ri = 0;
      a.assign = 'route';
    }
  }

  private makeAth(p: Player, slot: string, side: 'off' | 'def', role: Ath['role'], x: number, y: number, eligible: boolean): Ath {
    const speedRating = role === 'qb' ? p.spd : role === 'ol' ? p.blk : role === 'rush' ? p.rush : role === 'cover' || role === 'lb' ? p.spd : p.spd;
    return {
      id: `${side}-${slot}`,
      playerId: p.id,
      name: p.name,
      num: p.num,
      slot,
      side,
      role,
      x, y, vx: 0, vy: 0, ox: x, oy: y,
      speed: yps(speedRating, role),
      acc: p.acc / 99,
      arm: p.arm / 99,
      hands: p.hands / 99,
      power: p.pow / 99,
      cov: p.cov / 99,
      rush: p.rush / 99,
      block: p.blk / 99,
      route: [],
      ri: 0,
      assign: role === 'ol' ? 'block' : 'zone',
      man: -1,
      zoneX: x,
      zoneY: y,
      stumble: 0,
      juke: 0,
      stiff: 0,
      dive: 0,
      shed: 0,
      free: false,
      eligible,
      highlight: false,
    };
  }

  private offenseLine(): Lineup {
    return this.state.possession === this.cfg.homeId ? this.homeLine : this.awayLine;
  }

  private defenseLine(): Lineup {
    return this.state.possession === this.cfg.homeId ? this.awayLine : this.homeLine;
  }

  private idx(slot: string): number {
    return this.athletes.findIndex((a) => a.slot === slot && a.side === 'off');
  }

  private bySlot(slot: string): Ath | undefined {
    return this.athletes.find((a) => a.slot === slot && a.side === 'off');
  }

  private ballFollow(): void {
    if (this.mode === 'air') return;
    const c = this.athletes[this.carrier];
    if (!c) return;
    this.ball.x = c.x;
    this.ball.y = c.y;
    this.ball.z = c.dive > 0 ? 0.2 : 0;
    this.focusX = c.x;
  }

  private idleShift(dt: number): void {
    const t = performance.now() / 1000;
    for (const a of this.athletes) {
      a.x = a.ox + Math.sin(t * 2 + a.oy) * 0.05;
      a.y = a.oy;
      void dt;
    }
    this.focusX = this.los;
  }

  private gainXp(id: string, n: number): void {
    if (!id || n <= 0) return;
    this.box.xp[id] = (this.box.xp[id] ?? 0) + n;
  }

  private colors(): { offPri: string; offSec: string; defPri: string; defSec: string } {
    const offId = this.phase === 'return' ? this.other(this.state.kickoffBy ?? this.user) : this.state.possession;
    const off = teamById(offId);
    const def = teamById(offId === this.state.homeId ? this.state.awayId : this.state.homeId);
    return { offPri: off.pri, offSec: off.sec, defPri: def.pri, defSec: def.sec };
  }

  view(): Snapshot {
    const s = this.state;
    const ytg = yardsToGoal(s.yardLine, s.direction || 1);
    const abbr = (id: string) => teamById(id).abbr;
    const cols = this.colors();
    const firstX = s.yardLine + s.toGo * (s.direction || 1);
    let aim = this.aim;
    let highlight = '';
    if (aim && this.mode === 'pass') {
      let best = 8;
      for (const a of this.athletes) {
        if (!a.eligible) continue;
        const d = hypot(a.x + a.vx * 0.4 - aim.x, a.y + a.vy * 0.4 - aim.y);
        if (d < best) {
          best = d;
          highlight = a.slot;
        }
      }
    }
    const guys: Guy[] = this.athletes.map((a) => ({
      x: a.x,
      y: a.y,
      num: a.num,
      name: a.side === 'off' && (a.eligible || a.role === 'qb' || a.slot === 'RB') ? lastName(a.name) : '',
      side: a.side,
      slot: a.slot,
      ball: this.athletes[this.carrier] === a && this.mode !== 'air',
      dive: a.dive > 0,
      stumble: a.stumble > 0,
      highlight: a.slot === highlight,
      jersey: a.side === 'off' ? cols.offPri : cols.defSec,
      helmet: a.side === 'off' ? cols.offPri : cols.defPri,
      pants: a.side === 'off' ? cols.offSec : cols.defPri,
    }));
    const routes = this.phase === 'presnap' || this.phase === 'live'
      ? this.athletes.filter((a) => a.route.length).map((a) => [{ x: a.ox, y: a.oy }, ...a.route])
      : [];
    const pen = this.choice
      ? {
          name: penaltyName(this.choice.pen),
          detail: 'The captain can live with the foul or take what happened on the field.',
          accept: `Accept · ${stateSummary(applyPenalty(this.choice.base, this.choice.pen).state, abbr)}`,
          decline: `Decline · ${stateSummary(applyLiveResult(this.choice.base, this.choice.natural).state, abbr)}`,
        }
      : null;
    const prompts: Record<string, string> = {
      playcall: 'Pick a play. The play clock is live.',
      presnap: 'Routes are on the field. Snap when you are ready.',
      live: this.mode === 'pass' ? 'Drag to lead a receiver. Release to throw.' : 'Steer with the left stick or WASD. Juke, dive, stiff-arm.',
      meter: this.meterKind === 'pat' ? 'Tap when the bar is centered.' : 'Tap the meter. Center is perfect.',
      kickoff: this.state.kickoffBy === this.user ? 'Kick off, or try an onside if you are trailing.' : 'Kick incoming. Fair catch or take the return.',
      return: 'North-south. Make one miss.',
      try: 'Kick from the 15, or go from the 2.',
      sim: 'Defense is on the field.',
      choice: 'Accept or decline the flag.',
      halftime: 'Halftime. Teams switch ends.',
      ot: 'Overtime. First team to receive is set.',
      gameover: 'Final.',
      quarter: 'End of the quarter.',
      celebrate: 'Next play coming up.',
    };
    return {
      phase: this.phase,
      quarter: s.quarter,
      clock: s.clock,
      playClock: this.playClock,
      playClockMax: this.playClockMax,
      down: s.down,
      toGo: s.toGo,
      yardLine: s.yardLine,
      direction: s.direction,
      possession: s.possession,
      homeId: s.homeId,
      awayId: s.awayId,
      homeDefendsLow: s.homeDefendsLow,
      score: s.score,
      timeouts: s.timeouts,
      clockRunning: s.clockRunning,
      weather: this.weather,
      players: guys,
      ball: { x: this.ball.x, y: this.ball.y, z: this.ball.z },
      routes,
      aim,
      losX: this.phase === 'live' || this.phase === 'presnap' || this.phase === 'playcall' ? this.los : s.yardLine,
      firstX,
      focusX: this.focusX,
      banner: this.banner ? { big: this.banner.big, sub: this.banner.sub } : null,
      toast: this.toast?.text ?? null,
      flag: this.flag ? { x: this.flag.x, y: this.flag.y } : null,
      shake: this.shake,
      playName: this.playName,
      read: this.read,
      audibles: this.audibles,
      feed: this.feed,
      prompt: prompts[this.phase] ?? '',
      meter: this.phase === 'meter' ? this.meter : null,
      meterLabel: this.meterKind === 'fg' ? `${fieldGoalDistance(s.yardLine, s.direction)}-yard field goal` : this.meterKind === 'pat' ? 'Extra point from the 15' : this.meterKind === 'punt' ? 'Punt' : 'Kickoff',
      penalty: pen,
      drives: this.drives,
      box: this.box,
      userTeam: this.user,
      ...cols,
      fgDistance: fieldGoalDistance(s.yardLine, s.direction || 1),
      canKneel: this.canKneel(),
      canSpike: this.canSpike(),
      canOnside: this.canOnside && this.phase === 'kickoff',
      redzone: ytg <= 20,
      twoMinute: (s.quarter === 2 || s.quarter === 4) && s.clock <= 120,
      selected: this.selected,
      simLines: this.simShown,
      waitingOn: this.phase,
      liveMode: this.mode,
      userKicks: (this.state.kickoffBy ?? this.other(this.user)) === this.user,
    };
  }

  /** Test hook: skip kickoff and give the user the ball. */
  testDrive(yardLine: number): void {
    this.state.possession = this.user;
    this.state.direction = offenseDirection(this.state);
    this.state.yardLine = yardLine;
    this.state.down = 1;
    this.state.toGo = Math.min(10, yardsToGoal(yardLine, this.state.direction));
    this.state.clockRunning = false;
    this.state.clock = 12 * 60;
    this.phase = 'playcall';
    this.driveTeam = '';
    this.goDrive();
  }
}

export function emptyInput(): FrameInput {
  return { aimX: null, aimY: null, release: false, moveX: 0, moveY: 0, sprint: false, juke: false, dive: false, stiff: false, scramble: false };
}
