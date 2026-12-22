import './styles.css';
import { Sfx, Voice } from './audio';
import { teamById } from './data/teams';
import { mulberry32 } from './data/names';
import { generateRoster, teamStrength } from './sim/roster';
import {
  advanceWeek,
  createCareer,
  cutPlayer,
  draftProspect,
  hireCoach,
  proposeTrade,
  recordPlayoffGame,
  recordUserGame,
  signFreeAgent,
  simCpuPlayoffGames,
  simRestOfDraft,
  upgradeCoach,
  userGame,
  userPlayoffGame,
  openNextSeason,
  type Career,
} from './sim/franchise';
import { emptyInput, Match, type FrameInput, type Snapshot } from './sim/match';
import { simulateFinal } from './sim/season';
import { drawFrame, fitCamera, unproject, type Camera } from './render';
import { loadCareer, loadSettings, saveCareer, saveSettings, clearCareer } from './save';
import {
  bugMarkup,
  dockMarkup,
  dockSignature,
  nextBug,
  pauseMarkup,
  toolsMarkup,
} from './hud';
import {
  howScreen,
  hubScreen,
  opponentScreen,
  pickScreen,
  settingsScreen,
  titleScreen,
  type ScreenState,
} from './screens';
import type { PlayCategory } from './data/plays';
import type { Settings, Weather } from './types';

type Screen = 'title' | 'settings' | 'how' | 'pick' | 'opponent' | 'hub' | 'game';

const canvas = document.querySelector<HTMLCanvasElement>('#field')!;
const hud = document.querySelector<HTMLElement>('#hud')!;
const screens = document.querySelector<HTMLElement>('#screens')!;
const ctx = canvas.getContext('2d')!;

const sfx = new Sfx();
const voice = new Voice();

const app = {
  screen: 'title' as Screen,
  settings: loadSettings(),
  season: loadCareer('season'),
  franchise: loadCareer('franchise'),
  career: null as Career | null,
  match: null as Match | null,
  snap: null as Snapshot | null,
  playoff: false,
  pickFor: 'quick' as ScreenState['pickFor'],
  quickTeam: 'BUF',
  opponent: 'MIA',
  userHome: true,
  weather: 'clear' as Weather,
  tab: 'week',
  playTab: 'run' as PlayCategory,
  flash: '',
  offerId: '',
  tradeTeam: 'KC',
  targetId: '',
  confirmAbandon: false,
  paused: false,
  showBox: false,
  finished: false,
  from: 'title' as Screen,
};

const keys = { up: false, down: false, left: false, right: false, sprint: false };
const edge = { juke: false, dive: false, stiff: false, scramble: false, release: false, action: false };
const stick = { x: 0, y: 0, on: false };
let holdSprint = false;
let drag = false;
let moved = false;
let origin = { x: 0, y: 0 };
let pointer = { x: 0, y: 0 };
let cam: Camera = fitCamera(800, 600, 50, 1);
let aim = { x: 40, y: 26.65 };
let dockSig = '';
let toolsSig = '';
let viewW = 0;
let viewH = 0;

function state(): ScreenState {
  return {
    settings: app.settings,
    season: app.season,
    franchise: app.franchise,
    flash: app.flash,
    tab: app.tab,
    offerId: app.offerId,
    tradeTeam: app.tradeTeam,
    targetId: app.targetId,
    opponent: app.opponent,
    userHome: app.userHome,
    weather: app.weather,
    pickFor: app.pickFor,
    quickTeam: app.quickTeam,
    confirmAbandon: app.confirmAbandon,
  };
}

function note(text: string): void {
  app.flash = text;
}

function persistCareer(): void {
  if (!app.career) return;
  saveCareer(app.career);
  if (app.career.mode === 'season') app.season = app.career;
  else app.franchise = app.career;
}

function applyTheme(): void {
  document.body.classList.toggle('era-retro', app.settings.era === 'retro');
  document.body.classList.toggle('era-modern', app.settings.era === 'modern');
  document.body.classList.toggle('crt', app.settings.era === 'retro' && app.settings.crt);
  document.documentElement.style.setProperty('--accent', '#e6b325');
  sfx.setMuted(!app.settings.sfx);
  voice.enabled = app.settings.voice;
  if (!app.settings.voice) voice.stop();
}

function renderScreen(): void {
  applyTheme();
  hud.hidden = app.screen === 'game' ? false : true;
  screens.hidden = app.screen === 'game';
  if (app.screen === 'game') {
    screens.innerHTML = '';
    dockSig = '';
    return;
  }
  const s = state();
  if (app.screen === 'title') screens.innerHTML = titleScreen(s);
  else if (app.screen === 'settings') screens.innerHTML = settingsScreen(s);
  else if (app.screen === 'how') screens.innerHTML = howScreen();
  else if (app.screen === 'pick') screens.innerHTML = pickScreen(s);
  else if (app.screen === 'opponent') screens.innerHTML = opponentScreen(s);
  else if (app.screen === 'hub' && app.career) screens.innerHTML = hubScreen(s, app.career);
  else screens.innerHTML = titleScreen(s);
}

function weatherFor(week: number, home: string): Weather {
  const north = ['BUF', 'GB', 'CHI', 'MIN', 'NE', 'NYG', 'NYJ', 'DET', 'CLE', 'PIT', 'DEN', 'KC'].includes(home);
  if (week >= 15 && north && week % 2 === 0) return 'snow';
  if (week % 6 === 0) return 'rain';
  if (week % 4 === 0) return 'night';
  return 'clear';
}

function startMatch(homeId: string, awayId: string, userTeam: string, playoff: boolean, weather: Weather, seed: number): void {
  const career = app.career;
  const homeRoster = career ? career.rosters[homeId] : generateRoster(homeId, 2026);
  const awayRoster = career ? career.rosters[awayId] : generateRoster(awayId, 2026);
  const franchise = career?.mode === 'franchise';
  app.match = new Match({
    homeId,
    awayId,
    userTeam,
    playoff,
    weather,
    playClockMax: app.settings.playClock,
    seed,
    homeRoster,
    awayRoster,
    oc: franchise && career ? career.coaches.oc.level : 2,
    dc: franchise && career ? career.coaches.dc.level : 2,
    hc: franchise && career ? career.coaches.hc.level : 2,
  });
  app.playoff = playoff;
  app.paused = false;
  app.showBox = false;
  app.finished = false;
  app.screen = 'game';
  app.playTab = 'run';
  toolsSig = '';
  hud.innerHTML = `<div id="tools"></div><div id="bug" data-testid="scorebug"></div><div id="ticker"></div><div id="banner"></div><div id="toast"></div><div id="dock"></div><div id="pause-slot"></div>`;
  renderScreen();
  sfx.unlock();
}

function finishGame(forfeit: boolean): void {
  const match = app.match;
  if (!match) {
    app.screen = app.career ? 'hub' : 'title';
    renderScreen();
    return;
  }
  const snap = match.view();
  if (app.career) {
    const homeScore = snap.score[snap.homeId] ?? 0;
    const awayScore = snap.score[snap.awayId] ?? 0;
    if (forfeit && snap.phase !== 'gameover') {
      const userHome = snap.homeId === app.career.userTeam;
      const hs = userHome ? 3 : 24;
      const as = userHome ? 24 : 3;
      if (app.playoff) recordPlayoffGame(app.career, hs, as, {});
      else {
        recordUserGame(app.career, hs, as, {});
        advanceWeek(app.career);
      }
    } else if (app.playoff) {
      recordPlayoffGame(app.career, homeScore, awayScore, snap.box.xp);
    } else {
      recordUserGame(app.career, homeScore, awayScore, snap.box.xp);
      advanceWeek(app.career);
    }
    persistCareer();
  }
  app.match = null;
  app.snap = null;
  app.paused = false;
  voice.stop();
  app.screen = app.career ? 'hub' : 'title';
  app.tab = 'week';
  renderScreen();
}

function playCareerGame(): void {
  const c = app.career;
  if (!c) return;
  if (c.phase === 'playoffs') {
    const g = userPlayoffGame(c);
    if (!g?.home || !g.away) {
      note('That playoff game is not ready yet.');
      renderScreen();
      return;
    }
    startMatch(g.home, g.away, c.userTeam, true, weatherFor(19, g.home), c.rngSeed + c.year * 17);
    return;
  }
  const g = userGame(c);
  if (!g || g.played) {
    note('No game left this week.');
    renderScreen();
    return;
  }
  startMatch(g.home, g.away, c.userTeam, false, weatherFor(c.week, g.home), c.rngSeed + c.week * 31 + c.year);
}

function simCareerGame(): void {
  const c = app.career;
  if (!c || c.phase !== 'regular') return;
  const g = userGame(c);
  if (!g || g.played) return;
  const rng = mulberry32((c.rngSeed + c.week * 99 + c.year) >>> 0);
  const h = teamStrength(c.rosters[g.home]);
  const a = teamStrength(c.rosters[g.away]);
  const [hs, as] = simulateFinal(rng, h.off, h.def, a.off, a.def);
  recordUserGame(c, hs, as, {});
  advanceWeek(c);
  persistCareer();
  note(`Final ${teamById(g.away).abbr} ${as}, ${teamById(g.home).abbr} ${hs}.`);
  renderScreen();
}

function saveSettingsNow(): void {
  saveSettings(app.settings);
  applyTheme();
}

function onScreenAction(act: string, el: HTMLElement): void {
  sfx.unlock();
  if (app.settings.sfx) sfx.play('click');
  const id = el.dataset.id ?? '';
  if (act === 'quick') {
    app.pickFor = 'quick';
    app.screen = 'pick';
    app.flash = '';
  } else if (act === 'season' || act === 'franchise') {
    app.pickFor = act;
    app.screen = 'pick';
    app.flash = '';
  } else if (act === 'continue-season' && app.season) {
    app.career = app.season;
    app.tab = 'week';
    app.screen = 'hub';
    app.flash = '';
  } else if (act === 'continue-franchise' && app.franchise) {
    app.career = app.franchise;
    app.tab = 'week';
    app.screen = 'hub';
    app.flash = '';
  } else if (act === 'settings') {
    app.from = app.screen === 'settings' ? app.from : app.screen;
    app.screen = 'settings';
  } else if (act === 'how') {
    app.from = 'title';
    app.screen = 'how';
  } else if (act === 'back') {
    app.screen = app.screen === 'opponent' ? 'pick' : app.career && app.screen === 'hub' ? 'title' : app.from === 'hub' ? 'hub' : 'title';
    if (app.screen === 'title') app.career = app.screen === 'title' && app.from === 'hub' ? app.career : app.career;
    app.flash = '';
    app.confirmAbandon = false;
  } else if (act === 'team') {
    if (app.pickFor === 'quick') {
      if (app.screen === 'opponent') {
        if (id !== app.quickTeam) app.opponent = id;
      } else {
        app.quickTeam = id;
        if (app.opponent === id) app.opponent = id === 'MIA' ? 'BUF' : 'MIA';
        app.screen = 'opponent';
      }
    } else {
      const mode = app.pickFor;
      app.career = createCareer(mode, id, 2026);
      persistCareer();
      app.tab = 'week';
      app.screen = 'hub';
      note(`${teamById(id).city} ${mode === 'franchise' ? 'franchise' : 'season'} is open.`);
    }
  } else if (act === 'home') app.userHome = id === '1';
  else if (act === 'weather') app.weather = id as Weather;
  else if (act === 'start-quick') {
    app.career = null;
    const home = app.userHome ? app.quickTeam : app.opponent;
    const away = app.userHome ? app.opponent : app.quickTeam;
    startMatch(home, away, app.quickTeam, false, app.weather, Date.now() % 100000);
    return;
  } else if (act === 'era') app.settings.era = id === 'modern' ? 'modern' : 'retro';
  else if (act === 'scorebug') app.settings.scorebug = id as Settings['scorebug'];
  else if (act === 'bugpos') app.settings.scorebugPos = id === 'bottom' ? 'bottom' : 'top';
  else if (act === 'accentmode') app.settings.accentMode = id === 'custom' ? 'custom' : 'team';
  else if (act === 'clock') app.settings.playClock = id === '25' ? 25 : 40;
  else if (act === 'hubtab') app.tab = id;
  else if (act === 'play-game') {
    playCareerGame();
    return;
  } else if (act === 'sim-game') simCareerGame();
  else if (act === 'advance' && app.career) {
    advanceWeek(app.career);
    persistCareer();
  } else if (act === 'sim-playoffs' && app.career) {
    simCpuPlayoffGames(app.career);
    persistCareer();
  } else if (act === 'next-season' && app.career) {
    if (app.career.mode === 'franchise' && app.career.phase === 'offseason' && app.career.prospects.length && app.career.onClock < app.career.picks.length) {
      note('Finish the draft, or sim the rest of it, before the new season.');
    } else {
      openNextSeason(app.career);
      persistCareer();
      app.tab = 'week';
      note(`${app.career.year} is underway.`);
    }
  } else if (act === 'cut' && app.career) note(cutPlayer(app.career, id));
  else if (act === 'sign' && app.career) note(signFreeAgent(app.career, id));
  else if (act === 'offer') app.offerId = id;
  else if (act === 'trade-team') {
    app.tradeTeam = id;
    app.targetId = '';
  } else if (act === 'target') app.targetId = id;
  else if (act === 'trade' && app.career) {
    note(proposeTrade(app.career, app.offerId, app.tradeTeam, app.targetId));
    persistCareer();
  } else if (act === 'hire' && app.career) note(hireCoach(app.career, id));
  else if (act === 'upgrade' && app.career) note(upgradeCoach(app.career, id as 'HC' | 'OC' | 'DC'));
  else if (act === 'draft' && app.career) {
    note(draftProspect(app.career, id));
    persistCareer();
  } else if (act === 'sim-draft' && app.career) {
    simRestOfDraft(app.career);
    persistCareer();
    note('The draft board is closed.');
  } else if (act === 'abandon' && app.career) {
    if (!app.confirmAbandon) app.confirmAbandon = true;
    else {
      clearCareer(app.career.mode);
      if (app.career.mode === 'season') app.season = null;
      else app.franchise = null;
      app.career = null;
      app.confirmAbandon = false;
      app.screen = 'title';
      note('Save cleared.');
    }
  }
  if (act === 'cut' || act === 'sign' || act === 'hire' || act === 'upgrade' || act === 'draft') persistCareer();
  if (['era', 'scorebug', 'bugpos', 'accentmode', 'clock'].includes(act)) saveSettingsNow();
  if (app.screen !== 'game') renderScreen();
}

function onHudAction(act: string): void {
  const match = app.match;
  if (!match) return;
  sfx.unlock();
  if (act === 'era') {
    app.settings.era = app.settings.era === 'retro' ? 'modern' : 'retro';
    saveSettingsNow();
    dockSig = '';
  } else if (act === 'bug') {
    app.settings.scorebug = nextBug(app.settings.scorebug);
    saveSettingsNow();
    dockSig = '';
  } else if (act === 'pos') {
    app.settings.scorebugPos = app.settings.scorebugPos === 'top' ? 'bottom' : 'top';
    saveSettingsNow();
  } else if (act === 'mute') {
    app.settings.sfx = !app.settings.sfx;
    saveSettingsNow();
    dockSig = '';
  } else if (act === 'voice') {
    app.settings.voice = !app.settings.voice;
    saveSettingsNow();
    dockSig = '';
  } else if (act === 'pause') {
    app.paused = true;
    match.paused = true;
  } else if (act === 'resume') {
    app.paused = false;
    match.paused = false;
  } else if (act === 'box') app.showBox = !app.showBox;
  else if (act === 'simrest') {
    app.paused = false;
    match.paused = false;
    match.simRest();
  } else if (act === 'quit') finishGame(true);
  else if (act === 'finish') finishGame(false);
  else if (act === 'tab') {
    const id = (document.activeElement as HTMLElement | null)?.dataset?.id;
    void id;
  } else if (act === 'snap') match.snap();
  else if (act === 'audible') match.audible();
  else if (act === 'nohuddle') match.noHuddle();
  else if (act === 'timeout') match.timeout();
  else if (act === 'juke') edge.juke = true;
  else if (act === 'dive') edge.dive = true;
  else if (act === 'stiff') edge.stiff = true;
  else if (act === 'scramble') edge.scramble = true;
  else if (act === 'armkick') match.armKick();
  else if (act === 'kick') match.kickTap();
  else if (act === 'onside') match.onside();
  else if (act === 'fair') match.fairCatch();
  else if (act === 'skipsim') match.skipSim();
  else if (act === 'continue') match.continueBreak();
  else if (act === 'pat') match.chooseTry('pat');
  else if (act === 'two') match.chooseTry('two');
  else if (act === 'accept') match.acceptFlag(true);
  else if (act === 'decline') match.acceptFlag(false);
}

function syncHud(): void {
  const snap = app.snap;
  if (!snap || app.screen !== 'game') return;
  const accent = app.settings.accentMode === 'custom' ? app.settings.accent : teamById(snap.userTeam).pri;
  hud.dataset.pos = app.settings.scorebugPos;
  const bug = hud.querySelector('#bug');
  const ticker = hud.querySelector('#ticker');
  const banner = hud.querySelector('#banner');
  const toast = hud.querySelector('#toast');
  const dock = hud.querySelector('#dock');
  const tools = hud.querySelector('#tools');
  const pause = hud.querySelector('#pause-slot');
  if (bug) bug.innerHTML = bugMarkup(snap, app.settings, accent);
  const line = snap.feed[0];
  if (ticker) ticker.innerHTML = line ? `<span class="pbp">${line.pbp}</span><span class="color">${line.color}</span>` : `<span class="pbp">First &amp; Ten</span><span class="color">The booth is ready.</span>`;
  if (banner) banner.innerHTML = snap.banner ? `<b>${snap.banner.big}</b><span>${snap.banner.sub ?? ''}</span>` : '';
  if (toast) toast.textContent = snap.toast ?? '';
  if (toast) (toast as HTMLElement).style.display = snap.toast ? 'block' : 'none';
  const sig = dockSignature(snap, app.playTab, app.paused, app.showBox);
  if (sig !== dockSig) {
    dockSig = sig;
    if (dock) dock.innerHTML = dockMarkup(snap, app.playTab, app.finished);
    if (pause) pause.innerHTML = app.paused && snap.phase !== 'gameover' ? pauseMarkup(snap, app.showBox) : '';
  }
  const nextTools = `${app.settings.era}|${app.settings.scorebug}|${app.settings.scorebugPos}|${app.settings.sfx}|${app.settings.voice}`;
  if (tools && nextTools !== toolsSig) {
    toolsSig = nextTools;
    tools.innerHTML = toolsMarkup(app.settings);
  }
  const fill = hud.querySelector<HTMLElement>('.meter-fill');
  if (fill && snap.meter != null) fill.style.width = `${Math.round(snap.meter * 100)}%`;
  if (snap.phase === 'sim' && dock && sig === dockSig) {
    const lines = dock.querySelector('.sim-lines');
    if (lines) lines.innerHTML = snap.simLines.map((l) => `<div>${l}</div>`).join('');
  }
}

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  if (w === viewW && h === viewH && canvas.width === Math.floor(w * dpr)) return;
  viewW = w;
  viewH = h;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function screenStick(): { x: number; y: number } {
  let x = 0;
  let y = 0;
  if (keys.left) x -= 1;
  if (keys.right) x += 1;
  if (keys.up) y -= 1;
  if (keys.down) y += 1;
  if (stick.on) {
    x += stick.x;
    y += stick.y;
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

function buildInput(dt: number, snap: Snapshot): FrameInput {
  const input = emptyInput();
  const dir = screenStick();
  const portrait = cam.portrait;
  const forward = portrait ? -dir.y : dir.x;
  const lateral = portrait ? dir.x : dir.y;
  const passing = snap.phase === 'live' && snap.liveMode === 'pass';
  if (passing) {
    if (dir.x || dir.y) {
      aim.x += (portrait ? dir.x : dir.x) * 0;
      const step = 22 * dt;
      if (portrait) {
        aim.y += dir.x * step;
        aim.x += -dir.y * step * snap.direction;
      } else {
        aim.x += dir.x * step * snap.direction;
        aim.y += dir.y * step;
      }
    }
    if (drag) {
      const world = unproject(cam, pointer.x, pointer.y);
      aim.x = world.x;
      aim.y = world.y;
    }
    input.aimX = aim.x;
    input.aimY = aim.y;
    input.release = edge.release;
    input.scramble = edge.scramble;
  } else {
    input.moveY = forward;
    input.moveX = lateral;
    input.sprint = keys.sprint || holdSprint || Math.hypot(dir.x, dir.y) > 0.92;
    input.juke = edge.juke;
    input.dive = edge.dive;
    input.stiff = edge.stiff;
  }
  edge.juke = false;
  edge.dive = false;
  edge.stiff = false;
  edge.scramble = false;
  edge.release = false;
  return input;
}

function localPoint(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

canvas.addEventListener('pointerdown', (e) => {
  if (app.screen !== 'game' || app.paused) return;
  sfx.unlock();
  drag = true;
  moved = false;
  origin = localPoint(e);
  pointer = origin;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  pointer = localPoint(e);
  const dx = pointer.x - origin.x;
  const dy = pointer.y - origin.y;
  if (Math.hypot(dx, dy) > 8) moved = true;
  const snap = app.snap;
  if (snap && (snap.liveMode === 'carry' || snap.phase === 'return' || snap.liveMode === 'run')) {
    const len = Math.hypot(dx, dy) || 1;
    const mag = Math.min(1, len / 64);
    stick.on = true;
    stick.x = (dx / len) * mag;
    stick.y = (dy / len) * mag;
  }
});
function endPointer(): void {
  if (!drag) return;
  const snap = app.snap;
  drag = false;
  stick.on = false;
  stick.x = 0;
  stick.y = 0;
  if (!snap || app.paused || !app.match) return;
  if (snap.phase === 'live' && snap.liveMode === 'pass' && moved) edge.release = true;
  else if (snap.phase === 'meter') app.match.kickTap();
  else if (snap.phase === 'celebrate' && !moved) app.match.skipCelebrate();
  else if ((snap.phase === 'halftime' || snap.phase === 'quarter' || snap.phase === 'ot') && !moved) app.match.continueBreak();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
  if (code === 'KeyW' || code === 'ArrowUp') keys.up = true;
  if (code === 'KeyS' || code === 'ArrowDown') keys.down = true;
  if (code === 'KeyA' || code === 'ArrowLeft') keys.left = true;
  if (code === 'KeyD' || code === 'ArrowRight') keys.right = true;
  if (code === 'ShiftLeft' || code === 'ShiftRight') keys.sprint = true;
  if (e.repeat) return;
  if (app.screen !== 'game' || !app.match) return;
  if (code === 'Escape') {
    app.paused = !app.paused;
    app.match.paused = app.paused;
    return;
  }
  if (app.paused) return;
  if (code === 'KeyJ') edge.juke = true;
  if (code === 'KeyK') edge.stiff = true;
  if (code === 'KeyQ') edge.scramble = true;
  if (code === 'Space' || code === 'Enter') {
    const phase = app.match.phase;
    if (phase === 'presnap') app.match.snap();
    else if (phase === 'meter') app.match.kickTap();
    else if (phase === 'celebrate') app.match.skipCelebrate();
    else if (phase === 'halftime' || phase === 'quarter' || phase === 'ot') app.match.continueBreak();
    else if (phase === 'kickoff' && app.snap?.userKicks) app.match.armKick();
    else if (phase === 'live' || phase === 'return') edge.dive = true;
  }
  if (code === 'KeyM') {
    app.settings.sfx = !app.settings.sfx;
    saveSettingsNow();
    dockSig = '';
  }
});
window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') keys.up = false;
  if (code === 'KeyS' || code === 'ArrowDown') keys.down = false;
  if (code === 'KeyA' || code === 'ArrowLeft') keys.left = false;
  if (code === 'KeyD' || code === 'ArrowRight') keys.right = false;
  if (code === 'ShiftLeft' || code === 'ShiftRight') keys.sprint = false;
});
window.addEventListener('pointerup', () => {
  holdSprint = false;
});

screens.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el instanceof HTMLInputElement) return;
  onScreenAction(el.dataset.act ?? '', el);
});
screens.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  const act = el.dataset.act;
  if (act === 'crt') app.settings.crt = el.checked;
  else if (act === 'sfx') app.settings.sfx = el.checked;
  else if (act === 'voice') app.settings.voice = el.checked;
  else if (act === 'accent') app.settings.accent = el.value;
  else return;
  saveSettingsNow();
  if (act !== 'accent') renderScreen();
});

hud.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || !app.match) return;
  const act = el.dataset.act ?? '';
  if (act === 'tab') {
    app.playTab = (el.dataset.id as PlayCategory) || 'run';
    dockSig = '';
    return;
  }
  if (act === 'play') {
    const id = el.dataset.id ?? '';
    if (app.snap?.phase === 'presnap' && app.snap.selected === id) app.match.snap();
    else app.match.choosePlay(id);
    return;
  }
  onHudAction(act);
});
hud.addEventListener('pointerdown', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-hold]');
  if (el?.dataset.hold === 'sprint') holdSprint = true;
});

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  resize();
  applyTheme();
  if (app.screen === 'game' && app.match) {
    const preview = app.match.view();
    cam = fitCamera(viewW, viewH, preview.focusX, preview.direction || 1);
    if (!app.paused) {
      const input = buildInput(dt, preview);
      app.match.update(dt, input);
      const ev = app.match.consume();
      if (app.settings.sfx) ev.sounds.forEach((id) => sfx.play(id));
      ev.lines.forEach((line) => voice.say(line));
    }
    app.snap = app.match.view();
    cam = drawFrame(ctx, viewW, viewH, app.snap, app.settings.era, now / 1000);
    syncHud();
  } else {
    drawFrame(ctx, viewW, viewH, null, app.settings.era, now / 1000);
  }
  requestAnimationFrame(frame);
}

applyTheme();
renderScreen();
requestAnimationFrame(frame);

if (location.hash === '#debug') {
  (window as unknown as { __GRIDIRON__: typeof app }).__GRIDIRON__ = app;
}
