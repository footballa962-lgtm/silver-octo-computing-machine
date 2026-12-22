import { DEFAULT_SETTINGS, type Settings } from './types';
import type { Career } from './sim/franchise';

const SETTINGS_KEY = 'ftt-settings-v1';
const careerKey = (mode: Career['mode']) => `ftt-career-${mode}-v1`;

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      playClock: parsed.playClock === 25 ? 25 : 40,
      era: parsed.era === 'modern' ? 'modern' : 'retro',
      scorebug:
        parsed.scorebug === 'sunday' || parsed.scorebug === 'primetime' || parsed.scorebug === 'minimal'
          ? parsed.scorebug
          : 'classic',
      scorebugPos: parsed.scorebugPos === 'bottom' ? 'bottom' : 'top',
      accentMode: parsed.accentMode === 'custom' ? 'custom' : 'team',
      accent: typeof parsed.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accent) ? parsed.accent : DEFAULT_SETTINGS.accent,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadCareer(mode: Career['mode']): Career | null {
  try {
    const raw = localStorage.getItem(careerKey(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Career;
    if (!parsed || parsed.mode !== mode || !parsed.userTeam || !parsed.rosters) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCareer(career: Career): void {
  try {
    localStorage.setItem(careerKey(career.mode), JSON.stringify(career));
  } catch {
    // Quota or private mode: the session still plays, it just will not persist.
  }
}

export function clearCareer(mode: Career['mode']): void {
  localStorage.removeItem(careerKey(mode));
}
