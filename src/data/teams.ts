import type { Conf, Team } from '../types';

export const TEAMS: Team[] = [
  { id: 'BUF', city: 'Buffalo', name: 'Bills', abbr: 'BUF', conf: 'AFC', div: 'East', pri: '#00338D', sec: '#C60C30', trim: '#FFFFFF', off: 90, def: 88, helmet: 0 },
  { id: 'MIA', city: 'Miami', name: 'Dolphins', abbr: 'MIA', conf: 'AFC', div: 'East', pri: '#008E97', sec: '#FC4C02', trim: '#FFFFFF', off: 84, def: 80, helmet: 1 },
  { id: 'NE', city: 'New England', name: 'Patriots', abbr: 'NE', conf: 'AFC', div: 'East', pri: '#002244', sec: '#C60C30', trim: '#B0B7BC', off: 78, def: 84, helmet: 2 },
  { id: 'NYJ', city: 'New York', name: 'Jets', abbr: 'NYJ', conf: 'AFC', div: 'East', pri: '#125740', sec: '#FFFFFF', trim: '#000000', off: 80, def: 82, helmet: 3 },
  { id: 'BAL', city: 'Baltimore', name: 'Ravens', abbr: 'BAL', conf: 'AFC', div: 'North', pri: '#241773', sec: '#9A7611', trim: '#000000', off: 82, def: 91, helmet: 0 },
  { id: 'CIN', city: 'Cincinnati', name: 'Bengals', abbr: 'CIN', conf: 'AFC', div: 'North', pri: '#FB4F14', sec: '#000000', trim: '#FFFFFF', off: 86, def: 79, helmet: 1 },
  { id: 'CLE', city: 'Cleveland', name: 'Browns', abbr: 'CLE', conf: 'AFC', div: 'North', pri: '#311D00', sec: '#FF3C00', trim: '#FFFFFF', off: 79, def: 83, helmet: 2 },
  { id: 'PIT', city: 'Pittsburgh', name: 'Steelers', abbr: 'PIT', conf: 'AFC', div: 'North', pri: '#FFB612', sec: '#101820', trim: '#FFFFFF', off: 80, def: 86, helmet: 3 },
  { id: 'HOU', city: 'Houston', name: 'Texans', abbr: 'HOU', conf: 'AFC', div: 'South', pri: '#03202F', sec: '#A71930', trim: '#FFFFFF', off: 85, def: 83, helmet: 1 },
  { id: 'IND', city: 'Indianapolis', name: 'Colts', abbr: 'IND', conf: 'AFC', div: 'South', pri: '#002C5F', sec: '#A2AAAD', trim: '#FFFFFF', off: 82, def: 81, helmet: 0 },
  { id: 'JAX', city: 'Jacksonville', name: 'Jaguars', abbr: 'JAX', conf: 'AFC', div: 'South', pri: '#006778', sec: '#D7A22A', trim: '#101820', off: 79, def: 78, helmet: 2 },
  { id: 'TEN', city: 'Tennessee', name: 'Titans', abbr: 'TEN', conf: 'AFC', div: 'South', pri: '#0C2340', sec: '#4B92DB', trim: '#C8102E', off: 77, def: 80, helmet: 3 },
  { id: 'DEN', city: 'Denver', name: 'Broncos', abbr: 'DEN', conf: 'AFC', div: 'West', pri: '#FB4F14', sec: '#002244', trim: '#FFFFFF', off: 80, def: 82, helmet: 0 },
  { id: 'KC', city: 'Kansas City', name: 'Chiefs', abbr: 'KC', conf: 'AFC', div: 'West', pri: '#E31837', sec: '#FFB81C', trim: '#FFFFFF', off: 93, def: 80, helmet: 1 },
  { id: 'LV', city: 'Las Vegas', name: 'Raiders', abbr: 'LV', conf: 'AFC', div: 'West', pri: '#000000', sec: '#A5ACAF', trim: '#FFFFFF', off: 78, def: 79, helmet: 2 },
  { id: 'LAC', city: 'Los Angeles', name: 'Chargers', abbr: 'LAC', conf: 'AFC', div: 'West', pri: '#0080C6', sec: '#FFC20E', trim: '#FFFFFF', off: 84, def: 78, helmet: 3 },
  { id: 'DAL', city: 'Dallas', name: 'Cowboys', abbr: 'DAL', conf: 'NFC', div: 'East', pri: '#003594', sec: '#869397', trim: '#FFFFFF', off: 84, def: 82, helmet: 0 },
  { id: 'NYG', city: 'New York', name: 'Giants', abbr: 'NYG', conf: 'NFC', div: 'East', pri: '#0B2265', sec: '#A71930', trim: '#FFFFFF', off: 77, def: 80, helmet: 1 },
  { id: 'PHI', city: 'Philadelphia', name: 'Eagles', abbr: 'PHI', conf: 'NFC', div: 'East', pri: '#004C54', sec: '#A5ACAF', trim: '#ACC0C6', off: 88, def: 86, helmet: 2 },
  { id: 'WAS', city: 'Washington', name: 'Commanders', abbr: 'WAS', conf: 'NFC', div: 'East', pri: '#5A1414', sec: '#FFB612', trim: '#FFFFFF', off: 81, def: 79, helmet: 3 },
  { id: 'CHI', city: 'Chicago', name: 'Bears', abbr: 'CHI', conf: 'NFC', div: 'North', pri: '#0B162A', sec: '#C83803', trim: '#FFFFFF', off: 76, def: 84, helmet: 0 },
  { id: 'DET', city: 'Detroit', name: 'Lions', abbr: 'DET', conf: 'NFC', div: 'North', pri: '#0076B6', sec: '#B0B7BC', trim: '#000000', off: 89, def: 80, helmet: 1 },
  { id: 'GB', city: 'Green Bay', name: 'Packers', abbr: 'GB', conf: 'NFC', div: 'North', pri: '#203731', sec: '#FFB612', trim: '#FFFFFF', off: 85, def: 81, helmet: 2 },
  { id: 'MIN', city: 'Minnesota', name: 'Vikings', abbr: 'MIN', conf: 'NFC', div: 'North', pri: '#4F2683', sec: '#FFC62F', trim: '#FFFFFF', off: 83, def: 82, helmet: 3 },
  { id: 'ATL', city: 'Atlanta', name: 'Falcons', abbr: 'ATL', conf: 'NFC', div: 'South', pri: '#A71930', sec: '#000000', trim: '#A5ACAF', off: 80, def: 77, helmet: 0 },
  { id: 'CAR', city: 'Carolina', name: 'Panthers', abbr: 'CAR', conf: 'NFC', div: 'South', pri: '#0085CA', sec: '#101820', trim: '#BFC0BF', off: 75, def: 78, helmet: 1 },
  { id: 'NO', city: 'New Orleans', name: 'Saints', abbr: 'NO', conf: 'NFC', div: 'South', pri: '#D3BC8D', sec: '#101820', trim: '#FFFFFF', off: 82, def: 80, helmet: 2 },
  { id: 'TB', city: 'Tampa Bay', name: 'Buccaneers', abbr: 'TB', conf: 'NFC', div: 'South', pri: '#D50A0A', sec: '#34302B', trim: '#FF7900', off: 81, def: 79, helmet: 3 },
  { id: 'ARI', city: 'Arizona', name: 'Cardinals', abbr: 'ARI', conf: 'NFC', div: 'West', pri: '#97233F', sec: '#000000', trim: '#FFB612', off: 83, def: 81, helmet: 0 },
  { id: 'LAR', city: 'Los Angeles', name: 'Rams', abbr: 'LAR', conf: 'NFC', div: 'West', pri: '#003594', sec: '#FFA300', trim: '#FFD100', off: 84, def: 83, helmet: 1 },
  { id: 'SF', city: 'San Francisco', name: '49ers', abbr: 'SF', conf: 'NFC', div: 'West', pri: '#AA0000', sec: '#B3995D', trim: '#FFFFFF', off: 86, def: 90, helmet: 2 },
  { id: 'SEA', city: 'Seattle', name: 'Seahawks', abbr: 'SEA', conf: 'NFC', div: 'West', pri: '#002244', sec: '#69BE28', trim: '#A5ACAF', off: 81, def: 84, helmet: 3 },
];

export const TEAM_MAP: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.id, t]));

export function teamById(id: string): Team {
  const t = TEAM_MAP[id];
  if (!t) throw new Error(`Unknown team ${id}`);
  return t;
}

export interface Division {
  conf: Conf;
  name: string;
  teams: string[];
}

export const DIVISIONS: Division[] = [
  { conf: 'AFC', name: 'East', teams: ['BUF', 'MIA', 'NE', 'NYJ'] },
  { conf: 'AFC', name: 'North', teams: ['BAL', 'CIN', 'CLE', 'PIT'] },
  { conf: 'AFC', name: 'South', teams: ['HOU', 'IND', 'JAX', 'TEN'] },
  { conf: 'AFC', name: 'West', teams: ['DEN', 'KC', 'LV', 'LAC'] },
  { conf: 'NFC', name: 'East', teams: ['DAL', 'NYG', 'PHI', 'WAS'] },
  { conf: 'NFC', name: 'North', teams: ['CHI', 'DET', 'GB', 'MIN'] },
  { conf: 'NFC', name: 'South', teams: ['ATL', 'CAR', 'NO', 'TB'] },
  { conf: 'NFC', name: 'West', teams: ['ARI', 'LAR', 'SF', 'SEA'] },
];

export function divisionOf(id: string): Division {
  const d = DIVISIONS.find((x) => x.teams.includes(id));
  if (!d) throw new Error(`No division for ${id}`);
  return d;
}

export function fullName(id: string): string {
  const t = teamById(id);
  return `${t.city} ${t.name}`;
}

export function hexLuma(hex: string): number {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function helmetSvg(team: Team): string {
  const dark = hexLuma(team.pri) > 0.62 ? '#101820' : '#f4efe2';
  const stripe = team.helmet;
  const band =
    stripe === 0
      ? `<rect x="28" y="8" width="8" height="28" fill="${team.sec}"/>`
      : stripe === 1
        ? `<path d="M10 24h44" stroke="${team.sec}" stroke-width="5"/>`
        : stripe === 2
          ? `<path d="M16 14h32M16 34h32" stroke="${team.sec}" stroke-width="3"/>`
          : `<path d="M8 18c16 8 32 8 48 0" stroke="${team.sec}" stroke-width="4" fill="none"/>`;
  return `<svg viewBox="0 0 64 48" aria-hidden="true">
    <ellipse cx="32" cy="40" rx="16" ry="3" fill="#000" opacity="0.25"/>
    <ellipse cx="32" cy="24" rx="22" ry="16" fill="${team.pri}" stroke="${dark}" stroke-width="1.5"/>
    ${band}
    <path d="M18 26h28M20 30h24M22 34h20" stroke="${dark}" stroke-width="1.3" fill="none"/>
    <ellipse cx="32" cy="18" rx="8" ry="5" fill="${team.trim}" opacity="0.9"/>
  </svg>`;
}
