import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWave, waveBudget, isBossWave, spawnInterval } from '../src/waves.js';
import { ENEMY_TYPES } from '../src/enemies.js';
import { BASE_STATS, UPGRADES, eligibleUpgrades, rollUpgrades } from '../src/upgrades.js';

const makePlayer = () => ({ hp: 5, maxHp: 5, stats: { ...BASE_STATS } });

test('waves only use enemies unlocked by that wave', () => {
  for (let w = 1; w <= 30; w++) {
    for (const type of buildWave(w)) {
      if (type === 'boss') continue;
      assert.ok(ENEMY_TYPES[type].minWave <= w, `${type} appeared in wave ${w}`);
    }
  }
});

test('wave 1 is only chasers', () => {
  assert.ok(buildWave(1).every((t) => t === 'chaser'));
});

test('boss waves lead with exactly one boss', () => {
  for (const w of [5, 10, 15]) {
    const list = buildWave(w);
    assert.equal(isBossWave(w), true);
    assert.equal(list[0], 'boss');
    assert.equal(list.filter((t) => t === 'boss').length, 1);
  }
  assert.ok(!buildWave(4).includes('boss'));
});

test('wave cost spends the whole budget', () => {
  for (let w = 1; w <= 12; w++) {
    if (isBossWave(w)) continue;
    const cost = buildWave(w).reduce((sum, t) => sum + ENEMY_TYPES[t].cost, 0);
    assert.ok(cost >= waveBudget(w), `wave ${w} cost ${cost} < budget`);
  }
});

test('difficulty ramps up', () => {
  assert.ok(waveBudget(10) > waveBudget(1));
  assert.ok(spawnInterval(10) < spawnInterval(1));
  assert.ok(spawnInterval(100) >= 0.18);
});

test('upgrade ids are unique', () => {
  const ids = UPGRADES.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('rollUpgrades returns distinct eligible choices', () => {
  const choices = rollUpgrades({}, makePlayer(), 3);
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices.map((c) => c.id)).size, 3);
});

test('capped upgrades disappear once maxed', () => {
  const taken = { multi: 5, nova: 1 };
  const ids = eligibleUpgrades(taken, makePlayer()).map((u) => u.id);
  assert.ok(!ids.includes('multi'));
  assert.ok(!ids.includes('nova'));
});

test('repair only offered when damaged', () => {
  const p = makePlayer();
  assert.ok(!eligibleUpgrades({}, p).some((u) => u.id === 'repair'));
  p.hp = 2;
  assert.ok(eligibleUpgrades({}, p).some((u) => u.id === 'repair'));
});

test('upgrades mutate stats, not the frozen base', () => {
  const p = makePlayer();
  for (const u of UPGRADES) u.apply(p.stats, p);
  assert.equal(BASE_STATS.shots, 1);
  assert.equal(p.stats.shots, 2);
  assert.equal(p.maxHp, 6);
});
