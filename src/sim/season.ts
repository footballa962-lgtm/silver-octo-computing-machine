import { DIVISIONS, TEAMS, teamById } from '../data/teams';
import { hashString, mulberry32 } from '../data/names';
import type { Conf } from '../types';

export interface SchedGame {
  home: string;
  away: string;
  homeScore?: number;
  awayScore?: number;
  played: boolean;
}

export interface SchedWeek {
  week: number;
  bye: boolean;
  games: SchedGame[];
}

export interface Standing {
  id: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
}

export interface BracketSlot {
  id: string;
  round: 'wild' | 'div' | 'conf' | 'champ';
  conf: Conf | 'NFL';
  home?: string;
  away?: string;
  seedHome?: number;
  seedAway?: number;
  homeScore?: number;
  awayScore?: number;
  winner?: string;
}

export interface Bracket {
  seeds: Record<Conf, string[]>;
  slots: BracketSlot[];
  champion?: string;
  runner?: string;
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function pairsM1(year: number): [number, number][] {
  const k = ((year % 3) + 3) % 3;
  const afc: [number, number][][] = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ];
  const base = afc[k];
  return [...base, ...base.map(([a, b]) => [a + 4, b + 4] as [number, number])];
}

function pairsM2(year: number): [number, number][] {
  const s = ((year % 4) + 4) % 4;
  const pairs: [number, number][] = [];
  for (let d = 0; d < 4; d++) pairs.push([d, 4 + ((d + s) % 4)]);
  return pairs;
}

function allMatchings(allowed: boolean[][], used: boolean[][]): [number, number][][] {
  const out: [number, number][][] = [];
  const matched = Array(8).fill(false);
  const pairs: [number, number][] = [];
  const bt = (i: number) => {
    while (i < 8 && matched[i]) i++;
    if (i >= 8) {
      out.push(pairs.map((p) => [p[0], p[1]] as [number, number]));
      return;
    }
    for (let j = i + 1; j < 8; j++) {
      if (matched[j] || !allowed[i][j] || used[i][j]) continue;
      matched[i] = matched[j] = true;
      pairs.push([i, j]);
      bt(i + 1);
      pairs.pop();
      matched[i] = matched[j] = false;
    }
  };
  bt(0);
  return out;
}

function extraMatchings(year: number): [number, number][][] {
  const ban = new Set<string>();
  for (const [a, b] of pairsM1(year)) ban.add(pairKey(a, b));
  for (const [a, b] of pairsM2(year)) ban.add(pairKey(a, b));
  const allowed = Array.from({ length: 8 }, () => Array(8).fill(false));
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) allowed[i][j] = allowed[j][i] = !ban.has(pairKey(i, j));
  }
  const used = Array.from({ length: 8 }, () => Array(8).fill(false));
  const m1s = allMatchings(allowed, used);
  for (const m1 of m1s) {
    for (const [a, b] of m1) used[a][b] = used[b][a] = true;
    const m2s = allMatchings(allowed, used);
    for (const m2 of m2s) {
      for (const [a, b] of m2) used[a][b] = used[b][a] = true;
      const m3s = allMatchings(allowed, used);
      if (m3s.length) {
        for (const [a, b] of m2) used[a][b] = used[b][a] = false;
        for (const [a, b] of m1) used[a][b] = used[b][a] = false;
        return [m1, m2, m3s[0]];
      }
      for (const [a, b] of m2) used[a][b] = used[b][a] = false;
    }
    for (const [a, b] of m1) used[a][b] = used[b][a] = false;
  }
  throw new Error(`No extra matchings for year ${year}`);
}

function crossGames(divA: string[], divB: string[], year: number): SchedGame[][] {
  const weeks: SchedGame[][] = [[], [], [], []];
  for (let w = 0; w < 4; w++) {
    for (let i = 0; i < 4; i++) {
      const j = (i + w) % 4;
      const a = divA[i];
      const b = divB[j];
      const home = (i + w) % 2 === 0 ? a : b;
      weeks[w].push({ home, away: home === a ? b : a, played: false });
    }
  }
  return weeks;
}

function slotGames(pairs: [number, number][], year: number): SchedGame[] {
  const games: SchedGame[] = [];
  for (const [da, db] of pairs) {
    for (let i = 0; i < 4; i++) {
      const a = DIVISIONS[da].teams[i];
      const b = DIVISIONS[db].teams[i];
      const home = hashString(`${a}|${b}|${year}`) % 2 === 0 ? (a < b ? a : b) : a < b ? b : a;
      games.push({ home, away: home === a ? b : a, played: false });
    }
  }
  return games;
}

export function buildSchedule(year: number): SchedWeek[] {
  const play: SchedGame[][] = [];
  for (let leg = 0; leg < 2; leg++) {
    for (let round = 0; round < 3; round++) {
      const games: SchedGame[] = [];
      const pairs = [
        [[0, 1], [2, 3]],
        [[0, 2], [1, 3]],
        [[0, 3], [1, 2]],
      ][round];
      for (const div of DIVISIONS) {
        for (const [i, j] of pairs) {
          const a = div.teams[i];
          const b = div.teams[j];
          games.push(leg === 0 ? { home: a, away: b, played: false } : { home: b, away: a, played: false });
        }
      }
      play.push(games);
    }
  }
  const divs = DIVISIONS.map((d) => d.teams);
  const merge = (pairs: [number, number][], salt: number) => {
    const weeks: SchedGame[][] = [[], [], [], []];
    for (const [a, b] of pairs) {
      const part = crossGames(divs[a], divs[b], year + salt);
      for (let w = 0; w < 4; w++) weeks[w].push(...part[w]);
    }
    return weeks;
  };
  play.push(...merge(pairsM1(year), 0));
  play.push(...merge(pairsM2(year), 3));
  for (const matching of extraMatchings(year)) play.push(slotGames(matching, year));
  if (play.length !== 17) throw new Error(`Expected 17 play weeks, got ${play.length}`);
  const weeks: SchedWeek[] = play.map((games, i) => ({ week: i + 1, bye: false, games }));
  weeks.splice(8, 0, { week: 9, bye: true, games: [] });
  weeks.forEach((w, i) => {
    w.week = i + 1;
  });
  return weeks;
}

export function scheduleAudit(year: number): string[] {
  const weeks = buildSchedule(year);
  const errors: string[] = [];
  const opp = new Map<string, Map<string, number>>();
  for (const t of TEAMS) opp.set(t.id, new Map());
  const seenWeek = new Map<string, Set<number>>();
  for (const t of TEAMS) seenWeek.set(t.id, new Set());
  for (const w of weeks) {
    if (w.bye) {
      if (w.games.length) errors.push(`bye week ${w.week} has games`);
      continue;
    }
    const used = new Set<string>();
    for (const g of w.games) {
      if (g.home === g.away) errors.push('self game');
      if (used.has(g.home) || used.has(g.away)) errors.push(`double book week ${w.week}`);
      used.add(g.home);
      used.add(g.away);
      seenWeek.get(g.home)!.add(w.week);
      seenWeek.get(g.away)!.add(w.week);
      const add = (a: string, b: string) => {
        const m = opp.get(a)!;
        m.set(b, (m.get(b) ?? 0) + 1);
      };
      add(g.home, g.away);
      add(g.away, g.home);
    }
    if (used.size !== 32) errors.push(`week ${w.week} has ${used.size} teams`);
  }
  for (const t of TEAMS) {
    const m = opp.get(t.id)!;
    let games = 0;
    for (const n of m.values()) games += n;
    if (games !== 17) errors.push(`${t.id} plays ${games}`);
    const div = DIVISIONS.find((d) => d.teams.includes(t.id))!;
    for (const mate of div.teams) {
      if (mate === t.id) continue;
      if ((m.get(mate) ?? 0) !== 2) errors.push(`${t.id} vs ${mate} is ${m.get(mate) ?? 0}`);
    }
    for (const [other, n] of m) {
      if (n > 2) errors.push(`${t.id} plays ${other} ${n} times`);
      if (n === 2 && !div.teams.includes(other)) errors.push(`${t.id} non-division double ${other}`);
    }
    if (seenWeek.get(t.id)!.size !== 17) errors.push(`${t.id} week count ${seenWeek.get(t.id)!.size}`);
  }
  return errors;
}

export function emptyStanding(id: string): Standing {
  return { id, w: 0, l: 0, t: 0, pf: 0, pa: 0 };
}

export function computeStandings(weeks: SchedWeek[]): Record<string, Standing> {
  const table: Record<string, Standing> = {};
  for (const t of TEAMS) table[t.id] = emptyStanding(t.id);
  for (const w of weeks) {
    for (const g of w.games) {
      if (!g.played || g.homeScore === undefined || g.awayScore === undefined) continue;
      const h = table[g.home];
      const a = table[g.away];
      h.pf += g.homeScore;
      h.pa += g.awayScore;
      a.pf += g.awayScore;
      a.pa += g.homeScore;
      if (g.homeScore > g.awayScore) {
        h.w++;
        a.l++;
      } else if (g.awayScore > g.homeScore) {
        a.w++;
        h.l++;
      } else {
        h.t++;
        a.t++;
      }
    }
  }
  return table;
}

function pct(s: Standing): number {
  const g = s.w + s.l + s.t;
  if (!g) return 0;
  return (s.w + s.t * 0.5) / g;
}

function h2h(weeks: SchedWeek[], a: string, b: string): number {
  let aw = 0;
  let bw = 0;
  for (const w of weeks) {
    for (const g of w.games) {
      if (!g.played || g.homeScore === undefined || g.awayScore === undefined) continue;
      const teams = [g.home, g.away];
      if (!teams.includes(a) || !teams.includes(b)) continue;
      if (g.homeScore === g.awayScore) continue;
      const winner = g.homeScore > g.awayScore ? g.home : g.away;
      if (winner === a) aw++;
      if (winner === b) bw++;
    }
  }
  return aw - bw;
}

export function compareTeams(weeks: SchedWeek[], a: Standing, b: Standing): number {
  if (pct(b) !== pct(a)) return pct(b) - pct(a);
  const hh = h2h(weeks, a.id, b.id);
  if (hh !== 0) return -hh;
  const diffA = a.pf - a.pa;
  const diffB = b.pf - b.pa;
  if (diffB !== diffA) return diffB - diffA;
  if (b.pf !== a.pf) return b.pf - a.pf;
  return a.id.localeCompare(b.id);
}

export function divisionWinners(weeks: SchedWeek[], table: Record<string, Standing>, conf: Conf): string[] {
  return DIVISIONS.filter((d) => d.conf === conf).map((d) => {
    const rows = d.teams.map((id) => table[id]).sort((a, b) => compareTeams(weeks, a, b));
    return rows[0].id;
  });
}

export function conferenceSeeds(weeks: SchedWeek[], table: Record<string, Standing>, conf: Conf): string[] {
  const winners = divisionWinners(weeks, table, conf).sort((a, b) => compareTeams(weeks, table[a], table[b]));
  const winnerSet = new Set(winners);
  const rest = TEAMS.filter((t) => t.conf === conf && !winnerSet.has(t.id))
    .map((t) => table[t.id])
    .sort((a, b) => compareTeams(weeks, a, b))
    .slice(0, 3)
    .map((s) => s.id);
  return [...winners, ...rest];
}

export function createBracket(weeks: SchedWeek[]): Bracket {
  const table = computeStandings(weeks);
  const seeds = {
    AFC: conferenceSeeds(weeks, table, 'AFC'),
    NFC: conferenceSeeds(weeks, table, 'NFC'),
  };
  const slots: BracketSlot[] = [];
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const s = seeds[conf];
    const pairs: [number, number][] = [
      [2, 7],
      [3, 6],
      [4, 5],
    ];
    pairs.forEach(([hi, lo], i) => {
      slots.push({
        id: `${conf}-WC${i + 1}`,
        round: 'wild',
        conf,
        home: s[hi - 1],
        away: s[lo - 1],
        seedHome: hi,
        seedAway: lo,
      });
    });
    slots.push({ id: `${conf}-D1`, round: 'div', conf });
    slots.push({ id: `${conf}-D2`, round: 'div', conf });
    slots.push({ id: `${conf}-C`, round: 'conf', conf });
  }
  slots.push({ id: 'CHAMP', round: 'champ', conf: 'NFL' });
  return { seeds, slots };
}

function seedNum(seeds: string[], id: string): number {
  return seeds.indexOf(id) + 1;
}

export function refreshBracket(bracket: Bracket): void {
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const seeds = bracket.seeds[conf];
    const wc = bracket.slots.filter((s) => s.round === 'wild' && s.conf === conf);
    const divs = bracket.slots.filter((s) => s.round === 'div' && s.conf === conf);
    if (wc.every((g) => g.winner) && divs.every((g) => !g.home)) {
      const winners = wc.map((g) => g.winner!) .sort((a, b) => seedNum(seeds, a) - seedNum(seeds, b));
      const low = winners[winners.length - 1];
      const other = winners.slice(0, 2).sort((a, b) => seedNum(seeds, a) - seedNum(seeds, b));
      divs[0].home = seeds[0];
      divs[0].away = low;
      divs[0].seedHome = 1;
      divs[0].seedAway = seedNum(seeds, low);
      divs[1].home = other[0];
      divs[1].away = other[1];
      divs[1].seedHome = seedNum(seeds, other[0]);
      divs[1].seedAway = seedNum(seeds, other[1]);
    }
    const confGame = bracket.slots.find((s) => s.round === 'conf' && s.conf === conf)!;
    if (divs.every((g) => g.winner) && !confGame.home) {
      const pair = divs.map((g) => g.winner!).sort((a, b) => seedNum(seeds, a) - seedNum(seeds, b));
      confGame.home = pair[0];
      confGame.away = pair[1];
      confGame.seedHome = seedNum(seeds, pair[0]);
      confGame.seedAway = seedNum(seeds, pair[1]);
    }
  }
  const champ = bracket.slots.find((s) => s.round === 'champ')!;
  const titles = bracket.slots.filter((s) => s.round === 'conf');
  if (titles.every((g) => g.winner) && !champ.home) {
    const afc = titles.find((g) => g.conf === 'AFC')!.winner!;
    const nfc = titles.find((g) => g.conf === 'NFC')!.winner!;
    champ.home = afc;
    champ.away = nfc;
  }
  if (champ.winner) {
    bracket.champion = champ.winner;
    bracket.runner = champ.winner === champ.home ? champ.away : champ.home;
  }
}

export function footballPoints(rng: () => number, lean: number): number {
  const tds = Math.max(0, Math.round(rng() * 2 + lean));
  const fg = rng() < 0.62 ? 1 : rng() < 0.35 ? 2 : 0;
  let s = tds * 7 + fg * 3;
  if (rng() < 0.16) s = Math.max(0, s - 1);
  if (rng() < 0.1) s += 3;
  return Math.max(0, Math.min(48, s));
}

export function simulateFinal(
  rng: () => number,
  homeOff: number,
  homeDef: number,
  awayOff: number,
  awayDef: number,
): [number, number] {
  const home = homeOff * 0.55 + homeDef * 0.45 + 3;
  const away = awayOff * 0.55 + awayDef * 0.45;
  const p = 1 / (1 + 10 ** ((away - home) / 30));
  let hs = footballPoints(rng, 1.1 + (home - away) / 40);
  let as = footballPoints(rng, 1.1 + (away - home) / 40);
  const homeWins = rng() < p;
  if (homeWins && hs <= as) hs = as + (rng() < 0.45 ? 3 : 7);
  if (!homeWins && as <= hs) as = hs + (rng() < 0.45 ? 3 : 7);
  if (Math.abs(home - away) < 5 && rng() < 0.08) {
    const tie = Math.max(hs, as);
    return [tie, tie];
  }
  return [hs, as];
}

export function recordOf(s: Standing): string {
  return s.t ? `${s.w}-${s.l}-${s.t}` : `${s.w}-${s.l}`;
}

export function findUserGame(weeks: SchedWeek[], week: number, team: string): SchedGame | null {
  const w = weeks.find((x) => x.week === week);
  if (!w || w.bye) return null;
  return w.games.find((g) => g.home === team || g.away === team) ?? null;
}

export function seedFor(rngSeed: number): () => number {
  return mulberry32(rngSeed || 1);
}

export function teamPower(id: string): { off: number; def: number } {
  const t = teamById(id);
  return { off: t.off, def: t.def };
}
