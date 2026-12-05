/**
 * Tiny synthesized sound engine – every effect is generated with the
 * Web Audio API at runtime, so the game ships with zero audio assets.
 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = safeGet('nd-muted') === '1';
    this.last = {};
  }

  /** Audio contexts must be created/resumed from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.muted = !this.muted;
    safeSet('nd-muted', this.muted ? '1' : '0');
    return this.muted;
  }

  ready(key, gap) {
    if (this.muted || !this.ctx) return false;
    if (key) {
      const now = this.ctx.currentTime;
      if (this.last[key] && now - this.last[key] < gap) return false;
      this.last[key] = now;
    }
    return true;
  }

  tone({ type = 'square', freq = 440, to = null, dur = 0.1, vol = 0.2, at = 0, key = null, gap = 0 }) {
    if (!this.ready(key, gap)) return;
    const t0 = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.3, vol = 0.3, from = 2000, to = 200, key = null, gap = 0 }) {
    if (!this.ready(key, gap)) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  shoot() { this.tone({ freq: 900, to: 420, dur: 0.05, vol: 0.05, key: 'shoot', gap: 0.045 }); }
  enemyShoot() { this.tone({ type: 'sawtooth', freq: 300, to: 500, dur: 0.12, vol: 0.06, key: 'eshoot', gap: 0.08 }); }
  hit() { this.tone({ type: 'triangle', freq: 320, to: 140, dur: 0.05, vol: 0.12, key: 'hit', gap: 0.03 }); }
  explode(big = false) {
    this.noise({ dur: big ? 0.7 : 0.25, vol: big ? 0.5 : 0.25, from: big ? 1800 : 2600, to: 80, key: big ? null : 'boom', gap: 0.04 });
  }
  pickup() { this.tone({ type: 'sine', freq: 700 + Math.random() * 300, to: 1500, dur: 0.07, vol: 0.08, key: 'pick', gap: 0.025 }); }
  hurt() {
    this.tone({ type: 'sawtooth', freq: 220, to: 50, dur: 0.35, vol: 0.3 });
    this.noise({ dur: 0.3, vol: 0.3, from: 900, to: 100 });
  }
  dash() { this.tone({ type: 'sine', freq: 180, to: 900, dur: 0.14, vol: 0.15 }); }
  wave() {
    [392, 523, 659].forEach((f, i) => this.tone({ type: 'triangle', freq: f, dur: 0.18, vol: 0.12, at: i * 0.08 }));
  }
  upgrade() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'square', freq: f, dur: 0.12, vol: 0.07, at: i * 0.06 }));
  }
  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone({ type: 'triangle', freq: f, dur: 0.3, vol: 0.15, at: i * 0.18 }));
  }
}

export function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch { /* private mode */ }
}
