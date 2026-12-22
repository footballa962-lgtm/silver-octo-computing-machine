import { TEAMS, teamById } from '../data/teams';
import { FIRST, LAST, hashString, mulberry32, pickName } from '../data/names';
import type { Player, Pos } from '../types';

const GROUPS: { pos: Pos; n: number }[] = [
  { pos: 'QB', n: 2 },
  { pos: 'RB', n: 2 },
  { pos: 'WR', n: 4 },
  { pos: 'TE', n: 1 },
  { pos: 'OL', n: 5 },
  { pos: 'DL', n: 4 },
  { pos: 'LB', n: 3 },
  { pos: 'DB', n: 5 },
  { pos: 'K', n: 1 },
  { pos: 'P', n: 1 },
];

const POS_BASE: Record<Pos, number> = {
  QB: 4.2, RB: 1.6, WR: 1.7, TE: 1.3, OL: 1.35, DL: 1.45, LB: 1.3, DB: 1.4, K: 1.05, P: 0.85,
};

const NUMS: Record<Pos, number[]> = {
  QB: [7, 9, 10, 12, 15, 16, 17],
  RB: [22, 26, 28, 30, 33, 34],
  WR: [11, 13, 14, 18, 19, 80, 81, 84, 88],
  TE: [84, 85, 87, 88],
  OL: [55, 62, 63, 65, 70, 71, 73, 75, 77],
  DL: [90, 91, 92, 93, 95, 97, 98, 99],
  LB: [44, 45, 47, 52, 54, 56, 58],
  DB: [21, 23, 24, 25, 27, 29, 31, 32],
  K: [3, 4, 5],
  P: [2, 6, 8],
};

function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, Math.round(n)));
}

export function salaryFor(pos: Pos, ovr: number): number {
  return Math.round((POS_BASE[pos] + Math.max(0, ovr - 79) * 0.38) * 10) / 10;
}

export function generateRoster(teamId: string, year = 2026): Player[] {
  const team = teamById(teamId);
  const rng = mulberry32(hashString(`${teamId}:${year}:roster`));
  const used = new Set<string>();
  const numbers = new Set<number>();
  const players: Player[] = [];
  for (const group of GROUPS) {
    for (let i = 0; i < group.n; i++) {
      const offense = ['QB', 'RB', 'WR', 'TE', 'OL', 'K', 'P'].includes(group.pos);
      const base = offense ? team.off : team.def;
      const starterDrop = i === 0 ? 4 : i === 1 ? -2 : -8 - i;
      const ovr = clamp(base + starterDrop + (rng() - 0.5) * 6, 64, 97);
      const age = clamp((i === 0 ? 25 : 24) + rng() * 7, 22, 34);
      const pot = clamp(ovr + (age < 26 ? 3 + rng() * 8 : rng() * 3), ovr, 99);
      const spread = () => clamp(ovr + (rng() - 0.5) * 10, 60, 99);
      let num = 0;
      const pool = NUMS[group.pos];
      for (let k = 0; k < 12 && !num; k++) {
        const cand = pool[Math.floor(rng() * pool.length)] + (k > 6 ? i : 0);
        if (!numbers.has(cand)) num = cand;
      }
      if (!num) num = 1 + players.length;
      numbers.add(num);
      const pos = group.pos;
      const player: Player = {
        id: `${teamId}-${pos}-${i}-${year}`,
        name: pickName(rng, used),
        pos,
        num,
        age,
        ovr,
        pot,
        spd: pos === 'OL' || pos === 'DL' ? spread() - 8 : spread(),
        acc: pos === 'QB' ? spread() : clamp(ovr - 10, 60, 90),
        arm: pos === 'QB' ? spread() : 60,
        hands: pos === 'WR' || pos === 'TE' || pos === 'RB' ? spread() : clamp(ovr - 8, 55, 90),
        pow: pos === 'RB' || pos === 'TE' ? spread() : spread() - 4,
        cov: pos === 'DB' || pos === 'LB' ? spread() : 60,
        rush: pos === 'DL' || pos === 'LB' ? spread() : 60,
        blk: pos === 'OL' || pos === 'TE' ? spread() : clamp(60 + rng() * 10, 55, 80),
        kick: pos === 'K' || pos === 'P' ? clamp(ovr + 2, 68, 99) : 40,
        xp: 0,
        level: 1,
        years: i === 0 ? 3 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 3),
        salary: 0,
      };
      player.salary = salaryFor(pos, player.ovr);
      players.push(player);
    }
  }
  return players;
}

export function capHit(players: Player[], coachesSalary = 0): number {
  return Math.round((players.reduce((s, p) => s + p.salary, 0) + coachesSalary) * 10) / 10;
}

export function best(players: Player[], pos: Pos, n: number): Player[] {
  return players
    .filter((p) => p.pos === pos)
    .sort((a, b) => b.ovr - a.ovr || b.spd - a.spd)
    .slice(0, n);
}

export interface Lineup {
  qb: Player;
  rb: Player;
  wr: [Player, Player, Player];
  te: Player;
  ol: Player[];
  dl: Player[];
  lb: Player[];
  db: Player[];
  k: Player;
  p: Player;
  olRating: number;
  dlRating: number;
  lbRating: number;
  dbRating: number;
}

export function buildLineup(players: Player[]): Lineup {
  const qb = best(players, 'QB', 1)[0];
  const rb = best(players, 'RB', 1)[0];
  const wr = best(players, 'WR', 3);
  const te = best(players, 'TE', 1)[0];
  const ol = best(players, 'OL', 5);
  const dl = best(players, 'DL', 4);
  const lb = best(players, 'LB', 3);
  const db = best(players, 'DB', 5);
  const k = best(players, 'K', 1)[0];
  const p = best(players, 'P', 1)[0];
  const avg = (list: Player[], key: keyof Player) =>
    list.reduce((s, p) => s + Number(p[key]), 0) / Math.max(1, list.length);
  return {
    qb, rb, wr: [wr[0], wr[1], wr[2]], te, ol, dl, lb, db, k, p,
    olRating: avg(ol, 'blk'),
    dlRating: avg(dl, 'rush'),
    lbRating: avg(lb, 'spd'),
    dbRating: avg(db, 'cov'),
  };
}

export function teamStrength(players: Player[]): { off: number; def: number } {
  const L = buildLineup(players);
  const off = L.qb.ovr * 0.34 + L.wr[0].ovr * 0.16 + L.rb.ovr * 0.14 + L.te.ovr * 0.08 + L.olRating * 0.28;
  const def = L.dlRating * 0.34 + L.lbRating * 0.22 + L.dbRating * 0.44;
  return { off, def };
}

export function freshFreeAgents(year: number, count = 48): Player[] {
  const rng = mulberry32(hashString(`fa:${year}`));
  const used = new Set<string>();
  const poss: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K', 'P'];
  const list: Player[] = [];
  for (let i = 0; i < count; i++) {
    const pos = poss[Math.floor(rng() * poss.length)];
    const ovr = clamp(68 + rng() * 18, 66, 90);
    const age = clamp(24 + rng() * 10, 23, 35);
    const p = generateRoster('BUF', year + i + 3)[0];
    p.id = `FA-${year}-${i}`;
    p.name = pickName(rng, used);
    p.pos = pos;
    p.ovr = ovr;
    p.pot = clamp(ovr + (age < 27 ? rng() * 8 : 0), ovr, 99);
    p.age = age;
    p.years = 0;
    p.salary = salaryFor(pos, ovr);
    p.spd = clamp(ovr + (rng() - 0.5) * 8, 60, 99);
    p.num = 10 + (i % 80);
    list.push(p);
  }
  return list.sort((a, b) => b.ovr - a.ovr);
}

export function awardGameXp(players: Player[], gains: Record<string, number>, hcLevel: number): string[] {
  const notes: string[] = [];
  const boost = 1 + hcLevel * 0.08;
  for (const p of players) {
    const gain = (gains[p.id] ?? 0) * boost;
    if (gain <= 0) continue;
    p.xp += gain;
    const need = 70 + p.level * 36;
    if (p.xp >= need && p.ovr < p.pot) {
      p.xp -= need;
      p.level += 1;
      p.ovr = Math.min(p.pot, p.ovr + 1);
      if (p.pos === 'QB') p.acc = Math.min(99, p.acc + 1);
      if (p.pos === 'WR' || p.pos === 'TE') p.hands = Math.min(99, p.hands + 1);
      if (p.pos === 'RB') p.pow = Math.min(99, p.pow + 1);
      if (p.pos === 'DB') p.cov = Math.min(99, p.cov + 1);
      if (p.pos === 'DL' || p.pos === 'LB') p.rush = Math.min(99, p.rush + 1);
      if (p.pos === 'OL') p.blk = Math.min(99, p.blk + 1);
      p.salary = salaryFor(p.pos, p.ovr);
      notes.push(`${p.name} reached OVR ${p.ovr}`);
    }
  }
  return notes;
}

export function allTeamRosters(year: number): Record<string, Player[]> {
  const out: Record<string, Player[]> = {};
  for (const t of TEAMS) out[t.id] = generateRoster(t.id, year);
  return out;
}

export function namePoolCheck(): number {
  return FIRST.length * LAST.length;
}
