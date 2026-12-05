import { TAU, rand, clamp, dist2, angleTo, poly, glowStroke } from './utils.js';
import { Particles } from './particles.js';
import { ENEMY_TYPES, spawnEnemy, updateEnemy, drawEnemy } from './enemies.js';
import { BASE_STATS, rollUpgrades } from './upgrades.js';
import { buildWave, spawnInterval, isBossWave } from './waves.js';
import { safeGet, safeSet } from './audio.js';
import { STICK_RADIUS } from './input.js';

const PLAYER_COLOR = '#3df5ff';
const GEM_COLOR = '#5dff9d';
const SPAWN_WARN = 0.75;
const COMBO_WINDOW = 2.5;

export class Game {
  constructor(canvas, input, sfx, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.sfx = sfx;
    this.ui = ui;
    this.particles = new Particles();
    this.state = 'title'; // title | playing | upgrade | paused | over
    this.highScore = Number(safeGet('nd-high')) || 0;
    this.autofire = safeGet('nd-autofire') === '1';
    this.shake = 0;
    this.slowmo = 0;
    this.time = 0;
    this.stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.15, 1) }));
    this.resize();
    addEventListener('resize', () => this.resize());
    this.reset();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.player) {
      this.player.x = clamp(this.player.x, 0, this.w);
      this.player.y = clamp(this.player.y, 0, this.h);
    }
  }

  reset() {
    this.player = {
      x: this.w / 2, y: this.h / 2, vx: 0, vy: 0, r: 12,
      angle: -Math.PI / 2, hp: 5, maxHp: 5,
      invuln: 0, fireCd: 0, dashCd: 0, dashTime: 0, droneAngle: 0,
      stats: { ...BASE_STATS },
    };
    this.enemies = [];
    this.newEnemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.gems = [];
    this.spawns = [];
    this.queue = [];
    this.spawnTimer = 0;
    this.clearTimer = -1;
    this.wave = 0;
    this.score = 0;
    this.kills = 0;
    this.comboCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.taken = {};
    this.particles.clear();
  }

  // ---------------------------------------------------------------- flow

  start() {
    this.sfx.unlock();
    this.reset();
    this.state = 'playing';
    this.ui.hideAll();
    this.nextWave();
  }

  nextWave() {
    this.wave += 1;
    this.queue = buildWave(this.wave);
    this.spawnTimer = 0.9;
    this.clearTimer = -1;
    this.ui.banner(`Wave ${this.wave}`, isBossWave(this.wave) ? '⚠ Boss incoming' : '');
    this.sfx.wave();
  }

  openUpgrades() {
    this.state = 'upgrade';
    this.choices = rollUpgrades(this.taken, this.player, 3);
    this.ui.showUpgrades(this.choices, this.wave, (i) => this.pickUpgrade(i));
    this.upgradeIndex = Math.floor(this.choices.length / 2);
    this.ui.highlightCard(this.upgradeIndex);
  }

  selectUpgrade(delta) {
    const n = this.choices.length;
    this.upgradeIndex = (this.upgradeIndex + delta + n) % n;
    this.ui.highlightCard(this.upgradeIndex);
  }

  pickUpgrade(i) {
    const u = this.choices && this.choices[i];
    if (!u || this.state !== 'upgrade') return;
    u.apply(this.player.stats, this.player);
    this.taken[u.id] = (this.taken[u.id] || 0) + 1;
    this.sfx.upgrade();
    this.ui.hideUpgrades();
    this.particles.ring(this.player.x, this.player.y, PLAYER_COLOR, 160, 0.6, 4);
    this.state = 'playing';
    this.nextWave();
  }

  setPaused(paused) {
    if (paused && this.state === 'playing') {
      this.state = 'paused';
      this.ui.showPause(true);
    } else if (!paused && this.state === 'paused') {
      this.state = 'playing';
      this.ui.showPause(false);
    }
  }

  toggleAutofire() {
    this.autofire = !this.autofire;
    safeSet('nd-autofire', this.autofire ? '1' : '0');
    return this.autofire;
  }

  gameOver() {
    const p = this.player;
    this.state = 'over';
    this.particles.burst(p.x, p.y, PLAYER_COLOR, 120, 520, 1.4, 3);
    this.particles.burst(p.x, p.y, '#ffffff', 50, 300, 1, 2);
    this.particles.ring(p.x, p.y, PLAYER_COLOR, 320, 0.9, 6);
    this.shake = 30;
    this.sfx.explode(true);
    this.sfx.gameOver();
    const isNew = this.score > this.highScore;
    if (isNew) {
      this.highScore = this.score;
      safeSet('nd-high', String(this.score));
    }
    setTimeout(() => {
      this.ui.showGameOver({ score: this.score, wave: this.wave, kills: this.kills, best: this.highScore, isNew });
    }, 900);
  }

  // ---------------------------------------------------------------- helpers used by enemies

  fireEnemyBullet(x, y, angle, speed, color) {
    this.enemyBullets.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 5, color, dead: false });
    this.sfx.enemyShoot();
  }

  layMine(x, y) {
    this.newEnemies.push(spawnEnemy('mine', x, y, this.wave));
    this.particles.ring(x, y, ENEMY_TYPES.mine.color, 30, 0.3, 2);
  }

  detonateMine(e) {
    e.dead = true;
    const n = 8;
    for (let i = 0; i < n; i++) this.fireEnemyBullet(e.x, e.y, e.rot + (i / n) * TAU, 210, e.color);
    this.particles.burst(e.x, e.y, e.color, 18, 260, 0.5);
    this.particles.ring(e.x, e.y, e.color, 70, 0.35, 3);
    this.sfx.explode(false);
  }

  queueSpawn(type, x, y) {
    this.spawns.push({
      type,
      x: clamp(x, 30, this.w - 30),
      y: clamp(y, 30, this.h - 30),
      t: SPAWN_WARN,
    });
  }

  findSpawnPoint() {
    const p = this.player;
    const minD = Math.min(this.w, this.h) * 0.35;
    for (let i = 0; i < 20; i++) {
      const x = rand(40, this.w - 40);
      const y = rand(40, this.h - 40);
      if ((x - p.x) ** 2 + (y - p.y) ** 2 > minD * minD) return { x, y };
    }
    // fall back to the corner furthest from the player
    return { x: p.x < this.w / 2 ? this.w - 40 : 40, y: p.y < this.h / 2 ? this.h - 40 : 40 };
  }

  // ---------------------------------------------------------------- update

  update(rawDt) {
    const inp = this.input;
    this.time += rawDt;
    inp.pollGamepad();

    if (inp.wasPressed('KeyM')) this.ui.setMuted(this.sfx.toggle());
    if (inp.wasPressed('KeyF')) this.ui.setAutofire(this.toggleAutofire());

    switch (this.state) {
      case 'title':
      case 'over':
        if (inp.wasPressed('Enter', 'Pad0', 'Pad9') && (this.state === 'title' || this.ui.gameOverVisible())) this.start();
        break;
      case 'playing':
        if (inp.wasPressed('Escape', 'KeyP', 'Pad9')) this.setPaused(true);
        break;
      case 'paused':
        if (inp.wasPressed('Escape', 'KeyP', 'Enter', 'Pad9', 'Pad0')) this.setPaused(false);
        break;
      case 'upgrade':
        ['Digit1', 'Digit2', 'Digit3'].forEach((k, i) => { if (inp.wasPressed(k)) this.pickUpgrade(i); });
        if (this.state !== 'upgrade') break;
        if (inp.wasPressed('ArrowLeft', 'KeyA', 'Pad14')) this.selectUpgrade(-1);
        if (inp.wasPressed('ArrowRight', 'KeyD', 'Pad15')) this.selectUpgrade(1);
        if (inp.wasPressed('Enter', 'Pad0')) this.pickUpgrade(this.upgradeIndex);
        break;
    }

    let dt = rawDt;
    if (this.slowmo > 0) {
      this.slowmo -= rawDt;
      dt *= 0.25;
    }

    if (this.state === 'playing') this.step(dt);
    else if (this.state !== 'paused') this.particles.update(dt);

    this.shake = Math.max(0, this.shake - rawDt * 45);
    this.ui.updateHud(this);
    inp.endFrame();
  }

  step(dt) {
    const p = this.player;
    const s = p.stats;
    const inp = this.input;

    // --- movement & dash
    const mv = inp.moveVector();
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      this.particles.burst(p.x, p.y, PLAYER_COLOR, 3, 60, 0.35, 2);
    } else {
      const k = 1 - Math.exp(-dt * 14);
      p.vx += (mv.x * s.speed - p.vx) * k;
      p.vy += (mv.y * s.speed - p.vy) * k;
    }

    p.dashCd = Math.max(0, p.dashCd - dt);
    if ((inp.wasPressed('Space', 'ShiftLeft', 'ShiftRight', 'Pad0', 'Pad4') || inp.dashTap) && p.dashCd <= 0) {
      let dx = mv.x;
      let dy = mv.y;
      if (!dx && !dy) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
      const len = Math.hypot(dx, dy);
      p.vx = (dx / len) * s.speed * 3.6;
      p.vy = (dy / len) * s.speed * 3.6;
      p.dashTime = 0.16;
      p.dashCd = s.dashCooldown;
      this.sfx.dash();
      if (s.dashNova) this.nova(p.x, p.y);
    }

    p.x = clamp(p.x + p.vx * dt, p.r, this.w - p.r);
    p.y = clamp(p.y + p.vy * dt, p.r, this.h - p.r);
    p.invuln = Math.max(0, p.invuln - dt);

    // --- aim & fire
    let firing;
    if (inp.usingPad) {
      const aim = inp.padAim();
      if (aim !== null) p.angle = aim;
      else if (mv.x || mv.y) p.angle = Math.atan2(mv.y, mv.x);
      firing = aim !== null || (inp.pad && inp.pad.fire) || this.autofire;
    } else if (inp.usingTouch) {
      const target = this.nearestEnemy(p, s.range);
      if (target) p.angle = angleTo(p, target);
      firing = !!target;
    } else {
      p.angle = Math.atan2(inp.mouse.y - p.y, inp.mouse.x - p.x);
      firing = inp.mouse.down || this.autofire;
    }
    p.fireCd -= dt;
    if (firing && p.fireCd <= 0) {
      this.fire();
      p.fireCd = 1 / s.fireRate;
    }

    // --- player bullets
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.y < -20 || b.x > this.w + 20 || b.y > this.h + 20) b.dead = true;
    }

    // --- spawning
    if (this.queue.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = spawnInterval(this.wave);
        const type = this.queue.shift();
        const pt = this.findSpawnPoint();
        this.queueSpawn(type, pt.x, pt.y);
      }
    }
    for (const sp of this.spawns) {
      sp.t -= dt;
      if (sp.t <= 0) {
        this.newEnemies.push(spawnEnemy(sp.type, sp.x, sp.y, this.wave));
        this.particles.burst(sp.x, sp.y, ENEMY_TYPES[sp.type].color, 14, 200, 0.4);
        if (ENEMY_TYPES[sp.type].boss) {
          this.shake = 18;
          this.sfx.explode(true);
        }
      }
    }
    this.spawns = this.spawns.filter((sp) => sp.t > 0);

    // --- enemies
    for (const e of this.enemies) updateEnemy(e, dt, this);
    this.separateEnemies();

    // bullets → enemies
    for (const b of this.bullets) {
      if (b.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || b.hit.has(e)) continue;
        const rr = e.r + 4;
        if (dist2(b, e) < rr * rr) {
          b.hit.add(e);
          this.damage(e, b.dmg, Math.atan2(b.vy, b.vx));
          if (b.pierce-- <= 0) { b.dead = true; break; }
        }
      }
    }

    // drones → enemies
    p.droneAngle += dt * 3.4;
    for (let i = 0; i < s.drones; i++) {
      const d = this.dronePos(i);
      for (const e of this.enemies) {
        if (e.dead || e.droneCd > 0) continue;
        const rr = e.r + 8;
        if (dist2(d, e) < rr * rr) {
          e.droneCd = 0.25;
          this.damage(e, s.damage * 1.5, angleTo(p, e));
        }
      }
    }

    // enemy bullets
    for (const b of this.enemyBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -30 || b.y < -30 || b.x > this.w + 30 || b.y > this.h + 30) b.dead = true;
    }

    // hazards → player
    if (p.invuln <= 0 && p.dashTime <= 0) {
      let hurt = false;
      for (const e of this.enemies) {
        const rr = e.r + p.r * 0.75;
        if (!e.dead && dist2(e, p) < rr * rr) { hurt = true; break; }
      }
      if (!hurt) {
        for (const b of this.enemyBullets) {
          const rr = b.r + p.r * 0.6;
          if (!b.dead && dist2(b, p) < rr * rr) { b.dead = true; hurt = true; break; }
        }
      }
      if (hurt) this.hurtPlayer();
      if (this.state !== 'playing') return;
    }

    // --- gems
    const clearing = !this.queue.length && !this.spawns.length && !this.enemies.length;
    for (const g of this.gems) {
      g.life -= dt;
      const d2 = dist2(g, p);
      if (clearing || d2 < s.magnet * s.magnet) {
        const a = angleTo(g, p);
        const pull = clearing ? 900 : 650;
        g.vx += Math.cos(a) * pull * dt * 4;
        g.vy += Math.sin(a) * pull * dt * 4;
      }
      const drag = Math.exp(-dt * 4);
      g.vx *= drag;
      g.vy *= drag;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      if (d2 < (p.r + 8) ** 2) {
        g.dead = true;
        const pts = g.value * this.combo;
        this.score += pts;
        this.sfx.pickup();
      } else if (g.life <= 0) {
        g.dead = true;
      }
    }

    // --- combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.comboCount = 0; this.combo = 1; }
    }

    // --- cleanup
    this.bullets = this.bullets.filter((b) => !b.dead);
    this.enemyBullets = this.enemyBullets.filter((b) => !b.dead);
    this.gems = this.gems.filter((g) => !g.dead);
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.newEnemies.length) {
      this.enemies.push(...this.newEnemies);
      this.newEnemies = [];
    }
    this.particles.update(dt);

    // --- wave clear
    if (!this.queue.length && !this.spawns.length && !this.enemies.length) {
      if (this.clearTimer < 0) {
        this.clearTimer = 1.1;
        this.enemyBullets = [];
        this.ui.banner('Wave clear', `+${this.wave * 50} bonus`);
        this.score += this.wave * 50;
      }
      this.clearTimer -= dt;
      if (this.clearTimer <= 0 && !this.gems.length) this.openUpgrades();
      else if (this.clearTimer < -2) this.openUpgrades();
    }
  }

  fire() {
    const p = this.player;
    const s = p.stats;
    for (let i = 0; i < s.shots; i++) {
      const a = p.angle + (i - (s.shots - 1) / 2) * s.spread + rand(-0.02, 0.02);
      this.bullets.push({
        x: p.x + Math.cos(a) * 14,
        y: p.y + Math.sin(a) * 14,
        vx: Math.cos(a) * s.bulletSpeed,
        vy: Math.sin(a) * s.bulletSpeed,
        life: s.range / s.bulletSpeed,
        dmg: s.damage,
        pierce: s.pierce,
        hit: new Set(),
        dead: false,
      });
    }
    this.particles.spray(p.x + Math.cos(p.angle) * 16, p.y + Math.sin(p.angle) * 16, p.angle, 0.4, PLAYER_COLOR, 2, 220, 0.15);
    p.vx -= Math.cos(p.angle) * 12;
    p.vy -= Math.sin(p.angle) * 12;
    this.sfx.shoot();
  }

  dronePos(i) {
    const p = this.player;
    const a = p.droneAngle + (i / p.stats.drones) * TAU;
    return { x: p.x + Math.cos(a) * 54, y: p.y + Math.sin(a) * 54 };
  }

  nearestEnemy(from, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const e of this.enemies) {
      const d = dist2(from, e);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  separateEnemies() {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          const wa = a.def.boss ? 0 : 1;
          const wb = b.def.boss ? 0 : 1;
          a.x -= nx * push * wa;
          a.y -= ny * push * wa;
          b.x += nx * push * wb;
          b.y += ny * push * wb;
        }
      }
    }
  }

  damage(e, amount, angle) {
    e.hp -= amount;
    e.flash = 0.07;
    if (!e.def.boss) {
      e.vx += Math.cos(angle) * 90;
      e.vy += Math.sin(angle) * 90;
    }
    this.particles.spray(e.x, e.y, angle + Math.PI, 0.9, e.color, 4, 240, 0.25);
    this.sfx.hit();
    if (e.hp <= 0 && !e.dead) this.kill(e);
  }

  kill(e) {
    const def = e.def;
    e.dead = true;
    this.kills += 1;
    this.comboCount += 1;
    this.combo = Math.min(8, 1 + Math.floor(this.comboCount / 6));
    this.comboTimer = COMBO_WINDOW;

    const pts = def.score * this.combo;
    this.score += pts;
    this.particles.text(e.x, e.y - e.r, `+${pts}`, e.color, def.boss ? 26 : 13);

    this.particles.burst(e.x, e.y, e.color, Math.round(e.r * 1.6), e.r * 18, 0.8, 2.5);
    this.particles.burst(e.x, e.y, '#ffffff', Math.round(e.r * 0.5), e.r * 10, 0.4, 2);
    this.particles.ring(e.x, e.y, e.color, e.r * 4, 0.45, 3);
    this.shake = Math.min(28, this.shake + e.r * 0.3);
    this.sfx.explode(e.r > 18);

    const gemCount = def.boss ? 30 : Math.max(1, Math.round(def.score / 12));
    for (let i = 0; i < gemCount; i++) {
      const a = rand(0, TAU);
      const sp = rand(40, def.boss ? 380 : 160);
      this.gems.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, value: 5, life: 9, rot: rand(0, TAU), dead: false });
    }

    if (def.splits) {
      for (let i = 0; i < def.splits; i++) {
        const a = (i / def.splits) * TAU + rand(-0.3, 0.3);
        const m = spawnEnemy('mini', e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 12, this.wave);
        m.vx = Math.cos(a) * 260;
        m.vy = Math.sin(a) * 260;
        this.newEnemies.push(m);
      }
    }

    if (def.boss) {
      this.slowmo = 0.9;
      this.shake = 40;
      this.particles.ring(e.x, e.y, '#ffffff', 600, 1.2, 8);
      this.ui.banner('Boss destroyed', `+${pts}`);
    } else if (e.r > 15) {
      this.slowmo = Math.max(this.slowmo, 0.06);
    }
  }

  nova(x, y) {
    const R = 150;
    const s = this.player.stats;
    this.particles.ring(x, y, PLAYER_COLOR, R, 0.4, 5);
    this.particles.burst(x, y, PLAYER_COLOR, 30, 500, 0.4, 2);
    for (const e of this.enemies) {
      if (!e.dead && dist2(e, { x, y }) < (R + e.r) ** 2) this.damage(e, s.damage * 3, angleTo({ x, y }, e));
    }
    this.enemyBullets = this.enemyBullets.filter((b) => dist2(b, { x, y }) > R * R);
  }

  hurtPlayer() {
    const p = this.player;
    p.hp -= 1;
    p.invuln = 1.4;
    this.comboCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shake = 22;
    this.sfx.hurt();
    this.ui.flashDamage();
    this.particles.burst(p.x, p.y, '#ff3d7f', 40, 380, 0.7, 2.5);
    this.particles.ring(p.x, p.y, '#ff3d7f', 220, 0.5, 4);
    // give the player breathing room
    this.enemyBullets = this.enemyBullets.filter((b) => dist2(b, p) > 220 * 220);
    for (const e of this.enemies) {
      if (e.def.boss) continue;
      const d2 = dist2(e, p);
      if (d2 < 160 * 160) {
        const a = angleTo(p, e);
        e.vx = Math.cos(a) * 520;
        e.vy = Math.sin(a) * 520;
      }
    }
    if (p.hp <= 0) this.gameOver();
  }

  // ---------------------------------------------------------------- render

  render() {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#05060f';
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.save();
    if (this.shake > 0) ctx.translate(rand(-1, 1) * this.shake * 0.5, rand(-1, 1) * this.shake * 0.5);

    this.drawBackground(ctx);
    ctx.globalCompositeOperation = 'lighter';

    const live = this.state !== 'title';
    if (live) {
      this.drawGems(ctx);
      this.drawSpawns(ctx);
      for (const e of this.enemies) drawEnemy(ctx, e);
      this.drawBullets(ctx);
      if (this.state !== 'over') this.drawPlayer(ctx);
    }
    this.particles.draw(ctx);

    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    if (this.state === 'playing') this.drawStick(ctx);
  }

  drawBackground(ctx) {
    const p = this.player;
    const ox = (p.x - this.w / 2) * 0.04;
    const oy = (p.y - this.h / 2) * 0.04;
    const drift = this.time * 8;

    // starfield
    ctx.fillStyle = '#9fb4ff';
    for (const s of this.stars) {
      const x = (((s.x * this.w - ox * s.z * 4 + drift * s.z) % this.w) + this.w) % this.w;
      const y = (((s.y * this.h - oy * s.z * 4) % this.h) + this.h) % this.h;
      ctx.globalAlpha = s.z * 0.6;
      ctx.fillRect(x, y, s.z * 1.6, s.z * 1.6);
    }

    // grid
    const gap = 56;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(90, 120, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ((-ox % gap) + gap) % gap; x < this.w; x += gap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.h);
    }
    for (let y = ((-oy % gap) + gap) % gap; y < this.h; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.w, y);
    }
    ctx.stroke();

    // arena frame
    ctx.strokeStyle = 'rgba(61, 245, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, this.w - 8, this.h - 8);
  }

  drawGems(ctx) {
    for (const g of this.gems) {
      g.rot += 0.08;
      ctx.globalAlpha = g.life < 2 ? (Math.sin(g.life * 20) > 0 ? 1 : 0.3) : 1;
      poly(ctx, g.x, g.y, 4, 4, g.rot);
      glowStroke(ctx, GEM_COLOR, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  drawSpawns(ctx) {
    for (const sp of this.spawns) {
      const k = sp.t / SPAWN_WARN;
      const def = ENEMY_TYPES[sp.type];
      ctx.globalAlpha = 0.4 + 0.6 * (1 - k);
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, def.r + k * 40, 0, TAU);
      glowStroke(ctx, def.color, 1.5);
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  drawBullets(ctx) {
    ctx.lineCap = 'round';
    for (const b of this.bullets) {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      glowStroke(ctx, PLAYER_COLOR, 2.5);
    }
    for (const b of this.enemyBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      glowStroke(ctx, b.color, 2);
    }
  }

  drawPlayer(ctx) {
    const p = this.player;
    if (p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0) return;
    const a = p.angle;
    const pt = (ang, r) => [p.x + Math.cos(a + ang) * r, p.y + Math.sin(a + ang) * r];

    ctx.beginPath();
    ctx.moveTo(...pt(0, 18));
    ctx.lineTo(...pt(2.45, 14));
    ctx.lineTo(...pt(Math.PI, 6));
    ctx.lineTo(...pt(-2.45, 14));
    ctx.closePath();
    glowStroke(ctx, PLAYER_COLOR, 2.2);

    // engine flame
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 30) {
      const ma = Math.atan2(p.vy, p.vx) + Math.PI;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(ma) * (8 + speed * 0.04 + rand(0, 6)), p.y + Math.sin(ma) * (8 + speed * 0.04 + rand(0, 6)));
      glowStroke(ctx, '#ff5ec8', 2);
    }

    // dash ready ring
    const s = p.stats;
    const ready = 1 - p.dashCd / s.dashCooldown;
    ctx.globalAlpha = ready >= 1 ? 0.35 : 0.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
    ctx.strokeStyle = PLAYER_COLOR;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // magnet radius hint
    ctx.globalAlpha = 0.05;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s.magnet, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;

    for (let i = 0; i < s.drones; i++) {
      const d = this.dronePos(i);
      poly(ctx, d.x, d.y, 6, 3, p.droneAngle * 3);
      glowStroke(ctx, '#ff5ec8', 1.8);
    }
  }

  drawStick(ctx) {
    const st = this.input.stick;
    if (st.id === null) return;
    ctx.strokeStyle = 'rgba(61,245,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(st.ox, st.oy, STICK_RADIUS, 0, TAU);
    ctx.stroke();
    const dx = st.x - st.ox;
    const dy = st.y - st.oy;
    const len = Math.min(STICK_RADIUS, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    ctx.fillStyle = 'rgba(61,245,255,0.4)';
    ctx.beginPath();
    ctx.arc(st.ox + Math.cos(a) * len, st.oy + Math.sin(a) * len, 20, 0, TAU);
    ctx.fill();
  }
}
