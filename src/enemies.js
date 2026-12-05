import { TAU, rand, poly, glowStroke } from './utils.js';

/**
 * Enemy archetypes. `cost` is the wave-budget price, `minWave` the first
 * wave the enemy may appear in. Types with cost 0 are never rolled randomly.
 */
export const ENEMY_TYPES = {
  chaser:  { r: 11, hp: 2,   speed: 125, color: '#ff3d7f', score: 10,  cost: 1,   minWave: 1 },
  weaver:  { r: 10, hp: 2,   speed: 155, color: '#ffd23d', score: 15,  cost: 1.5, minWave: 2 },
  tank:    { r: 21, hp: 10,  speed: 58,  color: '#ff8a3d', score: 40,  cost: 4,   minWave: 3, splits: 3 },
  shooter: { r: 13, hp: 4,   speed: 95,  color: '#b06bff', score: 30,  cost: 3,   minWave: 4 },
  mini:    { r: 8,  hp: 1,   speed: 175, color: '#ff8a3d', score: 5,   cost: 0,   minWave: Infinity },
  boss:    { r: 48, hp: 160, speed: 52,  color: '#ff2a4a', score: 600, cost: 0,   minWave: Infinity, boss: true },
};

export function spawnEnemy(type, x, y, wave) {
  const def = ENEMY_TYPES[type];
  const hpScale = def.boss ? 1 + (wave / 5 - 1) * 0.7 : 1 + (wave - 1) * 0.14;
  const hp = def.hp * hpScale;
  return {
    type, def, x, y,
    vx: 0, vy: 0,
    r: def.r,
    hp, maxHp: hp,
    speed: def.speed * (1 + Math.min(0.45, (wave - 1) * 0.025)),
    color: def.color,
    rot: rand(0, TAU),
    spin: rand(-2.5, 2.5),
    age: 0,
    seed: rand(0, TAU),
    cd: rand(1.2, 2.2),
    cd2: 4,
    dir: Math.random() < 0.5 ? -1 : 1,
    flash: 0,
    droneCd: 0,
    dead: false,
  };
}

function steer(e, angle, speed, dt, turn) {
  const k = 1 - Math.exp(-dt * turn);
  e.vx += (Math.cos(angle) * speed - e.vx) * k;
  e.vy += (Math.sin(angle) * speed - e.vy) * k;
}

/** Per-type behaviour. `g` is the Game (player, bullets, spawn helpers). */
export function updateEnemy(e, dt, g) {
  const p = g.player;
  const a = Math.atan2(p.y - e.y, p.x - e.x);
  const d = Math.hypot(p.x - e.x, p.y - e.y);
  e.age += dt;
  e.flash = Math.max(0, e.flash - dt);
  e.droneCd = Math.max(0, e.droneCd - dt);

  switch (e.type) {
    case 'chaser':
    case 'mini':
      steer(e, a, e.speed, dt, 3);
      e.rot = Math.atan2(e.vy, e.vx);
      break;
    case 'weaver':
      steer(e, a + Math.sin(e.age * 4 + e.seed) * 0.95, e.speed, dt, 5);
      e.rot += e.spin * dt * 2;
      break;
    case 'tank':
      steer(e, a, e.speed, dt, 1.5);
      e.rot += e.spin * dt * 0.4;
      break;
    case 'shooter': {
      const want = d > 320 ? a : d < 220 ? a + Math.PI : a + (Math.PI / 2) * e.dir;
      steer(e, want, e.speed, dt, 2.5);
      e.rot = a;
      e.cd -= dt;
      if (e.cd <= 0 && e.age > 1) {
        e.cd = rand(1.7, 2.6);
        g.fireEnemyBullet(e.x, e.y, a, 240, e.color);
      }
      break;
    }
    case 'boss': {
      const enraged = e.hp < e.maxHp * 0.5;
      steer(e, a, e.speed * (d > 220 ? 1 : 0.25) * (enraged ? 1.4 : 1), dt, 1);
      e.rot += dt * (enraged ? 1.6 : 0.8);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = enraged ? 1.5 : 2.3;
        const n = enraged ? 20 : 14;
        for (let i = 0; i < n; i++) g.fireEnemyBullet(e.x, e.y, e.rot + (i / n) * TAU, 165, e.color);
      }
      e.cd2 -= dt;
      if (e.cd2 <= 0) {
        e.cd2 = enraged ? 4 : 6;
        for (let i = 0; i < 3; i++) {
          const sa = rand(0, TAU);
          g.queueSpawn('chaser', e.x + Math.cos(sa) * 90, e.y + Math.sin(sa) * 90);
        }
      }
      if (enraged && Math.random() < dt * 1.2) g.fireEnemyBullet(e.x, e.y, a, 300, '#fff');
      break;
    }
  }

  e.x += e.vx * dt;
  e.y += e.vy * dt;
}

export function drawEnemy(ctx, e) {
  const color = e.flash > 0 ? '#ffffff' : e.color;
  ctx.strokeStyle = color;
  switch (e.type) {
    case 'chaser':
    case 'mini':
      poly(ctx, e.x, e.y, e.r, 3, e.rot);
      glowStroke(ctx, color, 2);
      break;
    case 'weaver':
      poly(ctx, e.x, e.y, e.r, 4, e.rot);
      glowStroke(ctx, color, 2);
      poly(ctx, e.x, e.y, e.r * 0.4, 4, -e.rot);
      glowStroke(ctx, color, 1.5);
      break;
    case 'tank':
      poly(ctx, e.x, e.y, e.r, 6, e.rot);
      glowStroke(ctx, color, 2.5);
      poly(ctx, e.x, e.y, e.r * 0.55, 6, -e.rot);
      glowStroke(ctx, color, 1.5);
      break;
    case 'shooter':
      poly(ctx, e.x, e.y, e.r, 4, e.rot + Math.PI / 4);
      glowStroke(ctx, color, 2);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(e.rot) * e.r * 1.5, e.y + Math.sin(e.rot) * e.r * 1.5);
      glowStroke(ctx, color, 2);
      break;
    case 'boss':
      poly(ctx, e.x, e.y, e.r, 8, e.rot);
      glowStroke(ctx, color, 3);
      poly(ctx, e.x, e.y, e.r * 0.65, 4, -e.rot * 1.5);
      glowStroke(ctx, color, 2);
      poly(ctx, e.x, e.y, e.r * 0.3, 3, e.rot * 2);
      glowStroke(ctx, '#ffffff', 2);
      break;
  }
  if ((e.def.boss || e.type === 'tank') && e.hp < e.maxHp) {
    const w = e.r * 2;
    const y = e.y - e.r - 12;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = e.color;
    ctx.fillRect(e.x - w / 2, y, w, 3);
    ctx.globalAlpha = 1;
    ctx.fillRect(e.x - w / 2, y, w * (e.hp / e.maxHp), 3);
  }
}
