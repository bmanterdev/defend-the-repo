import { ECONOMY } from './config.js';
import { SCENARIOS, scenarioById } from './scenarios.js';
import { buildMap } from './map.js';
import { emit } from './events.js';
import { record, updateExposures } from './enemies.js';
import { spawnTraffic, updateTraffic, updateAdvisory } from './traffic.js';
export { on, emit } from './events.js';

export function seededRandom(seed) {
  let value = seed >>> 0;
  return () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function createGame(options = {}) {
  return resetGame({ listeners: {} }, options);
}

export function resetGame(game, options = {}) {
  const scenario = scenarioById(options.scenarioId || game.scenario?.id || SCENARIOS[0].id);
  const seed = options.seed ?? game.seed ?? 42;
  const sandbox = options.sandbox ?? game.sandbox ?? false;
  const intensity = options.intensity ?? game.intensity ?? 1;
  const allArsenal = options.allArsenal ?? game.allArsenal ?? false;
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('seed must be an unsigned 32-bit integer');
  if (![1, 1.5].includes(intensity)) throw new RangeError('intensity must be 1 or 1.5');
  Object.assign(game, {
    scenario: sandbox && allArsenal ? { ...scenario, arsenal: SCENARIOS.at(-1).arsenal } : scenario,
    seed, sandbox, intensity, allArsenal, random: seededRandom(seed), map: buildMap(),
    status: 'ready', time: 0, wave: 0, waveActive: false, waveTime: 0,
    credits: scenario.credits + (sandbox ? 150 : 0), hp: ECONOMY.baseHp, maxHp: ECONOMY.baseHp,
    units: [], towers: [], occupied: new Map(), spawnQueue: [], history: [],
    exposures: new Map(), rewarded: new Set(), nextId: 1, nextRelease: 1,
    debt: false, debtTimer: 0, updatePending: false,
    stats: { delivered: 0, stopped: 0, rejected: 0, incidents: 0, spent: 0 },
  });
  emit(game, 'reset');
  return game;
}

export function canStartWave(game) {
  return !game.waveActive && game.wave < game.scenario.waves.length && ['ready', 'playing'].includes(game.status);
}

export function startWave(game) {
  if (!canStartWave(game)) return false;
  const def = game.scenario.waves[game.wave++];
  game.status = 'playing';
  game.waveActive = true;
  game.waveTime = 0;
  if (game.scenario.advisory && game.wave === 2) {
    game.debt = true;
    record(game, 'advisory', null, 'newAdvisory');
  }
  game.spawnQueue = def.threats.map((threat, i) => {
    const attackOnly = ['direct', 'impostor', 'cloud', 'unapproved'].includes(threat);
    const route = ['direct', 'impostor', 'unapproved'].includes(threat) ? threat : def.routes[i % def.routes.length];
    return { at: i * 4 / game.intensity, spec: { threat, route, releaseValue: !attackOnly, manualOnly: def.manual?.includes(i) || false } };
  });
  emit(game, 'waveStart', { wave: game.wave, def });
  return true;
}

export function nextWavePreview(game) {
  const def = game.scenario.waves[game.waveActive ? game.wave - 1 : game.wave];
  return def || null;
}

function finish(game, won) {
  game.status = won ? 'won' : 'lost';
  record(game, won ? 'victory' : 'defeat', null, game.hp <= 0 ? 'integrityLost' : won ? 'quotaMet' : 'quotaMissed');
  emit(game, 'gameOver', { won });
}

export function update(game, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt must be finite and non-negative');
  if (game.status !== 'playing') return;
  // Bound substeps so gate timers and credentials behave identically at different UI speeds.
  let remaining = dt;
  while (remaining > 1e-9 && game.status === 'playing') {
    const step = Math.min(remaining, 1 / 30);
    remaining -= step;
    game.time += step;
    if (!game.waveActive) continue;
    game.waveTime += step;
    while (game.spawnQueue.length && game.spawnQueue[0].at <= game.waveTime) {
      spawnTraffic(game, game.spawnQueue.shift().spec);
    }
    updateTraffic(game, step);
    updateExposures(game, step);
    updateAdvisory(game, step);
    if (game.hp <= 0) { finish(game, false); break; }
    const active = game.units.some((u) => ['moving', 'held'].includes(u.state));
    if (game.spawnQueue.length || active) continue;
    const unresolved = game.debt || [...game.exposures.values()].some((e) => !e.revoked);
    if (unresolved) continue;
    game.waveActive = false;
    game.credits += 25;
    emit(game, 'waveCleared', { wave: game.wave, bonus: 25 });
    if (game.wave === game.scenario.waves.length) finish(game, game.stats.delivered >= game.scenario.quota);
  }
}
