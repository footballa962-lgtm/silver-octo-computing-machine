import type { Feed } from './sim/commentary';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;
  private last = new Map<string, number>();

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.22;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.22;
  }

  play(id: string): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const prev = this.last.get(id) ?? -1;
    if (now - prev < 0.04) return;
    this.last.set(id, now);

    if (id === 'hike') this.tone(180, 0.08, 'square', 0.5);
    else if (id === 'throw') this.tone(420, 0.07, 'triangle', 0.28);
    else if (id === 'catch') this.noise(0.08, 1400, 0.35);
    else if (id === 'tackle') this.noise(0.14, 500, 0.55);
    else if (id === 'whistle') {
      this.tone(2100, 0.16, 'square', 0.22);
      this.tone(1680, 0.12, 'square', 0.12, 0.05);
    } else if (id === 'cheer') this.noise(0.5, 900, 0.28);
    else if (id === 'td') {
      this.tone(523, 0.12, 'square', 0.3);
      this.tone(659, 0.12, 'square', 0.3, 0.1);
      this.tone(784, 0.22, 'square', 0.32, 0.2);
      this.noise(0.45, 800, 0.22);
    } else if (id === 'flag') this.tone(880, 0.1, 'square', 0.25);
    else if (id === 'juke') this.tone(640, 0.06, 'triangle', 0.22);
    else if (id === 'dive') this.noise(0.1, 400, 0.4);
    else if (id === 'click') this.tone(320, 0.04, 'square', 0.18);
    else this.tone(300, 0.05, 'triangle', 0.15);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, freq: number, gain: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
  }
}

export class Voice {
  enabled = false;
  private busy = false;

  say(line: Feed): void {
    if (!this.enabled || typeof speechSynthesis === 'undefined') return;
    const text = `${line.pbp} ${line.color}`.replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!text) return;
    if (this.busy && line.priority < 3) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.pitch = 0.92;
    u.volume = 1;
    u.onend = () => {
      this.busy = false;
    };
    u.onerror = () => {
      this.busy = false;
    };
    this.busy = true;
    speechSynthesis.speak(u);
  }

  stop(): void {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.busy = false;
  }
}
