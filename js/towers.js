import { TOWERS, ECONOMY } from './config.js';
import { placementReason, tileKey } from './map.js';
import { NODES } from './scenarios.js';
import { emit } from './events.js';

export const upgradeCost = (tower) => tower.level ? null : Math.ceil(tower.def.cost * 0.65);
export const sellValue = (tower) => Math.floor(tower.spent * ECONOMY.sellRefund);
export const towerAt = (game, col, row) => game.occupied.get(tileKey(col, row)) || null;

export function placeTower(game, type, col, row) {
  const reason = placementReason(game, type, col, row);
  if (reason) { emit(game, 'actionError', { reason }); return null; }
  const def = TOWERS[type];
  if (game.credits < def.cost) { emit(game, 'actionError', { reason: 'noCredits' }); return null; }
  if (game.status === 'won' || game.status === 'lost') return null;
  const tower = { id: game.nextId++, type, def, col, row, x: col + 0.5, y: row + 0.5, level: 0, spent: def.cost, lastFire: -10 };
  game.credits -= def.cost;
  game.stats.spent += def.cost;
  game.towers.push(tower);
  game.occupied.set(tileKey(col, row), tower);
  emit(game, 'place', { tower });
  return tower;
}

export function upgradeTower(game, tower) {
  const cost = upgradeCost(tower);
  if (!game.towers.includes(tower) || cost === null || game.status === 'won' || game.status === 'lost') return false;
  if (game.credits < cost) { emit(game, 'actionError', { reason: 'noCredits' }); return false; }
  game.credits -= cost;
  game.stats.spent += cost;
  tower.level++;
  tower.spent += cost;
  emit(game, 'upgrade', { tower });
  return true;
}

export function sellTower(game, tower) {
  if (!game.towers.includes(tower) || game.status === 'won' || game.status === 'lost') return false;
  game.credits += sellValue(tower);
  game.occupied.delete(tileKey(tower.col, tower.row));
  game.towers = game.towers.filter((t) => t !== tower);
  emit(game, 'sell', { tower });
  return true;
}

// Checkpoint eligibility is explicit: range never grants powers at an unrelated stage.
const stages = {
  secretScanning: ['branch', 'pr', 'merge', 'main'],
  codeql: ['pr', 'merge'], autofix: ['pr', 'merge'],
  dependencyReview: ['pr', 'merge'], dependabot: ['pr'],
  leastPrivilege: ['build'], pinnedActions: ['build'], attestations: ['build'],
  oidc: ['staging', 'deploy'],
};

export function coveringTower(game, type, nodeId) {
  const node = NODES[nodeId];
  if (!node) return null;
  return game.towers.find((t) => {
    if (t.type !== type) return false;
    if (t.def.socket) return t.def.socket === nodeId;
    return stages[type]?.includes(nodeId) && Math.hypot(t.x - node.x - 0.5, t.y - node.y - 0.5) <= t.def.range + t.level;
  }) || null;
}

export function fireTower(game, tower, unit, kind = 'beam') {
  tower.lastFire = game.time;
  emit(game, 'fire', { tower, unit, kind });
}
