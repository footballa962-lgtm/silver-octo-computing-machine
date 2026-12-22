import { TEAMS, teamById } from '../data/teams';
import { COACH_FIRST, COACH_LAST, hashString, mulberry32, pickName } from '../data/names';
import type { Coach, Player, Pos } from '../types';
import { awardGameXp, best, buildLineup, capHit, freshFreeAgents, generateRoster, salaryFor, teamStrength } from './roster';
import {
  type Bracket,
  type SchedGame,
  type SchedWeek,
  buildSchedule,
  computeStandings,
  createBracket,
  findUserGame,
  recordOf,
  refreshBracket,
  simulateFinal,
} from './season';

export const CAP = 255;

export interface Prospect {
  id: string;
  name: string;
  pos: Pos;
  age: number;
  trueOvr: number;
  pot: number;
  scout: number;
  stars: number;
}

export interface DraftPick {
  round: number;
  overall: number;
  team: string;
}

export interface Career {
  mode: 'season' | 'franchise';
  year: number;
  userTeam: string;
  rngSeed: number;
  week: number;
  phase: 'regular' | 'playoffs' | 'offseason' | 'done';
  schedule: SchedWeek[];
  bracket: Bracket | null;
  rosters: Record<string, Player[]>;
  fa: Player[];
  coaches: { hc: Coach; oc: Coach; dc: Coach };
  market: Coach[];
  history: { year: number; team: string; record: string; result: string }[];
  prospects: Prospect[];
  draftOrder: string[];
  picks: DraftPick[];
  onClock: number;
  log: { week: number; opp: string; score: string; result: string }[];
  notes: string[];
}

const POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K', 'P'];

function rngOf(c: Career, salt: number): () => number {
  return mulberry32((c.rngSeed + salt * 997 + c.year * 13) >>> 0);
}

function makeCoach(role: Coach['role'], rng: () => number, level: number): Coach {
  const traits = {
    HC: 'Quicker huddles, more player XP',
    OC: 'Bigger passing windows and sharper routes',
    DC: 'A meaner simulated defense',
  };
  const base = role === 'HC' ? 3.2 : role === 'OC' ? 1.6 : 1.5;
  return {
    id: `coach-${role}-${Math.floor(rng() * 1e9)}`,
    name: `${COACH_FIRST[Math.floor(rng() * COACH_FIRST.length)]} ${COACH_LAST[Math.floor(rng() * COACH_LAST.length)]}`,
    role,
    level: Math.max(1, Math.min(5, level)),
    salary: Math.round((base + level * 0.85) * 10) / 10,
    trait: traits[role],
  };
}

export function coachSalary(c: Career): number {
  return c.coaches.hc.salary + c.coaches.oc.salary + c.coaches.dc.salary;
}

export function usedCap(c: Career): number {
  return capHit(c.rosters[c.userTeam] ?? [], c.mode === 'franchise' ? coachSalary(c) : 0);
}

export function capRoom(c: Career): number {
  return Math.round((CAP - usedCap(c)) * 10) / 10;
}

export function createCareer(mode: Career['mode'], userTeam: string, year = 2026): Career {
  const rng = mulberry32(hashString(`${userTeam}:${year}:${mode}`));
  const rosters: Record<string, Player[]> = {};
  for (const t of TEAMS) rosters[t.id] = generateRoster(t.id, year);
  const power = teamById(userTeam);
  const level = Math.max(2, Math.min(4, Math.round((power.off + power.def) / 48)));
  const career: Career = {
    mode,
    year,
    userTeam,
    rngSeed: hashString(`${userTeam}:${year}`),
    week: 1,
    phase: 'regular',
    schedule: buildSchedule(year),
    bracket: null,
    rosters,
    fa: mode === 'franchise' ? freshFreeAgents(year, 36) : [],
    coaches: {
      hc: makeCoach('HC', rng, level),
      oc: makeCoach('OC', rng, Math.max(1, level - 1)),
      dc: makeCoach('DC', rng, Math.max(1, level - 1)),
    },
    market: [],
    history: [],
    prospects: [],
    draftOrder: [],
    picks: [],
    onClock: 0,
    log: [],
    notes: [],
  };
  career.market = [makeCoach('HC', rng, 3), makeCoach('OC', rng, 2), makeCoach('DC', rng, 4), makeCoach('HC', rng, 1)];
  return career;
}

export function userGame(c: Career): SchedGame | null {
  if (c.phase !== 'regular') return null;
  return findUserGame(c.schedule, c.week, c.userTeam);
}

export function weekInfo(c: Career): SchedWeek | undefined {
  return c.schedule.find((w) => w.week === c.week);
}

function simGame(c: Career, g: SchedGame, salt: number): void {
  const rng = rngOf(c, salt + g.home.charCodeAt(0) * 17 + g.away.charCodeAt(0));
  const h = teamStrength(c.rosters[g.home]);
  const a = teamStrength(c.rosters[g.away]);
  let [hs, as] = simulateFinal(rng, h.off, h.def, a.off, a.def);
  if (c.phase === 'playoffs' && hs === as) hs += 3;
  g.homeScore = hs;
  g.awayScore = as;
  g.played = true;
}

export function simRestOfWeek(c: Career): void {
  const w = weekInfo(c);
  if (!w) return;
  w.games.forEach((g, i) => {
    if (g.played) return;
    if (g.home === c.userTeam || g.away === c.userTeam) return;
    simGame(c, g, c.week * 100 + i);
  });
}

export function recordUserGame(c: Career, homeScore: number, awayScore: number, xp: Record<string, number>): string[] {
  const g = userGame(c);
  if (!g) return [];
  g.homeScore = homeScore;
  g.awayScore = awayScore;
  g.played = true;
  const win = (g.home === c.userTeam && homeScore > awayScore) || (g.away === c.userTeam && awayScore > homeScore);
  const tie = homeScore === awayScore;
  const opp = g.home === c.userTeam ? g.away : g.home;
  c.log.push({
    week: c.week,
    opp,
    score: `${homeScore}-${awayScore}`,
    result: tie ? 'T' : win ? 'W' : 'L',
  });
  simRestOfWeek(c);
  const notes = c.mode === 'franchise' ? awardGameXp(c.rosters[c.userTeam], xp, c.coaches.hc.level) : [];
  c.notes.push(...notes);
  return notes;
}

export function forfeitUserGame(c: Career): void {
  const g = userGame(c);
  if (!g) return;
  const userHome = g.home === c.userTeam;
  recordUserGame(c, userHome ? 6 : 24, userHome ? 24 : 6, {});
}

export function advanceWeek(c: Career): void {
  if (c.phase !== 'regular') return;
  const w = weekInfo(c);
  if (w && !w.bye) {
    const g = userGame(c);
    if (g && !g.played) return;
    simRestOfWeek(c);
  }
  if (c.week >= 18) {
    c.phase = 'playoffs';
    c.bracket = createBracket(c.schedule);
    simCpuPlayoffGames(c);
    return;
  }
  c.week += 1;
  const next = weekInfo(c);
  if (next?.bye) {
    c.notes.push('League bye week. Every club rests, then the schedule picks back up.');
    c.week += 1;
  }
}

export function simCpuPlayoffGames(c: Career): void {
  if (!c.bracket) return;
  let guard = 0;
  while (guard++ < 24) {
    refreshBracket(c.bracket);
    const open = c.bracket.slots.filter((s) => s.home && s.away && !s.winner);
    const cpu = open.filter((s) => s.home !== c.userTeam && s.away !== c.userTeam);
    if (!cpu.length) break;
    cpu.forEach((g, i) => simPlayoffSlot(c, g, 800 + guard * 10 + i));
    refreshBracket(c.bracket);
  }
  if (c.bracket.champion) finishCompetition(c);
}

function simPlayoffSlot(c: Career, g: Bracket['slots'][number], salt: number): void {
  if (!g.home || !g.away || !c.bracket) return;
  const rng = rngOf(c, salt);
  const h = teamStrength(c.rosters[g.home]);
  const a = teamStrength(c.rosters[g.away]);
  let [hs, as] = simulateFinal(rng, h.off, h.def, a.off, a.def);
  if (hs === as) hs += 3;
  g.homeScore = hs;
  g.awayScore = as;
  g.winner = hs > as ? g.home : g.away;
}

export function userPlayoffGame(c: Career): Bracket['slots'][number] | null {
  if (!c.bracket || c.phase !== 'playoffs') return null;
  refreshBracket(c.bracket);
  return (
    c.bracket.slots.find((s) => s.home && s.away && !s.winner && (s.home === c.userTeam || s.away === c.userTeam)) ??
    null
  );
}

export function recordPlayoffGame(c: Career, homeScore: number, awayScore: number, xp: Record<string, number>): void {
  const g = userPlayoffGame(c);
  if (!g || !c.bracket) return;
  let hs = homeScore;
  let as = awayScore;
  if (hs === as) hs += 3;
  g.homeScore = hs;
  g.awayScore = as;
  g.winner = hs > as ? g.home : g.away;
  if (c.mode === 'franchise') awardGameXp(c.rosters[c.userTeam], xp, c.coaches.hc.level);
  const win = g.winner === c.userTeam;
  c.log.push({
    week: 19,
    opp: g.home === c.userTeam ? g.away! : g.home!,
    score: `${hs}-${as}`,
    result: win ? 'W' : 'L',
  });
  refreshBracket(c.bracket);
  simCpuPlayoffGames(c);
}

function finishCompetition(c: Career): void {
  if (!c.bracket?.champion) return;
  const table = computeStandings(c.schedule);
  const row = table[c.userTeam];
  const champ = c.bracket.champion === c.userTeam;
  const runner = c.bracket.runner === c.userTeam;
  const made = c.bracket.seeds.AFC.includes(c.userTeam) || c.bracket.seeds.NFC.includes(c.userTeam);
  let result = 'Missed playoffs';
  if (champ) result = 'Champions';
  else if (runner) result = 'Runner-up';
  else if (made) result = 'Playoff exit';
  c.history.push({ year: c.year, team: c.userTeam, record: recordOf(row), result });
  if (c.mode === 'season') {
    c.phase = 'done';
    return;
  }
  beginOffseason(c);
}

export function missedPlayoffs(c: Career): boolean {
  if (!c.bracket) return false;
  return !c.bracket.seeds.AFC.includes(c.userTeam) && !c.bracket.seeds.NFC.includes(c.userTeam);
}

function ensureDepth(id: string, roster: Player[], year: number): Player[] {
  const mins: [Pos, number][] = [
    ['QB', 1], ['RB', 1], ['WR', 3], ['TE', 1], ['OL', 5], ['DL', 4], ['LB', 2], ['DB', 4], ['K', 1], ['P', 1],
  ];
  const template = generateRoster(id, year + 11);
  for (const [pos, n] of mins) {
    let guard = 0;
    while (roster.filter((p) => p.pos === pos).length < n && guard++ < 6) {
      const donor = template.find((p) => p.pos === pos && !roster.some((r) => r.id === p.id));
      if (!donor) break;
      donor.years = 1;
      donor.ovr = Math.min(donor.ovr, 73);
      donor.salary = salaryFor(pos, donor.ovr);
      roster.push(donor);
    }
  }
  return roster;
}

function beginOffseason(c: Career): void {
  c.phase = 'offseason';
  const rng = rngOf(c, 42);
  for (const id of Object.keys(c.rosters)) {
    c.rosters[id] = c.rosters[id].filter((p) => {
      p.age += 1;
      p.years -= 1;
      if (p.age >= 36 || (p.age >= 32 && rng() < 0.45) || (p.age >= 30 && p.ovr < 74 && rng() < 0.3)) return false;
      if (p.age <= 26 && p.ovr < p.pot && rng() < 0.6) p.ovr += 1;
      if (p.age >= 30 && rng() < 0.35) p.ovr = Math.max(66, p.ovr - 1);
      p.salary = salaryFor(p.pos, p.ovr);
      if (p.years <= 0) {
        if (id === c.userTeam) {
          c.fa.push({ ...p, years: 0 });
          return false;
        }
        p.years = 1;
      }
      return true;
    });
    c.rosters[id] = ensureDepth(id, c.rosters[id], c.year + 1);
  }
  c.fa.push(...freshFreeAgents(c.year + 1, 24));
  c.fa.sort((a, b) => b.ovr - a.ovr);
  c.prospects = makeProspects(c);
  c.draftOrder = orderDraft(c);
  c.picks = [];
  for (let round = 1; round <= 7; round++) {
    c.draftOrder.forEach((team, i) => {
      c.picks.push({ round, overall: (round - 1) * 32 + i + 1, team });
    });
  }
  c.onClock = 0;
  simDraftToUser(c);
}

function orderDraft(c: Career): string[] {
  const table = computeStandings(c.schedule);
  const playoff = new Set([...(c.bracket?.seeds.AFC ?? []), ...(c.bracket?.seeds.NFC ?? [])]);
  const champ = c.bracket?.champion;
  const runner = c.bracket?.runner;
  const rank = (a: string, b: string) => {
    const pa = table[a];
    const pb = table[b];
    const ap = (pa.w + pa.t * 0.5) / Math.max(1, pa.w + pa.l + pa.t);
    const bp = (pb.w + pb.t * 0.5) / Math.max(1, pb.w + pb.l + pb.t);
    return ap - bp || pb.pa - pb.pf - (pa.pa - pa.pf) || a.localeCompare(b);
  };
  const non = TEAMS.map((t) => t.id)
    .filter((id) => !playoff.has(id))
    .sort(rank);
  const rest = TEAMS.map((t) => t.id)
    .filter((id) => playoff.has(id) && id !== champ && id !== runner)
    .sort(rank);
  return [...non, ...rest, ...(runner ? [runner] : []), ...(champ ? [champ] : [])].filter(
    (id, i, arr) => arr.indexOf(id) === i,
  );
}

function makeProspects(c: Career): Prospect[] {
  const rng = rngOf(c, 77);
  const used = new Set<string>();
  const list: Prospect[] = [];
  for (let i = 0; i < 240; i++) {
    const pos = POS[Math.floor(rng() * POS.length)];
    const trueOvr = Math.round(64 + rng() * 28);
    const pot = Math.min(99, trueOvr + Math.round(rng() * 12));
    const scout = Math.max(60, Math.min(99, trueOvr + Math.round((rng() - 0.5) * (10 - c.coaches.hc.level))));
    const stars = scout >= 90 ? 5 : scout >= 84 ? 4 : scout >= 78 ? 3 : scout >= 72 ? 2 : 1;
    list.push({
      id: `P-${c.year}-${i}`,
      name: pickName(rng, used),
      pos,
      age: 21 + Math.floor(rng() * 3),
      trueOvr,
      pot,
      scout,
      stars,
    });
  }
  return list.sort((a, b) => b.scout - a.scout);
}

function prospectToPlayer(p: Prospect, team: string, slot: number): Player {
  return {
    id: `${team}-RK-${p.id}`,
    name: p.name,
    pos: p.pos,
    num: 10 + (slot % 80),
    age: p.age,
    ovr: p.trueOvr,
    pot: p.pot,
    spd: Math.min(99, p.trueOvr + (p.pos === 'WR' || p.pos === 'RB' ? 2 : -2)),
    acc: p.pos === 'QB' ? p.trueOvr : 70,
    arm: p.pos === 'QB' ? p.trueOvr : 60,
    hands: p.pos === 'WR' || p.pos === 'TE' ? p.trueOvr : 68,
    pow: p.pos === 'RB' ? p.trueOvr : 70,
    cov: p.pos === 'DB' ? p.trueOvr : 64,
    rush: p.pos === 'DL' || p.pos === 'LB' ? p.trueOvr : 64,
    blk: p.pos === 'OL' ? p.trueOvr : 66,
    kick: p.pos === 'K' || p.pos === 'P' ? p.trueOvr : 40,
    xp: 0,
    level: 1,
    years: 4,
    salary: Math.round((0.8 + (33 - Math.min(32, slot)) * 0.12) * 10) / 10,
  };
}

function cpuPick(c: Career, team: string): Prospect | null {
  const rng = rngOf(c, 90 + c.onClock);
  const roster = c.rosters[team] ?? [];
  const need = POS.find((pos) => best(roster, pos, 1).length === 0) ?? POS[Math.floor(rng() * POS.length)];
  const pool = c.prospects.filter((p) => p.pos === need).slice(0, 8);
  const board = (pool.length ? pool : c.prospects.slice(0, 12));
  if (!board.length) return null;
  return board[Math.floor(rng() * Math.min(3, board.length))];
}

export function simRestOfDraft(c: Career): void {
  let guard = 0;
  while (c.onClock < c.picks.length && guard++ < 300) {
    const pick = c.picks[c.onClock];
    if (!pick) break;
    if (pick.team === c.userTeam) {
      const prospect = c.prospects[0];
      if (!prospect || c.rosters[c.userTeam].length >= 32) {
        c.onClock += 1;
        continue;
      }
      draftProspect(c, prospect.id);
    } else simDraftToUser(c);
  }
}

export function simDraftToUser(c: Career): void {
  if (c.phase !== 'offseason') return;
  let guard = 0;
  while (guard++ < 240 && c.onClock < c.picks.length && c.picks[c.onClock].team !== c.userTeam) {
    const pick = c.picks[c.onClock];
    const choice = cpuPick(c, pick.team);
    if (choice) {
      c.prospects = c.prospects.filter((p) => p.id !== choice.id);
      c.rosters[pick.team].push(prospectToPlayer(choice, pick.team, pick.overall));
    }
    c.onClock += 1;
  }
}

export function draftProspect(c: Career, id: string): string {
  const pick = c.picks[c.onClock];
  if (!pick || pick.team !== c.userTeam) return 'Not your pick.';
  const prospect = c.prospects.find((p) => p.id === id);
  if (!prospect) return 'Prospect is gone.';
  if (c.rosters[c.userTeam].length >= 32) return 'Roster is full. Cut someone first.';
  c.prospects = c.prospects.filter((p) => p.id !== id);
  const player = prospectToPlayer(prospect, c.userTeam, pick.overall);
  c.rosters[c.userTeam].push(player);
  c.onClock += 1;
  const note = `Round ${pick.round}: ${player.name}, ${player.pos}, OVR ${player.ovr}`;
  c.notes.push(note);
  if (c.onClock >= c.picks.length) finishDraft(c);
  else simDraftToUser(c);
  if (c.onClock >= c.picks.length) finishDraft(c);
  return note;
}

function finishDraft(c: Career): void {
  if (c.phase !== 'offseason') return;
  c.fa.push(
    ...c.prospects.slice(0, 40).map((p, i) => prospectToPlayer(p, 'FA', 200 + i)),
  );
  c.prospects = [];
}

export function signFreeAgent(c: Career, id: string): string {
  const p = c.fa.find((x) => x.id === id);
  if (!p) return 'That player is gone.';
  if (c.rosters[c.userTeam].length >= 32) return 'Roster is full.';
  if (p.salary > capRoom(c) + 0.05) return 'Not enough cap space.';
  p.years = 2;
  c.rosters[c.userTeam].push(p);
  c.fa = c.fa.filter((x) => x.id !== id);
  return `Signed ${p.name}.`;
}

export function cutPlayer(c: Career, id: string): string {
  const roster = c.rosters[c.userTeam];
  const p = roster.find((x) => x.id === id);
  if (!p) return 'Player not found.';
  const left = roster.filter((x) => x.id !== id && x.pos === p.pos).length;
  const min: Partial<Record<Pos, number>> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 3, LB: 2, DB: 4, K: 1, P: 1 };
  if (left < (min[p.pos] ?? 0)) return `You need at least ${min[p.pos]} ${p.pos}.`;
  c.rosters[c.userTeam] = roster.filter((x) => x.id !== id);
  p.years = 0;
  c.fa.push(p);
  c.fa.sort((a, b) => b.ovr - a.ovr);
  return `Released ${p.name}.`;
}

export function tradeValue(p: Player): number {
  const age = p.age < 27 ? 5 : p.age > 31 ? -7 : 0;
  return p.ovr * 1.5 + (p.pot - p.ovr) * 0.45 + p.years * 1.5 + age - p.salary * 0.35;
}

export function proposeTrade(c: Career, offerId: string, teamId: string, targetId: string): string {
  if (teamId === c.userTeam) return 'Pick another club.';
  const offer = c.rosters[c.userTeam].find((p) => p.id === offerId);
  const target = c.rosters[teamId]?.find((p) => p.id === targetId);
  if (!offer || !target) return 'Trade pieces are missing.';
  const min: Partial<Record<Pos, number>> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 3, LB: 2, DB: 4, K: 1, P: 1 };
  const left = c.rosters[c.userTeam].filter((p) => p.id !== offer.id && p.pos === offer.pos).length;
  if (left < (min[offer.pos] ?? 0)) return `That would leave you short at ${offer.pos}.`;
  if (tradeValue(offer) + 1.5 < tradeValue(target) * 0.92) return `${teamById(teamId).name} decline. The value is short.`;
  c.rosters[c.userTeam] = c.rosters[c.userTeam].filter((p) => p.id !== offerId);
  c.rosters[teamId] = c.rosters[teamId].filter((p) => p.id !== targetId);
  c.rosters[c.userTeam].push(target);
  c.rosters[teamId].push(offer);
  return `Trade complete: ${offer.name} for ${target.name}.`;
}

export function hireCoach(c: Career, id: string): string {
  const coach = c.market.find((x) => x.id === id);
  if (!coach) return 'Coach is off the market.';
  const current = c.coaches[coach.role === 'HC' ? 'hc' : coach.role === 'OC' ? 'oc' : 'dc'];
  const next = usedCap(c) - current.salary + coach.salary;
  if (next > CAP) return 'That contract blows the cap.';
  c.market = c.market.filter((x) => x.id !== id);
  c.market.push(current);
  if (coach.role === 'HC') c.coaches.hc = coach;
  if (coach.role === 'OC') c.coaches.oc = coach;
  if (coach.role === 'DC') c.coaches.dc = coach;
  return `Hired ${coach.name} as ${coach.role}.`;
}

export function upgradeCoach(c: Career, role: Coach['role']): string {
  const key = role === 'HC' ? 'hc' : role === 'OC' ? 'oc' : 'dc';
  const coach = c.coaches[key];
  if (coach.level >= 5) return 'Already maxed.';
  const bump = 1.2;
  if (capRoom(c) < bump) return 'Need cap room to extend the staff.';
  coach.level += 1;
  coach.salary = Math.round((coach.salary + bump) * 10) / 10;
  return `${coach.name} is now level ${coach.level}.`;
}

export function openNextSeason(c: Career): void {
  if (c.phase !== 'offseason' && c.phase !== 'done') return;
  const nextYear = c.year + 1;
  c.year = nextYear;
  c.week = 1;
  c.phase = 'regular';
  c.schedule = buildSchedule(nextYear);
  c.bracket = null;
  c.log = [];
  c.notes = [];
  c.prospects = [];
  c.picks = [];
  c.onClock = 0;
  if (c.mode === 'season') {
    c.rosters = {};
    for (const t of TEAMS) c.rosters[t.id] = generateRoster(t.id, nextYear);
  }
}

export function userRecord(c: Career): string {
  const table = computeStandings(c.schedule);
  return recordOf(table[c.userTeam]);
}

export function lineupFor(c: Career, team: string) {
  return buildLineup(c.rosters[team]);
}
