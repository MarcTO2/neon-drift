import { shuffle } from './utils.js';

export const BASE_STATS = Object.freeze({
  fireRate: 6,        // shots per second
  damage: 1,
  shots: 1,
  spread: 0.16,       // radians between projectiles
  bulletSpeed: 640,
  range: 560,         // px a bullet travels
  pierce: 0,
  speed: 270,
  magnet: 90,
  dashCooldown: 1.5,
  drones: 0,
  dashNova: false,
});

/**
 * Roguelike upgrade pool. `max` caps how often an upgrade can be taken,
 * `cond` hides it when it would be useless.
 */
export const UPGRADES = [
  { id: 'rapid',    tag: 'offense', icon: '»', name: 'Overclock',     desc: '+22% fire rate',                         apply: (s) => { s.fireRate *= 1.22; } },
  { id: 'multi',    tag: 'offense', icon: '⋔', name: 'Split Shot',    desc: '+1 projectile per shot',                 max: 5, apply: (s) => { s.shots += 1; } },
  { id: 'dmg',      tag: 'offense', icon: '◆', name: 'Heavy Rounds',  desc: '+35% damage',                            apply: (s) => { s.damage *= 1.35; } },
  { id: 'pierce',   tag: 'offense', icon: '➶', name: 'Phase Rounds',  desc: 'Bullets pierce +1 enemy',                max: 4, apply: (s) => { s.pierce += 1; } },
  { id: 'rail',     tag: 'offense', icon: '═', name: 'Rail Coils',    desc: '+25% bullet speed and range',            max: 4, apply: (s) => { s.bulletSpeed *= 1.25; s.range *= 1.25; } },
  { id: 'drone',    tag: 'offense', icon: '◎', name: 'Orbital Drone', desc: '+1 drone that shreds nearby enemies',    max: 4, apply: (s) => { s.drones += 1; } },
  { id: 'nova',     tag: 'utility', icon: '✺', name: 'Dash Nova',     desc: 'Dashing releases a damaging shockwave',  max: 1, apply: (s) => { s.dashNova = true; } },
  { id: 'blink',    tag: 'utility', icon: '⇢', name: 'Blink Drive',   desc: '-25% dash cooldown',                     max: 4, apply: (s) => { s.dashCooldown *= 0.75; } },
  { id: 'thrust',   tag: 'utility', icon: '⇡', name: 'Thrusters',     desc: '+12% move speed',                        max: 5, apply: (s) => { s.speed *= 1.12; } },
  { id: 'magnet',   tag: 'utility', icon: '∪', name: 'Tractor Beam',  desc: '+60% shard pickup radius',               max: 4, apply: (s) => { s.magnet *= 1.6; } },
  { id: 'hull',     tag: 'defense', icon: '⬢', name: 'Hull Plating',  desc: '+1 max hull and full repair',            max: 5, apply: (s, p) => { p.maxHp += 1; p.hp = p.maxHp; } },
  { id: 'repair',   tag: 'defense', icon: '+', name: 'Nanobots',      desc: 'Repair 2 hull',                          cond: (p) => p.hp < p.maxHp, apply: (s, p) => { p.hp = Math.min(p.maxHp, p.hp + 2); } },
];

export function eligibleUpgrades(taken, player) {
  return UPGRADES.filter((u) => (u.max === undefined || (taken[u.id] || 0) < u.max) && (!u.cond || u.cond(player)));
}

export function rollUpgrades(taken, player, n = 3) {
  return shuffle(eligibleUpgrades(taken, player)).slice(0, n);
}
