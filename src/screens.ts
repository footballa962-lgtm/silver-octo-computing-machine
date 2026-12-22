import { DIVISIONS, helmetSvg, teamById, fullName } from './data/teams';
import { best } from './sim/roster';
import {
  CAP,
  capRoom,
  usedCap,
  userGame,
  userPlayoffGame,
  userRecord,
  type Career,
} from './sim/franchise';
import { compareTeams, computeStandings, recordOf } from './sim/season';
import type { Player, Settings, Weather } from './types';
import { bugLabel } from './hud';

export interface ScreenState {
  settings: Settings;
  season: Career | null;
  franchise: Career | null;
  flash: string;
  tab: string;
  offerId: string;
  tradeTeam: string;
  targetId: string;
  opponent: string;
  userHome: boolean;
  weather: Weather;
  pickFor: 'quick' | 'season' | 'franchise';
  quickTeam: string;
  confirmAbandon: boolean;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function flash(state: ScreenState): string {
  return state.flash ? `<p class="flash">${esc(state.flash)}</p>` : '';
}

function stars(n: number): string {
  const count = n >= 90 ? 5 : n >= 84 ? 4 : n >= 78 ? 3 : n >= 72 ? 2 : 1;
  return `${'★'.repeat(count)}${'☆'.repeat(5 - count)}`;
}

function teamButtons(selected = ''): string {
  return DIVISIONS.map((d) => {
    const cards = d.teams
      .map((id) => {
        const t = teamById(id);
        return `<button class="team ${selected === id ? 'sel' : ''}" data-act="team" data-id="${id}" data-testid="team-${id}">
          ${helmetSvg(t)}<b>${t.abbr}</b><small>${esc(t.city)}</small>
        </button>`;
      })
      .join('');
    return `<section class="conf"><h3>${d.conf} ${d.name}</h3><div class="team-grid">${cards}</div></section>`;
  }).join('');
}

export function titleScreen(state: ScreenState): string {
  return `<div class="screen"><div class="panel">
    ${flash(state)}
    <div class="brand">
      <p class="eyebrow">16-bit broadcast football</p>
      <h1>FIRST <span>&amp;</span> TEN</h1>
      <p class="tag">Drag to throw. Real downs, a real clock, and a season that remembers you.</p>
    </div>
    <div class="menu">
      <button class="primary" data-act="quick" data-testid="quick-play">Quick Play</button>
      <button data-act="season" data-testid="season-mode">Season</button>
      <button data-act="franchise" data-testid="franchise-mode">Franchise</button>
      ${state.season ? '<button data-act="continue-season">Continue Season</button>' : ''}
      ${state.franchise ? '<button data-act="continue-franchise">Continue Franchise</button>' : ''}
      <div class="row">
        <button data-act="settings" data-testid="open-settings">Settings</button>
        <button data-act="how">How to Play</button>
      </div>
    </div>
  </div></div>`;
}

export function settingsScreen(state: ScreenState): string {
  const s = state.settings;
  const bug = (id: Settings['scorebug'], title: string, blurb: string) => `
    <button class="choice ${s.scorebug === id ? 'on' : ''}" data-act="scorebug" data-id="${id}">
      <b>${title}</b><small>${blurb}</small>
    </button>`;
  return `<div class="screen"><div class="panel settings-grid">
    <div class="topbar"><button class="ghost" data-act="back">Back</button><h2>Settings</h2></div>
    ${flash(state)}
    <div>
      <h3>Visual era</h3>
      <div class="choice-row">
        <button class="choice ${s.era === 'retro' ? 'on' : ''}" data-act="era" data-id="retro"><b>80s Retro Pixel Art</b><small>Chunky sprites, vintage field, optional CRT</small></button>
        <button class="choice ${s.era === 'modern' ? 'on' : ''}" data-act="era" data-id="modern"><b>Modern Broadcast</b><small>Crisp players, stadium light, clean type</small></button>
      </div>
      <label class="check"><input type="checkbox" data-act="crt" ${s.crt ? 'checked' : ''}/> Subtle CRT scanlines</label>
    </div>
    <div>
      <h3>Scorebug</h3>
      <div class="choice-row">
        ${bug('classic', 'Classic 80s/90s Retro', 'Chunky pixel bar and vintage type')}
        ${bug('sunday', 'Sunday Afternoon', 'Team-colored plates and a down-and-distance pill')}
        ${bug('primetime', 'Primetime Night', 'Dark metallic bar, glowing possession, play clock')}
        ${bug('minimal', 'Minimal Modern', 'Compact floating glass pill')}
      </div>
      <div class="chips">
        <button class="chip ${s.scorebugPos === 'top' ? 'on' : ''}" data-act="bugpos" data-id="top">Top</button>
        <button class="chip ${s.scorebugPos === 'bottom' ? 'on' : ''}" data-act="bugpos" data-id="bottom">Bottom</button>
        <button class="chip ${s.accentMode === 'team' ? 'on' : ''}" data-act="accentmode" data-id="team">Team tint</button>
        <button class="chip ${s.accentMode === 'custom' ? 'on' : ''}" data-act="accentmode" data-id="custom">Custom tint</button>
        <input type="color" data-act="accent" value="${s.accent}" aria-label="Custom accent"/>
      </div>
      <p class="meta">Current bug: ${bugLabel(s.scorebug)} · ${s.scorebugPos}</p>
    </div>
    <div>
      <h3>Sound and clock</h3>
      <label class="check"><input type="checkbox" data-act="sfx" ${s.sfx ? 'checked' : ''}/> Sound effects</label>
      <label class="check"><input type="checkbox" data-act="voice" ${s.voice ? 'checked' : ''}/> Voice commentary</label>
      <div class="chips">
        <button class="chip ${s.playClock === 40 ? 'on' : ''}" data-act="clock" data-id="40">40-second play clock</button>
        <button class="chip ${s.playClock === 25 ? 'on' : ''}" data-act="clock" data-id="25">Arcade 25-second clock</button>
      </div>
    </div>
  </div></div>`;
}

export function howScreen(): string {
  return `<div class="screen"><div class="panel help">
    <div class="topbar"><button class="ghost" data-act="back">Back</button><h2>How to Play</h2></div>
    <h3>Offense</h3>
    <p>Pick a play card, then Snap. On a pass, drag from the quarterback toward a receiver and release. The dotted arc is the throw. On a run, the ball carrier goes forward on his own. Steer with WASD or the arrow keys, or drag on the field. Shift sprints. J jukes, K stiff-arms, Space dives.</p>
    <h3>The picture</h3>
    <p>On a wide screen the field runs left to right, and right is downfield. On a tall screen the offense attacks up the screen. The blue line is the line of scrimmage. The yellow line is the first down.</p>
    <h3>Rules</h3>
    <p>Four downs to gain ten. Four quarters, timeouts, the two-minute warning, punts, field goals, extra points from the 15, and two-point tries from the 2. Yellow flags can be accepted or declined when the rulebook allows it. Regular-season overtime can end in a tie. Playoff overtime keeps going until someone wins.</p>
    <h3>Modes</h3>
    <p>Quick Play is one game. Season is a 17-game schedule and a 14-team playoff. Franchise adds contracts, the salary cap, free agency, trades, coaches, a rookie draft, and a trophy case that carries across years.</p>
    <h3>Broadcast</h3>
    <p>Settings, and the buttons on the game HUD, switch the visual era, the scorebug, top or bottom placement, and the accent tint. Voice commentary is off until you turn it on.</p>
  </div></div>`;
}

export function pickScreen(state: ScreenState): string {
  const title = state.pickFor === 'quick' ? 'Pick your club' : state.pickFor === 'season' ? 'Start a season' : 'Start a franchise';
  const note =
    state.pickFor !== 'quick' && ((state.pickFor === 'season' && state.season) || (state.pickFor === 'franchise' && state.franchise))
      ? 'Starting a new save replaces the one already stored for this mode.'
      : 'Thirty-two clubs. Buffalo wears royal blue and red.';
  return `<div class="screen"><div class="panel">
    <div class="topbar"><button class="ghost" data-act="back">Back</button><h2>${title}</h2></div>
    ${flash(state)}
    <p class="meta">${note}</p>
    ${teamButtons(state.pickFor === 'quick' ? state.quickTeam : '')}
  </div></div>`;
}

export function opponentScreen(state: ScreenState): string {
  const me = teamById(state.quickTeam || 'BUF');
  return `<div class="screen"><div class="panel">
    <div class="topbar"><button class="ghost" data-act="back">Back</button><h2>${esc(me.city)} vs.</h2></div>
    ${flash(state)}
    <div class="chips">
      <button class="chip ${state.userHome ? 'on' : ''}" data-act="home" data-id="1">Home</button>
      <button class="chip ${!state.userHome ? 'on' : ''}" data-act="home" data-id="0">Away</button>
      ${(['clear', 'night', 'rain', 'snow'] as Weather[]).map((w) => `<button class="chip ${state.weather === w ? 'on' : ''}" data-act="weather" data-id="${w}">${w}</button>`).join('')}
    </div>
    <p class="meta">Opponent: ${esc(fullName(state.opponent))}</p>
    <button class="btn primary" data-act="start-quick" data-testid="start-game">Kick off</button>
    ${teamButtons(state.opponent)}
  </div></div>`;
}

function playerRow(p: Player, extra = ''): string {
  const skill =
    p.pos === 'QB' ? `ARM ${p.arm} · ACC ${p.acc} · SPD ${p.spd}` :
    p.pos === 'RB' ? `SPD ${p.spd} · POW ${p.pow}` :
    p.pos === 'WR' || p.pos === 'TE' ? `SPD ${p.spd} · HND ${p.hands}` :
    p.pos === 'OL' ? `BLK ${p.blk}` :
    p.pos === 'DL' ? `RUSH ${p.rush}` :
    p.pos === 'LB' ? `SPD ${p.spd} · RUSH ${p.rush}` :
    p.pos === 'DB' ? `COV ${p.cov} · SPD ${p.spd}` :
    `KICK ${p.kick}`;
  return `<div class="player">
    <span class="pos">${p.pos}</span>
    <span><b>${esc(p.name)}</b> #${p.num}<br><small>${skill} · Age ${p.age} · Pot ${p.pot} · Lvl ${p.level} · ${p.years} yr · $${p.salary.toFixed(1)}M</small></span>
    <span><b>${p.ovr}</b><br><span class="stars">${stars(p.ovr)}</span>${extra}</span>
  </div>`;
}

function standingsHtml(c: Career): string {
  const table = computeStandings(c.schedule);
  return DIVISIONS.map((d) => {
    const rows = [...d.teams]
      .map((id) => table[id])
      .sort((a, b) => compareTeams(c.schedule, a, b))
      .map((row) => {
        const t = teamById(row.id);
        return `<tr class="${row.id === c.userTeam ? 'me' : ''}"><td>${t.abbr}</td><td>${recordOf(row)}</td><td>${row.pf}</td><td>${row.pa}</td></tr>`;
      })
      .join('');
    return `<h3>${d.conf} ${d.name}</h3><table><thead><tr><th>Club</th><th>Rec</th><th>PF</th><th>PA</th></tr></thead><tbody>${rows}</tbody></table>`;
  }).join('');
}

function bracketHtml(c: Career): string {
  if (!c.bracket) return '<p class="meta">The bracket is set after week 18.</p>';
  const label = { wild: 'Wild Card', div: 'Divisional', conf: 'Conference', champ: 'Championship' };
  return c.bracket.slots
    .map((s) => {
      const home = s.home ? teamById(s.home).abbr : 'TBD';
      const away = s.away ? teamById(s.away).abbr : 'TBD';
      const score = s.winner ? `${s.awayScore ?? 0}–${s.homeScore ?? 0}` : '';
      return `<div class="card"><small>${s.conf} ${label[s.round]}</small><div>${away} at ${home} ${score}</div>${s.winner ? `<small>Winner ${teamById(s.winner).abbr}</small>` : ''}</div>`;
    })
    .join('');
}

function weekHtml(c: Career): string {
  const team = teamById(c.userTeam);
  const lineupBits = ['QB', 'RB', 'WR', 'TE', 'K']
    .map((pos) => {
      const p = best(c.rosters[c.userTeam], pos as Player['pos'], 1)[0];
      return p ? `<div class="card"><small>${pos}</small><b>${esc(p.name)}</b> <span class="stars">${stars(p.ovr)}</span> ${p.ovr}</div>` : '';
    })
    .join('');
  let action = '';
  if (c.phase === 'regular') {
    const g = userGame(c);
    if (g && !g.played) {
      const opp = g.home === c.userTeam ? g.away : g.home;
      const where = g.home === c.userTeam ? 'vs' : 'at';
      action = `<div class="card"><h3>Week ${c.week}</h3><p>${where} ${esc(fullName(opp))}</p>
        <div class="row-actions">
          <button class="btn primary" data-act="play-game" data-testid="play-game">Play game</button>
          <button class="btn" data-act="sim-game">Sim this game</button>
        </div></div>`;
    } else {
      action = `<div class="card"><p>Week ${c.week} is in the books.</p><button class="btn primary" data-act="advance">Next week</button></div>`;
    }
  } else if (c.phase === 'playoffs') {
    const g = userPlayoffGame(c);
    if (g?.home && g.away) {
      const opp = g.home === c.userTeam ? g.away : g.home;
      action = `<div class="card"><h3>Playoffs</h3><p>${g.home === c.userTeam ? 'vs' : 'at'} ${esc(fullName(opp))}</p>
        <button class="btn primary" data-act="play-game" data-testid="play-game">Play playoff game</button></div>`;
    } else if (c.bracket?.champion) {
      action = `<div class="card"><h3>${esc(fullName(c.bracket.champion))} are champions</h3></div>`;
    } else {
      action = `<div class="card"><p>Waiting on the rest of the bracket.</p><button class="btn" data-act="sim-playoffs">Sim other games</button></div>`;
    }
  } else if (c.phase === 'offseason') {
    action = `<div class="card"><h3>Offseason</h3><p>The draft, free agency, and the coaching staff are open. Start the next year when the roster is set.</p>
      <button class="btn primary" data-act="next-season">Open ${c.year + 1}</button></div>`;
  } else {
    const last = c.history[c.history.length - 1];
    action = `<div class="card"><h3>${last ? esc(last.result) : 'Season over'}</h3>
      <button class="btn primary" data-act="next-season">Start ${c.year + 1}</button></div>`;
  }
  const log = c.log
    .slice(-6)
    .reverse()
    .map((r) => `<div>${r.result} ${r.score} vs ${teamById(r.opp).abbr}</div>`)
    .join('');
  const notes = c.notes.slice(-5).map((n) => `<div>${esc(n)}</div>`).join('');
  return `${action}
    <div class="cards">${lineupBits}</div>
    ${c.mode === 'franchise' ? `<p class="meta">Cap room $${capRoom(c).toFixed(1)}M of $${CAP}M · HC ${esc(c.coaches.hc.name)} · OC ${esc(c.coaches.oc.name)} · DC ${esc(c.coaches.dc.name)}</p>` : ''}
    <h3>Recent results</h3>${log || '<p class="meta">No games yet.</p>'}
    ${notes ? `<h3>Notes</h3>${notes}` : ''}
    <p class="meta">${esc(team.city)} ${esc(team.name)} · ${userRecord(c)}</p>`;
}

function rosterHtml(c: Career, cuts: boolean): string {
  const order: Player['pos'][] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K', 'P'];
  return order
    .map((pos) => {
      const rows = c.rosters[c.userTeam]
        .filter((p) => p.pos === pos)
        .sort((a, b) => b.ovr - a.ovr)
        .map((p) => playerRow(p, cuts ? `<br><button class="ghost" data-act="cut" data-id="${p.id}">Cut</button>` : ''))
        .join('');
      return `<h3>${pos}</h3>${rows}`;
    })
    .join('');
}

function officeHtml(c: Career, state: ScreenState): string {
  const used = usedCap(c);
  const fa = c.fa
    .slice(0, 18)
    .map((p) => playerRow(p, `<br><button class="ghost" data-act="sign" data-id="${p.id}">Sign</button>`))
    .join('');
  const mine = c.rosters[c.userTeam]
    .slice()
    .sort((a, b) => b.ovr - a.ovr)
    .map((p) => `<button class="chip ${state.offerId === p.id ? 'on' : ''}" data-act="offer" data-id="${p.id}">${p.pos} ${esc(p.name)} ${p.ovr}</button>`)
    .join('');
  const others = DIVISIONS.flatMap((d) => d.teams)
    .filter((id) => id !== c.userTeam)
    .map((id) => `<button class="chip ${state.tradeTeam === id ? 'on' : ''}" data-act="trade-team" data-id="${id}">${id}</button>`)
    .join('');
  const targets = (c.rosters[state.tradeTeam] ?? [])
    .slice()
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 12)
    .map((p) => `<button class="chip ${state.targetId === p.id ? 'on' : ''}" data-act="target" data-id="${p.id}">${p.pos} ${esc(p.name)} ${p.ovr}</button>`)
    .join('');
  return `<div class="card"><h3>Salary cap</h3>
      <p>$${used.toFixed(1)}M used · $${capRoom(c).toFixed(1)}M open · ceiling $${CAP}M</p>
      <div class="capbar"><i style="width:${Math.min(100, (used / CAP) * 100)}%"></i></div>
    </div>
    <h3>Your roster</h3>
    <p class="meta">Cuts free cap room. Position minimums stay in place.</p>
    ${rosterHtml(c, true)}
    <h3>Free agents</h3>${fa || '<p class="meta">The market is quiet.</p>'}
    <h3>Trade</h3>
    <p class="meta">Offer one of yours, pick a club, pick their player.</p>
    <div class="chips">${mine}</div>
    <div class="chips">${others}</div>
    <div class="chips">${targets}</div>
    <button class="btn primary" data-act="trade">Propose trade</button>`;
}

function coachesHtml(c: Career): string {
  const card = (role: 'hc' | 'oc' | 'dc') => {
    const coach = c.coaches[role];
    return `<div class="card"><small>${coach.role} · Level ${coach.level} · $${coach.salary.toFixed(1)}M</small>
      <h3>${esc(coach.name)}</h3><p>${esc(coach.trait)}</p>
      <button class="btn" data-act="upgrade" data-id="${coach.role}">Upgrade · $1.2M</button></div>`;
  };
  const market = c.market
    .map((coach) => `<div class="card"><small>${coach.role} · Level ${coach.level} · $${coach.salary.toFixed(1)}M</small>
      <h3>${esc(coach.name)}</h3><p>${esc(coach.trait)}</p>
      <button class="btn" data-act="hire" data-id="${coach.id}">Hire</button></div>`)
    .join('');
  return `${card('hc')}${card('oc')}${card('dc')}<h3>Coaching market</h3>${market}`;
}

function draftHtml(c: Career): string {
  if (c.phase !== 'offseason') return '<p class="meta">The rookie draft opens after the season.</p>';
  const done = c.onClock >= c.picks.length || c.prospects.length === 0;
  if (done) return '<div class="card"><h3>Draft complete</h3><p>Undrafted prospects are on the free-agent board. Sign who you can afford, then open the next season.</p></div>';
  const pick = c.picks[c.onClock];
  const board = c.prospects
    .slice(0, 16)
    .map((p) => `<div class="card"><small>${p.pos} · Age ${p.age} · Scout ${p.scout} · Pot ${p.pot}</small>
      <h3>${esc(p.name)}</h3><div class="stars">${stars(p.scout)}</div>
      <button class="btn" data-act="draft" data-id="${p.id}">Draft</button></div>`)
    .join('');
  return `<div class="card"><h3>Round ${pick?.round ?? 0} · Pick ${pick?.overall ?? 0}</h3>
      <p>${pick?.team === c.userTeam ? 'You are on the clock.' : `${pick ? teamById(pick.team).abbr : ''} is picking.`}</p>
      <button class="btn" data-act="sim-draft">Sim the rest of the draft</button></div>
    <div class="cards">${board}</div>`;
}

function trophyHtml(c: Career): string {
  if (!c.history.length) return '<p class="meta">No seasons in the case yet. Win the championship and it stays here.</p>';
  return c.history
    .slice()
    .reverse()
    .map((h) => `<div class="card trophy"><span>${h.result === 'Champions' ? '🏆' : '•'}</span><div><b>${h.year} · ${teamById(h.team).abbr}</b><div>${esc(h.record)} · ${esc(h.result)}</div></div></div>`)
    .join('');
}

export function hubScreen(state: ScreenState, career: Career): string {
  const team = teamById(career.userTeam);
  const tabs: [string, string][] = [
    ['week', 'This Week'],
    ['standings', 'Standings'],
    ['roster', 'Roster'],
    ['playoffs', 'Playoffs'],
    ['trophies', 'Trophy Case'],
  ];
  if (career.mode === 'franchise') {
    tabs.splice(3, 0, ['office', 'Front Office'], ['coaches', 'Coaches'], ['draft', 'Draft']);
  }
  let body = weekHtml(career);
  if (state.tab === 'standings') body = standingsHtml(career);
  else if (state.tab === 'roster') body = rosterHtml(career, false);
  else if (state.tab === 'office' && career.mode === 'franchise') body = officeHtml(career, state);
  else if (state.tab === 'coaches' && career.mode === 'franchise') body = coachesHtml(career);
  else if (state.tab === 'draft' && career.mode === 'franchise') body = draftHtml(career);
  else if (state.tab === 'playoffs') body = bracketHtml(career);
  else if (state.tab === 'trophies') body = trophyHtml(career);
  return `<div class="screen"><div class="panel">
    <div class="hub-head">${helmetSvg(team)}<div><h2>${esc(team.city)} ${esc(team.name)}</h2>
      <div class="meta">${career.mode === 'franchise' ? 'Franchise' : 'Season'} ${career.year} · ${userRecord(career)} · ${career.phase}</div></div></div>
    ${flash(state)}
    <div class="tabs">${tabs.map(([id, label]) => `<button class="tab ${state.tab === id ? 'on' : ''}" data-act="hubtab" data-id="${id}">${label}</button>`).join('')}</div>
    ${body}
    <div class="row-actions">
      <button class="ghost" data-act="back">Title</button>
      <button class="ghost" data-act="abandon">${state.confirmAbandon ? 'Confirm abandon' : 'Abandon save'}</button>
    </div>
  </div></div>`;
}
