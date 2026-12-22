import { playsIn, routeSvg, type PlayCategory } from './data/plays';
import { teamById } from './data/teams';
import { formatClock, formatDown, formatSpot } from './sim/rules';
import type { Snapshot } from './sim/match';
import type { Settings } from './types';

const BUGS: Settings['scorebug'][] = ['classic', 'sunday', 'primetime', 'minimal'];

export function nextBug(style: Settings['scorebug']): Settings['scorebug'] {
  return BUGS[(BUGS.indexOf(style) + 1) % BUGS.length];
}

export function bugLabel(style: Settings['scorebug']): string {
  if (style === 'sunday') return 'Sunday';
  if (style === 'primetime') return 'Night';
  if (style === 'minimal') return 'Minimal';
  return 'Classic';
}

function qtr(q: number): string {
  if (q <= 4) return ['1ST', '2ND', '3RD', '4TH'][q - 1] ?? 'Q';
  return q === 5 ? 'OT' : `OT${q - 4}`;
}

function pips(n: number): string {
  return [0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
}

export function bugMarkup(snap: Snapshot, settings: Settings, accent: string): string {
  const abbr = (id: string) => teamById(id).abbr;
  const ytg = snap.direction === 1 ? 100 - snap.yardLine : snap.yardLine;
  const dd = formatDown(snap.down, snap.toGo, ytg);
  const spot = formatSpot(snap.yardLine, snap.homeId, snap.awayId, snap.homeDefendsLow, abbr);
  const home = teamById(snap.homeId);
  const away = teamById(snap.awayId);
  const pc = Math.max(0, Math.ceil(snap.playClock));
  const hot = snap.phase === 'playcall' || snap.phase === 'presnap' ? (pc <= 5 ? '1' : '0') : '0';
  const plate = (id: string, side: 'home' | 'away') => `
    <div class="plate ${side}">
      <span class="poss" data-on="${snap.possession === id ? '1' : '0'}"></span>
      <span class="abbr">${abbr(id)}</span>
      <span class="score">${snap.score[id] ?? 0}</span>
      <span class="tos">${pips(snap.timeouts[id] ?? 0)}</span>
    </div>`;
  return `<div class="bug ${settings.scorebug} tinted" style="--home:${home.pri};--away:${away.pri};--accent:${accent}">
    ${plate(snap.awayId, 'away')}
    <div class="mid">
      <span class="qtr">${qtr(snap.quarter)}</span>
      <span class="clock">${formatClock(snap.clock)}</span>
      <span class="dd">${dd}</span>
      <span class="spot">${spot}</span>
    </div>
    ${plate(snap.homeId, 'home')}
    <div class="pc" data-hot="${hot}"><b>${pc}</b><small>PLAY</small></div>
  </div>`;
}

function playCards(snap: Snapshot, tab: PlayCategory): string {
  const cards = playsIn(tab)
    .filter((p) => {
      if (p.kind === 'kneel') return snap.canKneel;
      if (p.kind === 'spike') return snap.canSpike;
      if (p.kind === 'fg') return snap.fgDistance <= 68;
      return true;
    })
    .map((p) => `<button class="play ${snap.selected === p.id ? 'on' : ''}" data-act="play" data-id="${p.id}" data-testid="play-${p.id}">
      ${routeSvg(p)}
      <b>${p.name}</b>
      <small>${p.blurb}</small>
    </button>`)
    .join('');
  const tabs: PlayCategory[] = ['run', 'short', 'deep', 'special'];
  const labels = { run: 'Run', short: 'Short', deep: 'Deep', special: 'Special' };
  return `<p class="prompt">${snap.playName ? `${snap.playName} · ` : ''}${snap.read} · Audibles ${snap.audibles}</p>
    <div class="play-tabs">${tabs.map((t) => `<button class="${tab === t ? 'on' : ''}" data-act="tab" data-id="${t}" data-testid="tab-${t}">${labels[t]}</button>`).join('')}</div>
    <div class="plays">${cards}</div>
    <div class="actions">
      <button data-act="timeout">Timeout (${snap.timeouts[snap.userTeam] ?? 0})</button>
      <button data-act="audible">Audible</button>
      <button data-act="nohuddle">No huddle</button>
      <button class="primary" data-act="snap" data-testid="btn-snap" ${snap.phase === 'presnap' ? '' : 'disabled'}>Snap</button>
    </div>`;
}

function boxHtml(snap: Snapshot): string {
  const b = snap.box;
  const rec = Object.values(b.rec)
    .map((r) => `<div>${r.name} ${r.c} rec, ${r.y} yds${r.td ? `, ${r.td} TD` : ''}</div>`)
    .join('');
  return `<div>Passing ${b.comp}/${b.att}, ${b.passYds} yds, ${b.passTd} TD, ${b.ints} INT</div>
    <div>Rushing ${b.rushAtt} for ${b.rushYds} yds, ${b.rushTd} TD · Sacks ${b.sacks}</div>
    <div>Field goals ${b.fg}/${b.fgAtt}</div>${rec}`;
}

export function dockMarkup(snap: Snapshot, tab: PlayCategory, finished: boolean): string {
  if (snap.phase === 'gameover') {
    const home = teamById(snap.homeId);
    const away = teamById(snap.awayId);
    return `<div class="sheet"><h3>Final</h3>
      <p>${away.city} ${snap.score[snap.awayId]} · ${home.city} ${snap.score[snap.homeId]}</p>
      ${boxHtml(snap)}
      <div class="actions"><button class="primary" data-act="finish" data-testid="btn-finish">${finished ? 'Back' : 'Continue'}</button></div>
    </div>`;
  }
  if (snap.phase === 'choice' && snap.penalty) {
    return `<div class="sheet"><h3>Yellow flag · ${snap.penalty.name}</h3>
      <p>${snap.penalty.detail}</p>
      <div class="actions">
        <button class="primary" data-act="accept">${snap.penalty.accept}</button>
        <button data-act="decline">${snap.penalty.decline}</button>
      </div></div>`;
  }
  if (snap.phase === 'try') {
    return `<div class="sheet"><h3>Touchdown</h3><p>Kick from the 15, or go for two from the 2.</p>
      <div class="actions">
        <button class="primary" data-act="pat">Extra point</button>
        <button data-act="two">Two-point try</button>
      </div></div>`;
  }
  if (snap.phase === 'meter') {
    return `<div class="sheet"><h3>${snap.meterLabel}</h3>
      <p>Tap the field or press Space when the bar is centered.</p>
      <div class="meter"><i class="meter-fill"></i><em></em></div>
      <div class="actions"><button class="primary" data-act="kick">Kick</button></div></div>`;
  }
  if (snap.phase === 'kickoff') {
    if (snap.userKicks) {
      return `<div class="sheet"><h3>Kickoff</h3><p>${snap.prompt}</p>
        <div class="actions">
          <button class="primary" data-act="armkick" data-testid="btn-kick">Kick</button>
          ${snap.canOnside ? '<button data-act="onside">Onside</button>' : ''}
        </div></div>`;
    }
    return `<div class="sheet"><h3>Kick return</h3><p>${snap.prompt}</p>
      <div class="actions"><button data-act="fair">Fair catch</button></div></div>`;
  }
  if (snap.phase === 'sim') {
    return `<div class="sheet"><h3>Opponent drive</h3>
      <div class="sim-lines">${snap.simLines.map((l) => `<div>${l}</div>`).join('')}</div>
      <div class="actions"><button class="primary" data-act="skipsim">Skip drive</button></div></div>`;
  }
  if (snap.phase === 'halftime' || snap.phase === 'quarter' || snap.phase === 'ot') {
    return `<div class="sheet"><h3>${snap.phase === 'halftime' ? 'Halftime' : snap.phase === 'ot' ? 'Overtime' : 'End of quarter'}</h3>
      <p>${snap.prompt}</p>
      <div class="actions"><button class="primary" data-act="continue">Continue</button></div></div>`;
  }
  if (snap.phase === 'live' || snap.phase === 'return') {
    if (snap.liveMode === 'pass') {
      return `<p class="prompt">${snap.prompt}</p>
        <div class="live-pad">
          <button data-act="scramble">Scramble</button>
        </div>`;
    }
    return `<p class="prompt">${snap.prompt}</p>
      <div class="live-pad">
        <button data-act="juke">Juke</button>
        <button data-act="dive">Dive</button>
        <button data-act="stiff">Stiff</button>
        <button data-hold="sprint">Sprint</button>
      </div>`;
  }
  if (snap.phase === 'playcall' || snap.phase === 'presnap') return playCards(snap, tab);
  if (snap.phase === 'celebrate') return `<p class="prompt">Tap the field to skip.</p>`;
  return `<p class="prompt">${snap.prompt}</p>`;
}

export function toolsMarkup(settings: Settings): string {
  return `
    <button data-act="era" data-testid="btn-era">${settings.era === 'retro' ? '80s' : 'TV'}</button>
    <button data-act="bug" data-testid="btn-bug">${bugLabel(settings.scorebug)}</button>
    <button data-act="pos" data-testid="btn-pos">${settings.scorebugPos === 'top' ? 'Top' : 'Bottom'}</button>
    <button data-act="mute" data-testid="btn-mute">${settings.sfx ? 'SFX' : 'Muted'}</button>
    <button data-act="voice" data-testid="btn-voice">${settings.voice ? 'Voice on' : 'Voice'}</button>
    <button data-act="pause" data-testid="btn-pause">Pause</button>`;
}

export function pauseMarkup(snap: Snapshot, showBox: boolean): string {
  return `<div class="pause"><div class="panel">
    <h2>Paused</h2>
    <p>${teamById(snap.awayId).abbr} ${snap.score[snap.awayId]} · ${teamById(snap.homeId).abbr} ${snap.score[snap.homeId]}</p>
    ${showBox ? boxHtml(snap) : ''}
    <div class="row-actions">
      <button class="btn primary" data-act="resume">Resume</button>
      <button class="btn" data-act="box">${showBox ? 'Hide stats' : 'Box score'}</button>
      <button class="btn" data-act="simrest">Sim rest of game</button>
      <button class="btn danger" data-act="quit">Quit game</button>
    </div>
  </div></div>`;
}

export function dockSignature(snap: Snapshot, tab: PlayCategory, paused: boolean, showBox: boolean): string {
  return [snap.phase, snap.selected, tab, snap.penalty?.name ?? '', snap.meter == null ? '0' : '1', snap.userKicks ? '1' : '0', snap.liveMode, snap.simLines.length, paused ? '1' : '0', showBox ? '1' : '0', snap.canKneel ? '1' : '0', snap.canSpike ? '1' : '0', snap.audibles, snap.timeouts[snap.userTeam] ?? 0].join('|');
}
