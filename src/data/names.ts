export const FIRST = [
  'Cole', 'Marcus', 'Devin', 'Jalen', 'Andre', 'Malik', 'Nate', 'Owen', 'Blake', 'Darius',
  'Micah', 'Calvin', 'Derek', 'Shane', 'Cameron', 'Elliot', 'Wesley', 'Grant', 'Porter', 'Nolan',
  'Felix', 'Harvey', 'Miles', 'Jonah', 'Silas', 'Roman', 'Dean', 'Troy', 'Cliff', 'Wade',
  'Lorenzo', 'Marquise', 'Darnell', 'Kendrick', 'Braylon', 'Hakeem', 'Dante', 'Rashad', 'Terrell', 'Quincy',
  'Avery', 'Brooks', 'Cullen', 'Drew', 'Emmett', 'Finn', 'Gavin', 'Hank', 'Ivan', 'Jules',
];

export const LAST = [
  'Maddox', 'Harlow', 'Ellison', 'Crowe', 'Vega', 'Booker', 'Lang', 'Pryor', 'Hale', 'Mercer',
  'Dowd', 'Kane', 'Holt', 'Bishop', 'Carver', 'Dunlap', 'Frye', 'Hobbs', 'Keene', 'Lowry',
  'Nash', 'Ogden', 'Paxton', 'Quill', 'Sutter', 'Tatum', 'Vaughn', 'Whitaker', 'York', 'Zimmer',
  'Aldridge', 'Briggs', 'Colton', 'Decker', 'Esposito', 'Farrow', 'Gaines', 'Hollister', 'Ingram', 'Jarvis',
  'Kessler', 'Lawton', 'Merritt', 'Newell', 'Osborne', 'Pender', 'Reddick', 'Stanton', 'Truitt', 'Wynn',
];

export const COACH_FIRST = ['Bill', 'Mike', 'Dan', 'Sean', 'Kyle', 'Vic', 'Matt', 'Doug', 'Jim', 'Ron', 'Todd', 'Brian'];
export const COACH_LAST = ['Hollis', 'Voss', 'Kendall', 'Drummond', 'Keating', 'Albright', 'Sloane', 'Dalton', 'Fitch', 'Rowe', 'Beckett', 'Calder'];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickName(rng: () => number, used: Set<string>): string {
  for (let i = 0; i < 12; i++) {
    const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]} ${Math.floor(rng() * 90 + 10)}`;
  used.add(name);
  return name;
}

export function lastName(full: string): string {
  const p = full.trim().split(' ');
  return p[p.length - 1] || full;
}
