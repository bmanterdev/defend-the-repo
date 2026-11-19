// Game state, event bus, wave spawner and the fixed-step update. Pure logic, no DOM —
// the same code runs in the browser and in tools/simulate.mjs.
import { ECONOMY, WAVES, ENEMIES } from './config.js';
import { buildPath } from './map.js';
import { spawnEnemy, updateEnemies } from './enemies.js';
import { updateTowers, updateProjectiles } from './towers.js';
import { emit } from './events.js';

export { on, emit } from './events.js';

export function createGame() {
  const game = { listeners: {} };
  resetGame(game);
  return game;
}

// Resets in place so event listeners (audio, effects, HUD) survive a restart.
export function resetGame(game) {
  Object.assign(game, {
    time: 0,
    status: 'ready',          // ready | playing | won | lost
    credits: ECONOMY.startCredits,
    hp: ECONOMY.baseHp,
    maxHp: ECONOMY.baseHp,
    wave: 0,                  // number of waves started
    waveActive: false,
    waveTime: 0,
    spawnQueue: [],
    enemies: [],
    towers: [],
    projectiles: [],
    occupied: new Map(),
    path: game.path || buildPath(),
    nextId: 1,
    stats: { kills: 0, leaks: 0, spent: 0 },
  });
  emit(game, 'reset');
  return game;
}

export function canStartWave(game) {
  return !game.waveActive && game.wave < WAVES.length && (game.status === 'ready' || game.status === 'playing');
}

export function startWave(game) {
  if (!canStartWave(game)) return false;
  const def = WAVES[game.wave];
  game.wave += 1;
  game.status = 'playing';
  game.waveActive = true;
  game.waveTime = 0;
  game.spawnQueue = [];
  for (const g of def.groups) {
    for (let i = 0; i < g.count; i++) {
      game.spawnQueue.push({ at: (g.delay || 0) + i * g.gap, enemy: g.enemy });
    }
  }
  game.spawnQueue.sort((a, b) => a.at - b.at);
  emit(game, 'waveStart', { wave: game.wave, def });
  return true;
}

// Enemies that the next wave will contain, for the HUD "incoming" preview.
export function nextWavePreview(game) {
  const def = WAVES[game.waveActive ? game.wave - 1 : game.wave];
  if (!def) return null;
  const counts = {};
  for (const g of def.groups) counts[g.enemy] = (counts[g.enemy] || 0) + g.count;
  return { def, counts };
}

export function update(game, dt) {
  if (game.status !== 'playing') return;
  game.time += dt;

  if (game.waveActive) {
    game.waveTime += dt;
    const hpMult = WAVES[game.wave - 1].hpMult;
    while (game.spawnQueue.length && game.spawnQueue[0].at <= game.waveTime) {
      const s = game.spawnQueue.shift();
      spawnEnemy(game, s.enemy, { hpMult: ENEMIES[s.enemy].noScale ? 1 : hpMult });
    }
  }

  updateTowers(game, dt);
  updateEnemies(game, dt);
  updateProjectiles(game, dt);
  if (game.status !== 'playing') return;

  if (game.waveActive && !game.spawnQueue.length && !game.enemies.length) {
    game.waveActive = false;
    const bonus = WAVES[game.wave - 1].bonus;
    game.credits += bonus;
    emit(game, 'waveCleared', { wave: game.wave, bonus });
    if (game.wave >= WAVES.length) {
      game.status = 'won';
      emit(game, 'gameOver', { won: true });
    }
  }
}
