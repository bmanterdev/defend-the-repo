import { THREATS, ECONOMY } from './config.js';
import { emit } from './events.js';

export function record(game, type, unit = null, reason = null) {
  // Snapshots only: later repair must not rewrite earlier incident history.
  const event = Object.freeze({ time: game.time, type, unitId: unit?.id ?? null,
    release: unit?.label ?? null, threat: unit?.threat ?? null, reason, node: unit?.node ?? null });
  game.history.push(event);
  emit(game, 'history', event);
}

export function reveal(game, unit, source) {
  if (!unit.threat || unit.revealed) return;
  unit.revealed = true;
  record(game, 'detected', unit, source);
  emit(game, 'detected', { unit, source });
}

export function resolveThreat(game, unit, source) {
  if (!unit.threat || unit.resolved) return;
  unit.resolved = true;
  game.stats.stopped++;
  if (!game.rewarded.has(unit.issueId)) {
    game.rewarded.add(unit.issueId);
    game.credits += ECONOMY.remediation;
  }
  record(game, 'remediated', unit, source);
  emit(game, 'remediated', { unit, source });
}

export function incident(game, unit, reason, amount = THREATS[unit?.threat]?.damage ?? 2) {
  game.hp = Math.max(0, game.hp - amount);
  game.stats.incidents++;
  record(game, 'incident', unit, reason);
  emit(game, 'baseHit', { amount, unit });
}

export function updateExposures(game, dt) {
  for (const exposure of game.exposures.values()) {
    if (exposure.revoked) continue;
    exposure.timer += dt;
    if (exposure.timer >= 12) {
      exposure.timer -= 12;
      incident(game, exposure.unit, 'credentialAbuse', 1);
    }
  }
}

export function rotateKeys(game) {
  let count = 0;
  for (const exposure of game.exposures.values()) {
    if (exposure.revoked || !exposure.unit.revealed) continue;
    exposure.revoked = true;
    resolveThreat(game, exposure.unit, 'rotation');
    record(game, 'credentialRevoked', exposure.unit);
    count++;
  }
  if (!count) emit(game, 'actionError', { reason: 'noExposedKeys' });
  return count;
}
