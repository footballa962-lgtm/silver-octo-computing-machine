export type PlayCategory = 'run' | 'short' | 'deep' | 'special';
export type PlayKind = 'run' | 'pass' | 'qb-run' | 'fg' | 'punt' | 'kneel' | 'spike';

export interface RoutePt {
  dx: number;
  dy: number;
}

export interface PlayRoute {
  slot: string;
  points: RoutePt[];
}

export interface PlayDef {
  id: string;
  name: string;
  category: PlayCategory;
  blurb: string;
  kind: PlayKind;
  primary: string;
  routes: PlayRoute[];
}

export const PLAYS: PlayDef[] = [
  {
    id: 'inside-zone',
    name: 'Inside Zone',
    category: 'run',
    blurb: 'Downhill between the tackles',
    kind: 'run',
    primary: 'RB',
    routes: [{ slot: 'RB', points: [{ dx: 3, dy: 0.4 }, { dx: 8, dy: 0.2 }, { dx: 16, dy: 0 }] }],
  },
  {
    id: 'off-tackle',
    name: 'Off Tackle',
    category: 'run',
    blurb: 'Bounce off the right edge',
    kind: 'run',
    primary: 'RB',
    routes: [{ slot: 'RB', points: [{ dx: 1.5, dy: 2.5 }, { dx: 5, dy: 5.5 }, { dx: 14, dy: 6 }] }],
  },
  {
    id: 'toss-sweep',
    name: 'Toss Sweep',
    category: 'run',
    blurb: 'Get wide to the left',
    kind: 'run',
    primary: 'RB',
    routes: [{ slot: 'RB', points: [{ dx: 0.5, dy: -3 }, { dx: 3, dy: -9 }, { dx: 10, dy: -14 }, { dx: 18, dy: -15 }] }],
  },
  {
    id: 'qb-draw',
    name: 'QB Draw',
    category: 'run',
    blurb: 'Hold, then take it yourself',
    kind: 'qb-run',
    primary: 'QB',
    routes: [{ slot: 'QB', points: [{ dx: 2, dy: 0 }, { dx: 8, dy: 1 }, { dx: 16, dy: 0 }] }],
  },
  {
    id: 'slant-flat',
    name: 'Slant Flat',
    category: 'short',
    blurb: 'Quick slant with a flat outlet',
    kind: 'pass',
    primary: 'WR1',
    routes: [
      { slot: 'WR1', points: [{ dx: 2, dy: 3 }, { dx: 7, dy: 8 }, { dx: 14, dy: 9 }] },
      { slot: 'SLOT', points: [{ dx: 1, dy: -2 }, { dx: 4, dy: -7 }, { dx: 9, dy: -9 }] },
      { slot: 'WR2', points: [{ dx: 8, dy: 0 }, { dx: 18, dy: 0.5 }] },
      { slot: 'TE', points: [{ dx: 5, dy: 1 }, { dx: 8, dy: 5 }] },
      { slot: 'RB', points: [{ dx: 1, dy: -2 }, { dx: 3, dy: -5 }] },
    ],
  },
  {
    id: 'curl-flat',
    name: 'Curl Flat',
    category: 'short',
    blurb: 'Comeback curls over a swing',
    kind: 'pass',
    primary: 'WR1',
    routes: [
      { slot: 'WR1', points: [{ dx: 9, dy: 0.4 }, { dx: 12, dy: 0.2 }, { dx: 9.5, dy: 0 }] },
      { slot: 'WR2', points: [{ dx: 7, dy: 0 }, { dx: 9, dy: 5 }] },
      { slot: 'SLOT', points: [{ dx: 5, dy: 0.3 }, { dx: 5.2, dy: -0.4 }] },
      { slot: 'RB', points: [{ dx: 0.4, dy: -4 }, { dx: 2, dy: -10 }, { dx: 5, dy: -12 }] },
      { slot: 'TE', points: [{ dx: 6, dy: -1 }, { dx: 7, dy: -1 }] },
    ],
  },
  {
    id: 'out-hitch',
    name: 'Out Hitch',
    category: 'short',
    blurb: 'Sideline out and a hitch',
    kind: 'pass',
    primary: 'WR2',
    routes: [
      { slot: 'WR1', points: [{ dx: 6, dy: -0.6 }, { dx: 5.4, dy: -0.8 }] },
      { slot: 'WR2', points: [{ dx: 8, dy: 0 }, { dx: 10, dy: 6 }] },
      { slot: 'SLOT', points: [{ dx: 3, dy: 2.4 }, { dx: 8, dy: 6 }] },
      { slot: 'TE', points: [{ dx: 6, dy: 0.5 }, { dx: 11, dy: 4 }] },
      { slot: 'RB', points: [{ dx: 2, dy: 3 }, { dx: 5, dy: 6 }] },
    ],
  },
  {
    id: 'rb-screen',
    name: 'RB Screen',
    category: 'short',
    blurb: 'Dump it wide behind the rush',
    kind: 'pass',
    primary: 'RB',
    routes: [
      { slot: 'RB', points: [{ dx: -0.4, dy: -2 }, { dx: 0.2, dy: -8 }, { dx: 4, dy: -13 }, { dx: 10, dy: -14 }] },
      { slot: 'WR1', points: [{ dx: 4, dy: 2 }, { dx: 8, dy: 3 }] },
      { slot: 'WR2', points: [{ dx: 5, dy: -1 }, { dx: 9, dy: -2 }] },
      { slot: 'SLOT', points: [{ dx: 2, dy: -3 }, { dx: 6, dy: -6 }] },
      { slot: 'TE', points: [{ dx: 3, dy: 2 }, { dx: 6, dy: 3 }] },
    ],
  },
  {
    id: 'four-verts',
    name: 'Four Verts',
    category: 'deep',
    blurb: 'Take the top off the coverage',
    kind: 'pass',
    primary: 'WR1',
    routes: [
      { slot: 'WR1', points: [{ dx: 12, dy: -0.4 }, { dx: 24, dy: -1 }, { dx: 36, dy: -1 }] },
      { slot: 'WR2', points: [{ dx: 12, dy: 0.4 }, { dx: 24, dy: 1 }, { dx: 36, dy: 1 }] },
      { slot: 'SLOT', points: [{ dx: 10, dy: 1.2 }, { dx: 22, dy: 2 }, { dx: 32, dy: 2 }] },
      { slot: 'TE', points: [{ dx: 9, dy: -1 }, { dx: 18, dy: -1.5 }, { dx: 28, dy: -1 }] },
      { slot: 'RB', points: [{ dx: 2, dy: -2 }, { dx: 4, dy: -4 }] },
    ],
  },
  {
    id: 'post-corner',
    name: 'Post Corner',
    category: 'deep',
    blurb: 'Post one side, corner the other',
    kind: 'pass',
    primary: 'WR1',
    routes: [
      { slot: 'WR1', points: [{ dx: 10, dy: 1 }, { dx: 16, dy: 8 }, { dx: 28, dy: 13 }] },
      { slot: 'WR2', points: [{ dx: 10, dy: -1 }, { dx: 16, dy: -8 }, { dx: 26, dy: -13 }] },
      { slot: 'SLOT', points: [{ dx: 6, dy: 3 }, { dx: 12, dy: 6 }] },
      { slot: 'TE', points: [{ dx: 8, dy: -2 }, { dx: 14, dy: -6 }, { dx: 22, dy: -8 }] },
      { slot: 'RB', points: [{ dx: 1, dy: 3 }, { dx: 4, dy: 7 }] },
    ],
  },
  {
    id: 'play-action',
    name: 'Play Action',
    category: 'deep',
    blurb: 'Fake the run, throw the post',
    kind: 'pass',
    primary: 'WR1',
    routes: [
      { slot: 'WR1', points: [{ dx: 12, dy: 2 }, { dx: 20, dy: 10 }, { dx: 34, dy: 12 }] },
      { slot: 'WR2', points: [{ dx: 14, dy: 0 }, { dx: 30, dy: 0.6 }] },
      { slot: 'SLOT', points: [{ dx: 8, dy: -2 }, { dx: 14, dy: -8 }, { dx: 22, dy: -12 }] },
      { slot: 'TE', points: [{ dx: 2, dy: 1 }, { dx: 8, dy: 2 }, { dx: 15, dy: 4 }] },
      { slot: 'RB', points: [{ dx: 0.2, dy: 0.2 }, { dx: 1, dy: -2 }, { dx: 4, dy: -8 }] },
    ],
  },
  {
    id: 'seam-corner',
    name: 'Seam Corner',
    category: 'deep',
    blurb: 'Tight end up the seam',
    kind: 'pass',
    primary: 'TE',
    routes: [
      { slot: 'TE', points: [{ dx: 8, dy: -0.4 }, { dx: 18, dy: -1 }, { dx: 30, dy: -0.6 }] },
      { slot: 'WR1', points: [{ dx: 9, dy: 1 }, { dx: 15, dy: 7 }, { dx: 24, dy: 12 }] },
      { slot: 'WR2', points: [{ dx: 9, dy: -1 }, { dx: 16, dy: -7 }, { dx: 26, dy: -9 }] },
      { slot: 'SLOT', points: [{ dx: 6, dy: 0.2 }, { dx: 6.4, dy: 0.6 }] },
      { slot: 'RB', points: [{ dx: 2, dy: -3 }, { dx: 5, dy: -5 }] },
    ],
  },
  { id: 'fg', name: 'Field Goal', category: 'special', blurb: 'Send the kicker out', kind: 'fg', primary: 'K', routes: [] },
  { id: 'punt', name: 'Punt', category: 'special', blurb: 'Flip the field', kind: 'punt', primary: 'P', routes: [] },
  { id: 'kneel', name: 'Victory Kneel', category: 'special', blurb: 'Kill the clock', kind: 'kneel', primary: 'QB', routes: [] },
  { id: 'spike', name: 'Spike', category: 'special', blurb: 'Stop the clock now', kind: 'spike', primary: 'QB', routes: [] },
];

export const PLAY_MAP: Record<string, PlayDef> = Object.fromEntries(PLAYS.map((p) => [p.id, p]));

export function playsIn(cat: PlayCategory): PlayDef[] {
  return PLAYS.filter((p) => p.category === cat);
}

export function routeSvg(play: PlayDef): string {
  const w = 120;
  const h = 78;
  const sx = (dx: number, dy: number, ox: number, oy: number) => {
    const x = ox + dy * 2.1;
    const y = oy - dx * 2.15;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const spots: Record<string, [number, number]> = {
    QB: [60, 62],
    RB: [52, 70],
    WR1: [18, 58],
    WR2: [102, 58],
    SLOT: [34, 58],
    TE: [78, 58],
    LT: [40, 52],
    LG: [50, 52],
    C: [60, 52],
    RG: [70, 52],
    RT: [80, 52],
  };
  const ol = ['LT', 'LG', 'C', 'RG', 'RT'].map((k) => {
    const [x, y] = spots[k];
    return `<rect x="${x - 3}" y="${y - 3}" width="6" height="6" fill="#d7c4a3"/>`;
  });
  const skill = ['QB', 'RB', 'WR1', 'WR2', 'SLOT', 'TE'].map((k) => {
    const [x, y] = spots[k];
    const col = k === 'QB' ? '#f2d48a' : '#f4efe2';
    return `<circle cx="${x}" cy="${y}" r="3.2" fill="${col}"/>`;
  });
  const lines = play.routes.map((r) => {
    const [ox, oy] = spots[r.slot] ?? [60, 60];
    let d = `M ${ox} ${oy}`;
    for (const p of r.points) d += ` L ${sx(p.dx, p.dy, ox, oy)}`;
    const col = r.slot === play.primary ? '#ffd15a' : '#9ad7ff';
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="3 2"/>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" class="play-art"><rect width="${w}" height="${h}" rx="4" fill="#14331c"/><path d="M0 50 H120" stroke="#efe6c988" stroke-width="1"/>${lines.join('')}${ol.join('')}${skill.join('')}</svg>`;
}
