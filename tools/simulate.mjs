// Seeded balance runs exercise the browser's real simulation. No dependencies.
import { pathToFileURL } from 'node:url';
import { createGame, startWave, update } from '../js/state.js';
import { SCENARIOS } from '../js/scenarios.js';
import { placeTower } from '../js/towers.js';
import { reworkUnit, rejectUnit } from '../js/traffic.js';
import { rotateKeys } from '../js/enemies.js';

export const PLACEMENTS = {
  pushProtection: [4, 2], rulesets: [14, 2], environments: [7, 10],
  codeql: [12, 1], autofix: [13, 1], dependencyReview: [12, 3],
  dependabot: [11, 1], leastPrivilege: [20, 5], pinnedActions: [22, 6],
  attestations: [20, 8], verification: [15, 10], oidc: [8, 9], secretScanning: [7, 3],
};
const strategies = ['layered', 'field-repair', 'scanners', 'gates', 'spam', 'reject-all', 'bypass', 'no-build'];

export function command(game, strategy) {
  const wanted = Object.keys(PLACEMENTS).filter((type) => game.scenario.arsenal.includes(type));
  for (const type of wanted) {
    const def = (strategy === 'field-repair' && ['pushProtection', 'autofix'].includes(type)) ||
      (strategy === 'scanners' && !['secretScanning', 'codeql', 'dependencyReview'].includes(type)) ||
      (strategy === 'gates' && !['pushProtection', 'rulesets', 'environments', 'verification'].includes(type)) ||
      (strategy === 'spam' && type !== 'secretScanning') ||
      (['reject-all', 'no-build'].includes(strategy)) ||
      (strategy === 'bypass' && ['rulesets', 'environments', 'verification'].includes(type));
    if (def || game.towers.some((t) => t.type === type)) continue;
    placeTower(game, type, ...PLACEMENTS[type]);
  }
  if (['layered', 'field-repair', 'scanners', 'bypass'].includes(strategy)) {
    if ([...game.exposures.values()].some((e) => !e.revoked && e.unit.revealed)) rotateKeys(game);
    for (const unit of game.units) {
      if (unit.state === 'held' && !unit.repair && ['sourceFlaw', 'vulnerableDependency', 'stagingFailed'].includes(unit.hold?.reason)) reworkUnit(game, unit);
    }
  }
  if (strategy === 'reject-all') for (const unit of game.units) if (['moving', 'held'].includes(unit.state)) rejectUnit(game, unit);
  // A deliberately non-remediating gate strategy rejects its blocked cargo rather than hanging forever.
  if (strategy === 'gates') for (const unit of game.units) if (unit.state === 'held' && ['missingCodeQL', 'missingDependencyReview', 'sourceFlaw', 'vulnerableDependency'].includes(unit.hold?.reason)) rejectUnit(game, unit);
}

export function run(scenarioId, strategy = 'layered', seed = 42) {
  if (!strategies.includes(strategy)) throw new Error(`Unknown strategy: ${strategy}`);
  const game = createGame({ scenarioId, seed });
  let ticks = 0;
  while (['ready', 'playing'].includes(game.status) && ticks < 60 * 600) {
    if (ticks % 30 === 0) command(game, strategy);
    if (!game.waveActive) startWave(game);
    update(game, 1 / 60);
    ticks++;
  }
  if (['ready', 'playing'].includes(game.status)) {
    throw new Error(`Unfinished simulation: ${scenarioId}/${strategy}/${seed}; holds=${game.units.filter((u) => u.state === 'held').map((u) => u.hold.reason).join(',')}; debt=${game.debt}`);
  }
  return { won: game.status === 'won', shipped: game.stats.delivered, hp: game.hp, game };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const chosen = args.find((s) => !s.startsWith('--'));
  const seeds = Number(args.find((s) => s.startsWith('--seeds='))?.split('=')[1] || 20);
  if (!Number.isInteger(seeds) || seeds < 1) throw new Error('seeds must be a positive integer');
  let failed = false;
  for (const scenario of SCENARIOS) {
    for (const strategy of chosen ? [chosen] : strategies) {
      const results = Array.from({ length: seeds }, (_, i) => run(scenario.id, strategy, i + 1));
      const wins = results.filter((r) => r.won).length;
      const avg = (key) => (results.reduce((n, r) => n + r[key], 0) / seeds).toFixed(1);
      console.log(`${scenario.id.padEnd(19)} ${strategy.padEnd(10)} wins ${wins}/${seeds}  shipped ${avg('shipped')}  integrity ${avg('hp')}`);
      if (['layered', 'field-repair'].includes(strategy) && wins < Math.ceil(seeds * 0.8)) failed = true;
      if (['reject-all', 'no-build'].includes(strategy) && wins !== 0) failed = true;
    }
  }
  if (failed) process.exitCode = 1;
}
