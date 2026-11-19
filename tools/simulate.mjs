// Headless balance simulator: runs the real game logic with scripted players.
//   node tools/simulate.mjs            → summary for every strategy (20 runs each)
//   node tools/simulate.mjs decent -v  → per-wave log for one strategy
//   node tools/simulate.mjs --hp=1.3   → try all waves with 30% more enemy HP
import { createGame, startWave, update } from '../js/state.js';
import { placeTower, upgradeTower, upgradeCost, towerStats } from '../js/towers.js';
import { canBuild, pointAt } from '../js/map.js';
import { GRID, TOWERS, WAVES } from '../js/config.js';

const DT = 1 / 60;

// How much of the path a tower on (col,row) would cover with the given range.
function coverage(game, col, row, range) {
  let n = 0;
  for (let d = 0; d < game.path.length; d += 0.25) {
    const p = pointAt(game.path, d);
    if (Math.hypot(p.x - col - 0.5, p.y - row - 0.5) <= range) n++;
  }
  return n;
}

function bestTile(game, type, jitter = 0) {
  const def = TOWERS[type];
  const range = def.levels[0].range ?? 0;
  let best = null;
  for (let c = 0; c < GRID.cols; c++) for (let r = 0; r < GRID.rows; r++) {
    if (!canBuild(game, c, r)) continue;
    const score = (range ? coverage(game, c, r, range) : -c) + Math.random() * jitter;
    if (!best || score > best.score) best = { c, r, score };
  }
  return best;
}

function randomTile(game) {
  for (let i = 0; i < 500; i++) {
    const c = Math.floor(Math.random() * GRID.cols), r = Math.floor(Math.random() * GRID.rows);
    if (canBuild(game, c, r)) return { c, r };
  }
  return null;
}

function doAction(game, action, smart) {
  if (action.startsWith('up')) {
    const want = action.split(':')[1];
    const cands = game.towers.filter((t) => upgradeCost(t) != null && (!want || want === '*' || t.type === want));
    cands.sort((a, b) => upgradeCost(a) - upgradeCost(b));
    const t = cands[0];
    if (!t) return 'skip';
    return game.credits >= upgradeCost(t) ? (upgradeTower(game, t), 'ok') : 'wait';
  }
  if (game.credits < TOWERS[action].cost) return 'wait';
  const tile = smart ? bestTile(game, action, smart === 'jitter' ? 25 : 0) : randomTile(game);
  if (!tile) return 'skip';
  return placeTower(game, action, tile.c, tile.r) ? 'ok' : 'skip';
}

const STRATEGIES = {
  // A sensible player who reads the tooltips: mixes damage, armor strip, control and beam.
  decent: {
    smart: 'jitter',
    plan: ['secretScanning', 'secretScanning', 'dependabot', 'branchProtection', 'codeql', 'secretScanning',
      'dependabot', 'up:secretScanning', 'codeql', 'branchProtection', 'up:dependabot', 'autofix', 'up:codeql',
      'dependabot', 'codeql', 'up:*', 'up:*', 'codeql', 'up:*', 'dependabot', 'up:*', 'codeql', 'up:*', 'up:*',
      'secretScanning', 'up:*', 'codeql', 'up:*'],
  },
  // Same idea but builds slightly sub-optimally (no control tower, late armor strip).
  casual: {
    smart: 'jitter',
    plan: ['secretScanning', 'secretScanning', 'secretScanning', 'codeql', 'secretScanning', 'up:secretScanning',
      'dependabot', 'codeql', 'up:*', 'up:*', 'autofix', 'codeql', 'up:*', 'dependabot', 'up:*', 'secretScanning',
      'up:*', 'codeql', 'up:*', 'up:*'],
  },
  // Ignores armor entirely: only the cheapest tower.
  spam: { smart: true, plan: Array.from({ length: 40 }, (_, i) => (i % 3 === 2 ? 'up:*' : 'secretScanning')) },
  // Random tower types on random tiles.
  novice: { smart: false, plan: Array.from({ length: 40 }, () => Object.keys(TOWERS)[Math.floor(Math.random() * 5)]) },
};

function spend(game, s) {
  while (s.i < s.plan.length) {
    const r = doAction(game, s.plan[s.i], s.smart);
    if (r === 'wait') return;
    s.i++;
  }
}

function run(name, verbose) {
  const strat = STRATEGIES[name];
  const s = { plan: [...strat.plan], i: 0, smart: strat.smart };
  if (name === 'novice') s.plan = Array.from({ length: 40 }, () => Object.keys(TOWERS)[Math.floor(Math.random() * 5)]);
  const game = createGame();
  const log = [];
  for (let w = 0; w < WAVES.length && game.status !== 'lost'; w++) {
    spend(game, s);
    startWave(game);
    let t = 0, reach = 0;
    while (game.waveActive && game.status === 'playing' && t < 600) {
      update(game, DT);
      for (const e of game.enemies) reach = Math.max(reach, e.dist / game.path.length);
      t += DT;
      if (Math.floor(t / DT) % 120 === 0) spend(game, s); // builds mid-wave every 2s
    }
    log.push({ wave: game.wave, hp: game.hp, credits: game.credits, towers: game.towers.length, secs: Math.round(t), reach: Math.round(reach * 100) + '%' });
  }
  if (verbose) {
    console.table(log);
    console.log(game.towers.map((t) => `${t.type}@${t.col},${t.row} L${t.level + 1}`).join('  '));
  }
  return { won: game.status === 'won', lostAt: game.status === 'lost' ? game.wave : null, hp: game.hp };
}

const args = process.argv.slice(2);
const hpArg = args.find((a) => a.startsWith('--hp='));
if (hpArg) for (const w of WAVES) w.hpMult *= Number(hpArg.slice(5)); // tuning aid: scale all wave HP
const [only, flag] = args.filter((a) => !a.startsWith('--'));
const names = only ? [only] : Object.keys(STRATEGIES);
const N = only && flag === '-v' ? 1 : 20;
for (const name of names) {
  const results = Array.from({ length: N }, () => run(name, N === 1));
  const wins = results.filter((r) => r.won).length;
  const lost = results.filter((r) => !r.won).map((r) => r.lostAt);
  const avgHp = results.filter((r) => r.won).reduce((a, r) => a + r.hp, 0) / (wins || 1);
  console.log(`${name.padEnd(7)} wins ${wins}/${N}  avg HP on win ${avgHp.toFixed(1)}  lost at waves [${lost.sort((a, b) => a - b).join(',')}]`);
}
