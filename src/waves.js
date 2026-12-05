import { ENEMY_TYPES } from './enemies.js';
import { shuffle } from './utils.js';

export const BOSS_EVERY = 5;

export const isBossWave = (wave) => wave % BOSS_EVERY === 0;

/** Points available to "buy" enemies for a wave. */
export const waveBudget = (wave) => 5 + wave * 3.2;

/** Seconds between spawns – waves get denser over time. */
export const spawnInterval = (wave) => Math.max(0.18, 0.9 - wave * 0.05);

/**
 * Build the ordered spawn list for a wave by spending its budget on
 * enemy types unlocked at that wave. Boss waves lead with the boss and
 * get half the usual escort budget.
 */
export function buildWave(wave, rng = Math.random) {
  const pool = Object.entries(ENEMY_TYPES).filter(([, t]) => t.cost > 0 && t.minWave <= wave);
  let budget = waveBudget(wave);
  if (isBossWave(wave)) budget *= 0.5;

  const list = [];
  while (budget > 0) {
    const [type, def] = pool[Math.floor(rng() * pool.length)];
    list.push(type);
    budget -= def.cost;
  }
  const ordered = shuffle(list);
  if (isBossWave(wave)) ordered.unshift('boss');
  return ordered;
}
