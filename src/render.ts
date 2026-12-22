import { teamById } from './data/teams';
import type { Guy, Snapshot } from './sim/match';
import type { Era } from './types';

export interface Camera {
  w: number;
  h: number;
  ppm: number;
  portrait: boolean;
  dir: number;
  focusX: number;
  cx: number;
  cy: number;
}

export function fitCamera(w: number, h: number, focusX: number, dir: number): Camera {
  const portrait = h > w * 1.05;
  const usable = Math.max(160, (portrait ? w : h) - 20);
  const ppm = Math.min(16.5, Math.max(6.4, usable / 53.3));
  return {
    w,
    h,
    ppm,
    portrait,
    dir: dir || 1,
    focusX,
    cx: w / 2,
    cy: portrait ? h * 0.40 : h * 0.38,
  };
}

export function project(cam: Camera, x: number, y: number): { sx: number; sy: number } {
  const along = (x - cam.focusX) * cam.dir;
  const lat = y - 26.65;
  if (cam.portrait) return { sx: cam.cx + lat * cam.ppm, sy: cam.cy - along * cam.ppm };
  return { sx: cam.cx + along * cam.ppm, sy: cam.cy + lat * cam.ppm };
}

export function unproject(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  if (cam.portrait) {
    const lat = (sx - cam.cx) / cam.ppm;
    const along = (cam.cy - sy) / cam.ppm;
    return { x: cam.focusX + along * cam.dir, y: 26.65 + lat };
  }
  const along = (sx - cam.cx) / cam.ppm;
  const lat = (sy - cam.cy) / cam.ppm;
  return { x: cam.focusX + along * cam.dir, y: 26.65 + lat };
}

let crowd: HTMLCanvasElement | null = null;
let crowdKey = '';
const drops: { x: number; y: number; v: number; s: number }[] = [];
let weatherKind = '';

function crowdLayer(w: number, h: number, era: Era): HTMLCanvasElement {
  const key = `${Math.round(w)}x${Math.round(h)}:${era}`;
  if (crowd && crowdKey === key) return crowd;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = era === 'retro' ? '#140c1c' : '#071018';
    g.fillRect(0, 0, c.width, c.height);
    const palette = era === 'retro' ? ['#c45c2a', '#e6c15a', '#3d6cb3', '#d9d3c5', '#7a3048'] : ['#dfe7ef', '#8aa0b8', '#c9a15a', '#4d6d88', '#f2f4f6'];
    for (let i = 0; i < 900; i++) {
      const x = (i * 97) % c.width;
      const y = (i * 53) % c.height;
      g.fillStyle = palette[i % palette.length];
      g.globalAlpha = 0.18 + (i % 5) * 0.04;
      g.fillRect(x, y, era === 'retro' ? 3 : 2, era === 'retro' ? 3 : 2);
    }
    g.globalAlpha = 1;
  }
  crowd = c;
  crowdKey = key;
  return c;
}

function fillWorld(ctx: CanvasRenderingContext2D, cam: Camera, x0: number, y0: number, x1: number, y1: number, color: string): void {
  const a = project(cam, x0, y0);
  const b = project(cam, x1, y1);
  ctx.fillStyle = color;
  ctx.fillRect(Math.min(a.sx, b.sx), Math.min(a.sy, b.sy), Math.abs(b.sx - a.sx) + 1, Math.abs(b.sy - a.sy) + 1);
}

function chalk(ctx: CanvasRenderingContext2D, cam: Camera, x: number, color: string, width: number): void {
  const a = project(cam, x, 0);
  const b = project(cam, x, 53.3);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();
}

function turfColors(era: Era, weather: string): [string, string] {
  if (weather === 'night') return era === 'retro' ? ['#0d4a24', '#11582c'] : ['#0c4a28', '#105832'];
  if (weather === 'snow') return era === 'retro' ? ['#3d6b48', '#4a7a54'] : ['#4d7a58', '#5c8a66'];
  if (weather === 'rain') return era === 'retro' ? ['#185c2c', '#1d6a34'] : ['#176334', '#1d743c'];
  return era === 'retro' ? ['#1d6b30', '#24803a'] : ['#1c7a36', '#239444'];
}

function drawField(ctx: CanvasRenderingContext2D, cam: Camera, era: Era, weather: string, lowId: string, highId: string): void {
  const [a, b] = turfColors(era, weather);
  fillWorld(ctx, cam, -12, -2, 112, 55.3, a);
  for (let x = -10; x < 110; x += 5) {
    fillWorld(ctx, cam, x, 0, x + 5, 53.3, ((x / 5) | 0) % 2 === 0 ? a : b);
  }
  const low = teamById(lowId);
  const high = teamById(highId);
  fillWorld(ctx, cam, -10, 0, 0, 53.3, low.pri);
  fillWorld(ctx, cam, 100, 0, 110, 53.3, high.pri);
  const line = era === 'retro' ? '#f4efe2' : '#f7f3e8';
  for (let x = 0; x <= 100; x += 5) {
    chalk(ctx, cam, x, line, x % 10 === 0 ? (era === 'retro' ? 2.4 : 1.6) : 1);
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  for (let x = 1; x < 100; x++) {
    for (const y of [15.2, 38.1]) {
      const p = project(cam, x, y);
      ctx.beginPath();
      ctx.moveTo(p.sx - 2, p.sy);
      ctx.lineTo(p.sx + 2, p.sy);
      ctx.stroke();
    }
  }
  ctx.fillStyle = line;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = era === 'retro' ? `700 ${Math.max(8, cam.ppm * 0.85)}px "Press Start 2P", monospace` : `700 ${Math.max(12, cam.ppm * 1.35)}px Oswald, Impact, sans-serif`;
  for (let yard = 10; yard <= 90; yard += 10) {
    const label = String(yard <= 50 ? yard : 100 - yard);
    for (const y of [8.2, 45.1]) {
      const p = project(cam, yard, y);
      ctx.save();
      ctx.translate(p.sx, p.sy);
      if (!cam.portrait) ctx.rotate(y < 26 ? Math.PI : 0);
      else ctx.rotate(y < 26 ? Math.PI / 2 : -Math.PI / 2);
      ctx.globalAlpha = 0.86;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }
  endName(ctx, cam, -5, low.name.toUpperCase(), low.sec, era);
  endName(ctx, cam, 105, high.name.toUpperCase(), high.sec, era);
  goal(ctx, cam, -1, era);
  goal(ctx, cam, 101, era);
}

function endName(ctx: CanvasRenderingContext2D, cam: Camera, x: number, text: string, color: string, era: Era): void {
  const p = project(cam, x, 26.65);
  ctx.save();
  ctx.translate(p.sx, p.sy);
  if (!cam.portrait) ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.72;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = era === 'retro' ? `700 ${Math.max(8, cam.ppm * 0.7)}px "Press Start 2P", monospace` : `700 ${Math.max(16, cam.ppm * 2.1)}px Oswald, Impact, sans-serif`;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function goal(ctx: CanvasRenderingContext2D, cam: Camera, x: number, era: Era): void {
  const c = project(cam, x, 26.65);
  const lat = project(cam, x, 27.65);
  let ux = lat.sx - c.sx;
  let uy = lat.sy - c.sy;
  const len = Math.hypot(ux, uy) || 1;
  ux /= len;
  uy /= len;
  let px = -uy;
  let py = ux;
  if (py > 0) {
    px = -px;
    py = -py;
  }
  const arm = cam.ppm * 3.4;
  const rise = cam.ppm * 4.4;
  ctx.strokeStyle = era === 'retro' ? '#ffe14a' : '#f3e2a0';
  ctx.lineWidth = era === 'retro' ? 3 : 2.2;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(c.sx - ux * arm, c.sy - uy * arm);
  ctx.lineTo(c.sx + ux * arm, c.sy + uy * arm);
  ctx.moveTo(c.sx - ux * arm, c.sy - uy * arm);
  ctx.lineTo(c.sx - ux * arm + px * rise, c.sy - uy * arm + py * rise);
  ctx.moveTo(c.sx + ux * arm, c.sy + uy * arm);
  ctx.lineTo(c.sx + ux * arm + px * rise, c.sy + uy * arm + py * rise);
  ctx.stroke();
}

function drawGuy(ctx: CanvasRenderingContext2D, cam: Camera, g: Guy, era: Era, t: number): void {
  const p = project(cam, g.x, g.y);
  const bob = Math.sin(t * 10 + g.num * 0.7) * (g.dive ? 0.2 : 1.1);
  const s = Math.max(15, cam.ppm * (g.ball ? 1.05 : 0.92));
  const x = era === 'retro' ? Math.round(p.sx) : p.sx;
  const y = (era === 'retro' ? Math.round(p.sy) : p.sy) + bob;
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.2, s * 0.7, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  if (g.highlight) {
    ctx.strokeStyle = '#ffe14a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - s, s * 1.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(x, y);
  if (g.dive) ctx.rotate(0.7);
  if (g.stumble) ctx.rotate(-0.35);
  if (era === 'retro') {
    ctx.fillStyle = g.pants;
    ctx.fillRect(Math.round(-s * 0.36), Math.round(-s * 0.42), Math.round(s * 0.3), Math.round(s * 0.46));
    ctx.fillRect(Math.round(s * 0.06), Math.round(-s * 0.42), Math.round(s * 0.3), Math.round(s * 0.46));
    ctx.fillStyle = g.jersey;
    ctx.fillRect(Math.round(-s * 0.46), Math.round(-s * 1.38), Math.round(s * 0.92), Math.round(s * 1.02));
    ctx.fillStyle = g.helmet;
    ctx.fillRect(Math.round(-s * 0.42), Math.round(-s * 1.98), Math.round(s * 0.84), Math.round(s * 0.62));
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(Math.round(-s * 0.08), Math.round(-s * 1.78), Math.round(s * 0.5), Math.round(s * 0.16));
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(Math.round(-s * 0.5), Math.round(-s * 1.2), Math.round(s * 0.12), Math.round(s * 0.7));
  } else {
    ctx.fillStyle = g.pants;
    ctx.fillRect(-s * 0.34, -s * 0.4, s * 0.28, s * 0.48);
    ctx.fillRect(s * 0.06, -s * 0.4, s * 0.28, s * 0.48);
    ctx.fillStyle = g.jersey;
    roundRect(ctx, -s * 0.5, -s * 1.42, s, s * 1.12, 3);
    ctx.fill();
    ctx.fillStyle = g.helmet;
    ctx.beginPath();
    ctx.arc(0, -s * 1.68, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(s * 0.12, -s * 1.62, s * 0.22, -0.4, 1.2);
    ctx.stroke();
    if (s > 9) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.max(8, s * 0.42)}px Oswald, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(g.num), 0, -s * 0.9);
    }
  }
  if (g.name) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.lineWidth = 3;
    ctx.font = `600 ${Math.max(10, s * 0.48)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeText(g.name, 0, -s * 2.2);
    ctx.fillText(g.name, 0, -s * 2.2);
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBall(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, z: number, era: Era): void {
  const p = project(cam, x, y);
  const lift = z * cam.ppm * 0.55;
  const s = Math.max(5, cam.ppm * (0.42 + z * 0.04));
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy, s * 0.9, s * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.sx, p.sy - lift);
  ctx.rotate(-0.5);
  ctx.fillStyle = era === 'retro' ? '#8a4b22' : '#6e3b1c';
  ctx.beginPath();
  ctx.ellipse(0, 0, s, s * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4efe2';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-s * 0.35, 0);
  ctx.lineTo(s * 0.35, 0);
  ctx.stroke();
  ctx.restore();
}

function drawFlag(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, t: number): void {
  const p = project(cam, x, y);
  ctx.strokeStyle = '#f4efe2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.sx, p.sy);
  ctx.lineTo(p.sx, p.sy - 22);
  ctx.stroke();
  ctx.fillStyle = '#f0c431';
  const wave = Math.sin(t * 8) * 3;
  ctx.beginPath();
  ctx.moveTo(p.sx, p.sy - 22);
  ctx.lineTo(p.sx + 16, p.sy - 18 + wave);
  ctx.lineTo(p.sx, p.sy - 12);
  ctx.fill();
}

function weather(ctx: CanvasRenderingContext2D, w: number, h: number, kind: string, dt: number): void {
  if (kind !== 'rain' && kind !== 'snow') {
    weatherKind = kind;
    return;
  }
  if (weatherKind !== kind || drops.length === 0) {
    weatherKind = kind;
    drops.length = 0;
    for (let i = 0; i < (kind === 'rain' ? 90 : 70); i++) {
      drops.push({ x: Math.random() * w, y: Math.random() * h, v: kind === 'rain' ? 280 + Math.random() * 180 : 28 + Math.random() * 30, s: Math.random() });
    }
  }
  ctx.save();
  if (kind === 'rain') {
    ctx.strokeStyle = 'rgba(210,230,255,.45)';
    ctx.lineWidth = 1;
    for (const d of drops) {
      d.y += d.v * dt;
      d.x -= 40 * dt;
      if (d.y > h) {
        d.y = -8;
        d.x = Math.random() * w;
      }
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 3, d.y + 10);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (const d of drops) {
      d.y += d.v * dt;
      d.x += Math.sin(d.y * 0.02) * 12 * dt;
      if (d.y > h) {
        d.y = -4;
        d.x = Math.random() * w;
      }
      ctx.beginPath();
      ctx.arc(d.x, d.y, 1.4 + d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

let lastDraw = 0;

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  snap: Snapshot | null,
  era: Era,
  time: number,
): Camera {
  const dt = lastDraw ? Math.min(0.05, time - lastDraw) : 0.016;
  lastDraw = time;
  const focus = snap ? snap.focusX : 50 + Math.sin(time * 0.18) * 16;
  const dir = snap ? snap.direction || 1 : 1;
  const cam = fitCamera(w, h, focus, dir);
  ctx.save();
  if (snap && snap.shake > 0) {
    ctx.translate((Math.random() - 0.5) * snap.shake, (Math.random() - 0.5) * snap.shake);
  }
  ctx.drawImage(crowdLayer(w, h, era), 0, 0, w, h);
  const weatherKindNow = snap?.weather ?? 'clear';
  const low = snap ? (snap.homeDefendsLow ? snap.homeId : snap.awayId) : 'BUF';
  const high = snap ? (snap.homeDefendsLow ? snap.awayId : snap.homeId) : 'KC';
  drawField(ctx, cam, era, weatherKindNow, low, high);

  if (snap) {
    if (snap.phase === 'presnap' || snap.phase === 'live' || snap.phase === 'playcall') {
      chalk(ctx, cam, snap.losX, era === 'retro' ? '#7ec8ff' : '#4db7ff', era === 'retro' ? 3 : 2);
      if (snap.firstX > 0 && snap.firstX < 100) chalk(ctx, cam, snap.firstX, '#ffe14a', era === 'retro' ? 3 : 2);
    }
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -time * 24;
    ctx.lineWidth = 2;
    for (const route of snap.routes) {
      if (route.length < 2) continue;
      ctx.strokeStyle = snap.offPri;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      route.forEach((pt, i) => {
        const p = project(cam, pt.x, pt.y);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      });
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    const painted = [...snap.players].sort((a, b) => project(cam, a.x, a.y).sy - project(cam, b.x, b.y).sy);
    for (const g of painted) drawGuy(ctx, cam, g, era, time);
    drawBall(ctx, cam, snap.ball.x, snap.ball.y, snap.ball.z, era);

    if (snap.aim) {
      const a = project(cam, snap.ball.x, snap.ball.y);
      const b = project(cam, snap.aim.x, snap.aim.y);
      const mx = (a.sx + b.sx) / 2;
      const my = (a.sy + b.sy) / 2 - cam.ppm * 2.4;
      ctx.strokeStyle = '#ffe14a';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.quadraticCurveTo(mx, my, b.sx, b.sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffe14a';
      for (let i = 1; i <= 8; i++) {
        const u = i / 9;
        const x = (1 - u) * (1 - u) * a.sx + 2 * (1 - u) * u * mx + u * u * b.sx;
        const y = (1 - u) * (1 - u) * a.sy + 2 * (1 - u) * u * my + u * u * b.sy;
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
    if (snap.flag) drawFlag(ctx, cam, snap.flag.x, snap.flag.y, time);
  } else {
    drawAttract(ctx, cam, era, time);
  }

  if (era === 'modern') {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.15, 10, w * 0.5, h * 0.5, h * 0.75);
    g.addColorStop(0, 'rgba(255,248,220,.12)');
    g.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (weatherKindNow === 'night') {
    ctx.fillStyle = 'rgba(4,10,24,.28)';
    ctx.fillRect(0, 0, w, h);
    const ball = snap ? project(cam, snap.ball.x, snap.ball.y) : { sx: w / 2, sy: h / 2 };
    const spot = ctx.createRadialGradient(ball.sx, ball.sy, 10, ball.sx, ball.sy, Math.max(w, h) * 0.42);
    spot.addColorStop(0, 'rgba(255,244,200,.16)');
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);
  }
  weather(ctx, w, h, weatherKindNow, dt);
  ctx.restore();
  return cam;
}

function drawAttract(ctx: CanvasRenderingContext2D, cam: Camera, era: Era, time: number): void {
  const spots: [number, number, string, string][] = [
    [42, 26.6, '#00338D', '#C60C30'],
    [40, 22, '#00338D', '#C60C30'],
    [40, 30, '#00338D', '#C60C30'],
    [41, 8, '#00338D', '#C60C30'],
    [41, 45, '#00338D', '#C60C30'],
    [43, 16, '#00338D', '#C60C30'],
    [48, 26.6, '#E31837', '#FFB81C'],
    [50, 22, '#E31837', '#FFB81C'],
    [50, 31, '#E31837', '#FFB81C'],
    [54, 18, '#E31837', '#FFB81C'],
    [56, 34, '#E31837', '#FFB81C'],
  ];
  spots.forEach((s, i) => {
    drawGuy(
      ctx,
      cam,
      {
        x: s[0],
        y: s[1] + Math.sin(time * 2 + i) * 0.15,
        num: 10 + i,
        name: '',
        side: i < 6 ? 'off' : 'def',
        slot: 'X',
        ball: false,
        dive: false,
        stumble: false,
        highlight: false,
        jersey: s[2],
        helmet: s[2],
        pants: s[3],
      },
      era,
      time,
    );
  });
  const u = (time * 0.35) % 1;
  drawBall(ctx, cam, 44 + u * 18, 26.6, Math.sin(u * Math.PI) * 6, era);
}
