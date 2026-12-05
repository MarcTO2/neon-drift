import { TAU, rand } from './utils.js';

const MAX_PARTICLES = 1600;

/** Lightweight particle, shockwave-ring and floating-text system. */
export class Particles {
  constructor() {
    this.clear();
  }

  clear() {
    this.list = [];
    this.rings = [];
    this.texts = [];
  }

  burst(x, y, color, count, speed = 220, life = 0.6, size = 2) {
    for (let i = 0; i < count && this.list.length < MAX_PARTICLES; i++) {
      const a = Math.random() * TAU;
      const s = rand(0.2, 1) * speed;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.5, 1) * life, max: life, color, size });
    }
  }

  /** Directional spray, e.g. muzzle flash or impact sparks. */
  spray(x, y, angle, spread, color, count, speed = 260, life = 0.25) {
    for (let i = 0; i < count && this.list.length < MAX_PARTICLES; i++) {
      const a = angle + rand(-spread, spread);
      const s = rand(0.4, 1) * speed;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.5, 1) * life, max: life, color, size: 1.5 });
    }
  }

  ring(x, y, color, radius, life = 0.4, width = 3) {
    this.rings.push({ x, y, color, radius, life, max: life, width });
  }

  text(x, y, str, color = '#fff', size = 14) {
    this.texts.push({ x, y, str, color, size, life: 0.9, max: 0.9 });
  }

  update(dt) {
    const drag = Math.exp(-dt * 3.5);
    for (const p of this.list) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.life -= dt;
    }
    for (const r of this.rings) r.life -= dt;
    for (const t of this.texts) { t.life -= dt; t.y -= 40 * dt; }
    this.list = this.list.filter((p) => p.life > 0);
    this.rings = this.rings.filter((r) => r.life > 0);
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  draw(ctx) {
    ctx.lineCap = 'round';
    for (const p of this.list) {
      const k = p.life / p.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
    }
    for (const r of this.rings) {
      const k = r.life / r.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * k + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * (1 - k * k), 0, TAU);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2);
      ctx.fillStyle = t.color;
      ctx.font = `700 ${t.size}px "Orbitron", system-ui, sans-serif`;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
