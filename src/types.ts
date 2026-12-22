export type Pos = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'DB' | 'K' | 'P';
export type Weather = 'clear' | 'night' | 'rain' | 'snow';
export type Era = 'retro' | 'modern';
export type ScorebugStyle = 'classic' | 'sunday' | 'primetime' | 'minimal';
export type Conf = 'AFC' | 'NFC';

export interface Team {
  id: string;
  city: string;
  name: string;
  abbr: string;
  conf: Conf;
  div: string;
  pri: string;
  sec: string;
  trim: string;
  off: number;
  def: number;
  helmet: number;
}

export interface Player {
  id: string;
  name: string;
  pos: Pos;
  num: number;
  age: number;
  ovr: number;
  pot: number;
  spd: number;
  acc: number;
  arm: number;
  hands: number;
  pow: number;
  cov: number;
  rush: number;
  blk: number;
  kick: number;
  xp: number;
  level: number;
  years: number;
  salary: number;
}

export interface Coach {
  id: string;
  name: string;
  role: 'HC' | 'OC' | 'DC';
  level: number;
  salary: number;
  trait: string;
}

export interface Settings {
  era: Era;
  crt: boolean;
  scorebug: ScorebugStyle;
  scorebugPos: 'top' | 'bottom';
  accentMode: 'team' | 'custom';
  accent: string;
  sfx: boolean;
  voice: boolean;
  playClock: 40 | 25;
}

export const DEFAULT_SETTINGS: Settings = {
  era: 'retro',
  crt: true,
  scorebug: 'classic',
  scorebugPos: 'top',
  accentMode: 'team',
  accent: '#e6b325',
  sfx: true,
  voice: false,
  playClock: 40,
};
