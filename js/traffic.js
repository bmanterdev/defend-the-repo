import { ECONOMY } from './config.js';
import { NODES, ROUTES } from './scenarios.js';
import { pointAt } from './map.js';
import { emit } from './events.js';
import { coveringTower, fireTower } from './towers.js';
import { record, reveal, resolveThreat, incident } from './enemies.js';

export function spawnTraffic(game, spec = {}) {
  const routeId = spec.route || 'developer';
  if (!ROUTES[routeId]) throw new Error(`Unknown route: ${routeId}`);
  const id = game.nextId++;
  const unit = {
    id, label: spec.label || `R${game.nextRelease++}`, routeId, route: ROUTES[routeId],
    kind: routeId === 'download' || routeId === 'dependency' ? 'package' : routeId === 'impostor' ? 'artifact' : 'change',
    edgeIndex: 0, dist: 0, node: ROUTES[routeId][0], x: 0, y: 0, angle: 0,
    threat: spec.threat || null, revealed: false, resolved: false,
    issueId: spec.issueId || `issue-${id}`, releaseValue: spec.releaseValue !== false,
    state: 'moving', hold: null, stageDone: false, revision: 1,
    checks: {}, reviewed: false, approved: false, attestation: null, digest: null,
    repair: false, updateFor: spec.updateFor || null, manualOnly: spec.manualOnly || false,
    speed: 2.25 + game.random() * 0.35,
  };
  const start = NODES[unit.node];
  Object.assign(unit, { x: start.x + 0.5, y: start.y + 0.5 });
  game.units.push(unit);
  record(game, 'spawned', unit);
  emit(game, 'spawn', { unit });
  return unit;
}

function detect(game, unit, node) {
  for (const [type, threat] of [['secretScanning', 'secret'], ['codeql', 'flaw'], ['dependencyReview', 'dependency']]) {
    const tower = coveringTower(game, type, node);
    if (!tower) continue;
    const key = type === 'codeql' ? 'code' : type === 'dependencyReview' ? 'dependencies' : 'secrets';
    const failing = unit.threat === threat && !unit.resolved;
    unit.checks[key] = { revision: unit.revision, passed: !failing };
    if (failing && !unit.revealed) {
      reveal(game, unit, type);
      fireTower(game, tower, unit);
    }
  }
}

function hold(game, unit, reason) {
  if (unit.hold?.reason !== reason) {
    unit.hold = { reason, since: game.time };
    record(game, 'held', unit, reason);
    emit(game, 'held', { unit, reason });
  }
  unit.state = 'held';
  return false;
}

function reject(game, unit, reason) {
  unit.state = 'rejected';
  unit.hold = null;
  if (unit.threat) { reveal(game, unit, reason); resolveThreat(game, unit, reason); }
  game.stats.rejected++;
  if (unit.updateFor) game.updatePending = false;
  record(game, 'rejected', unit, reason);
  emit(game, 'rejected', { unit, reason });
  return false;
}

function beginRepair(game, unit, automatic) {
  if (unit.repair) return;
  unit.repair = { until: game.time + (automatic ? 2 : 3), automatic };
  record(game, automatic ? 'patchSuggested' : 'reworkStarted', unit);
  const tower = coveringTower(game, 'autofix', unit.node);
  if (automatic && tower) fireTower(game, tower, unit, 'support');
}

function finishRepair(game, unit) {
  if (!unit.repair || unit.repair.until > game.time) return;
  unit.repair = false;
  resolveThreat(game, unit, 'patch');
  unit.revision++;
  unit.checks = {};
  unit.reviewed = false;
  unit.approved = false;
  unit.reviewUntil = null;
  unit.attestation = null;
  unit.digest = null;
  if (unit.node === 'merge') {
    unit.routeId = 'developer';
    unit.route = ROUTES.developer;
    unit.edgeIndex = unit.route.indexOf('pr');
    unit.node = 'pr';
    unit.dist = 0;
    unit.x = NODES.pr.x + 0.5;
    unit.y = NODES.pr.y + 0.5;
  }
  record(game, 'patchApplied', unit);
}

function mergeCheckpoint(game, unit) {
  detect(game, unit, 'merge');
  const gate = coveringTower(game, 'rulesets', 'merge');
  if (!gate) return true;
  if (unit.routeId === 'direct') return reject(game, unit, 'directPush');
  if (!unit.reviewed) {
    if (!unit.reviewUntil) unit.reviewUntil = game.time + 1.5 / (gate.level + 1);
    if (game.time < unit.reviewUntil) return hold(game, unit, 'review');
    unit.reviewed = true;
    record(game, 'reviewed', unit);
  }
  for (const [type, key] of [['codeql', 'code'], ['dependencyReview', 'dependencies']]) {
    if (!game.scenario.arsenal.includes(type)) continue;
    const check = unit.checks[key];
    if (!check || check.revision !== unit.revision) return hold(game, unit, type === 'codeql' ? 'missingCodeQL' : 'missingDependencyReview');
    if (!check.passed) {
      if (unit.threat === 'flaw' && !unit.manualOnly && coveringTower(game, 'autofix', 'merge')) beginRepair(game, unit, true);
      return hold(game, unit, unit.threat === 'flaw' ? 'sourceFlaw' : 'vulnerableDependency');
    }
  }
  return true;
}

function checkpoint(game, unit) {
  let node = unit.node;
  finishRepair(game, unit);
  if (unit.repair) return hold(game, unit, 'repairing');
  node = unit.node;
  if (['branch', 'pr', 'main'].includes(node)) detect(game, unit, node);
  if (node === 'pr' && unit.threat === 'flaw' && !unit.resolved && !unit.manualOnly &&
      unit.checks.code?.revision === unit.revision && !unit.checks.code.passed &&
      coveringTower(game, 'autofix', 'pr')) {
    beginRepair(game, unit, true);
    return hold(game, unit, 'sourceFlaw');
  }
  if (node === 'push' && unit.threat === 'secret' && !unit.resolved) {
    const gate = coveringTower(game, 'pushProtection', 'push');
    if (gate) {
      reveal(game, unit, 'pushProtection');
      if (!unit.removeAt) { unit.removeAt = game.time + 1.5 / (gate.level + 1); fireTower(game, gate, unit); }
      if (game.time < unit.removeAt) return hold(game, unit, 'removeSecret');
      resolveThreat(game, unit, 'pushProtection');
      record(game, 'pushRetried', unit);
    }
  }
  if (node === 'branch' && unit.threat === 'secret' && !unit.resolved && !game.exposures.has(unit.issueId)) {
    game.exposures.set(unit.issueId, { unit, revoked: false, timer: 0 });
    record(game, 'credentialExposed', unit);
  }
  if (node === 'merge' && !mergeCheckpoint(game, unit)) return false;
  if (node === 'build') {
    unit.kind = 'job';
    for (const [threat, type] of [['runner', 'leastPrivilege'], ['mutable', 'pinnedActions']]) {
      const tower = coveringTower(game, type, node);
      if (unit.threat === threat && !unit.resolved && tower) {
        reveal(game, unit, type); resolveThreat(game, unit, type); fireTower(game, tower, unit);
      }
    }
    if (!unit.buildUntil) unit.buildUntil = game.time + 1.5;
    if (game.time < unit.buildUntil) return hold(game, unit, 'building');
    unit.digest = `digest:${unit.id}:${unit.revision}`;
    const seal = coveringTower(game, 'attestations', 'build');
    if (seal) {
      unit.attestation = { digest: unit.digest, source: 'main', workflow: 'release', revision: unit.revision };
      fireTower(game, seal, unit, 'support');
    }
    record(game, 'artifactBuilt', unit);
  }
  if (node === 'artifact' && !unit.digest) {
    unit.digest = `foreign:${unit.id}`;
    unit.attestation = { digest: 'different-digest', source: 'unknown', workflow: 'release' };
  }
  if (node === 'artifact') unit.kind = 'artifact';
  const verifier = node === 'verify' ? coveringTower(game, 'verification', node) : null;
  if (verifier) {
    const evidence = unit.attestation;
    if (!evidence || evidence.digest !== unit.digest || evidence.source !== 'main' || evidence.workflow !== 'release' || evidence.revision !== unit.revision) {
      return reject(game, unit, 'provenanceMismatch');
    }
    if (!unit.verifyUntil) unit.verifyUntil = game.time + 1 / (verifier.level + 1);
    if (game.time < unit.verifyUntil) return hold(game, unit, 'provenanceReview');
    record(game, 'artifactVerified', unit);
  }
  if (node === 'staging') {
    if (!unit.testUntil) unit.testUntil = game.time + 1;
    if (game.time < unit.testUntil) return hold(game, unit, 'stagingTests');
    // This authored health test catches a subset of source regressions, not all vulnerabilities.
    unit.healthPassed = !(unit.threat === 'flaw' && !unit.resolved && unit.manualOnly);
    record(game, 'stagingTested', unit, unit.healthPassed ? 'passed' : 'failed');
  }
  if (node === 'deploy') {
    const identity = coveringTower(game, 'oidc', node);
    if (unit.threat === 'cloud' && identity && !unit.resolved) {
      reveal(game, unit, 'oidc'); fireTower(game, identity, unit); return reject(game, unit, 'cloudTrustDenied');
    }
    const gate = coveringTower(game, 'environments', node);
    if (gate) {
      if (unit.threat === 'unapproved') return reject(game, unit, 'unapprovedRef');
      if (!unit.healthPassed) return hold(game, unit, 'stagingFailed');
      if (!unit.approvalUntil) unit.approvalUntil = game.time + 1.5 / (gate.level + 1);
      if (game.time < unit.approvalUntil) return hold(game, unit, 'deploymentReview');
      unit.approved = true;
      record(game, 'deploymentApproved', unit);
    }
  }
  if (node === 'production') {
    unit.kind = 'release';
    unit.state = 'delivered';
    if (unit.threat && !unit.resolved) {
      reveal(game, unit, 'production');
      incident(game, unit, 'compromisedDelivery');
    } else if (unit.releaseValue) {
      game.stats.delivered++;
      game.credits += ECONOMY.delivery;
      if (unit.updateFor) {
        game.debt = false;
        game.updatePending = false;
        record(game, 'advisoryResolved', unit);
      }
      record(game, 'deployed', unit);
      emit(game, 'deployed', { unit });
    } else record(game, 'attackContained', unit);
    return false;
  }
  unit.hold = null;
  unit.state = 'moving';
  return true;
}

export function reworkUnit(game, unit) {
  if (!game.units.includes(unit) || unit.state !== 'held' || unit.repair) return false;
  if (!['sourceFlaw', 'vulnerableDependency', 'stagingFailed'].includes(unit.hold?.reason)) {
    emit(game, 'actionError', { reason: 'cannotRepair' }); return false;
  }
  if (game.credits < 8) { emit(game, 'actionError', { reason: 'noCredits' }); return false; }
  game.credits -= 8;
  if (unit.node === 'deploy') {
    // Rework is an authored return to PR, not a local patch to a deployed artifact.
    unit.routeId = 'developer';
    unit.route = ROUTES.developer;
    unit.edgeIndex = unit.route.indexOf('pr');
    unit.node = 'pr';
    unit.dist = 0;
    unit.x = NODES.pr.x + 0.5;
    unit.y = NODES.pr.y + 0.5;
    unit.buildUntil = null;
    unit.testUntil = null;
    unit.approvalUntil = null;
    unit.verifyUntil = null;
  }
  beginRepair(game, unit, false);
  return true;
}

export function rejectUnit(game, unit) {
  if (!game.units.includes(unit) || !['moving', 'held'].includes(unit.state)) return false;
  return reject(game, unit, 'playerRejected') === false;
}

export function updateTraffic(game, dt) {
  for (const unit of game.units) {
    if (!['moving', 'held'].includes(unit.state)) continue;
    let remaining = dt * unit.speed;
    // Every crossed boundary is processed, including large fast-forward steps.
    while (remaining > 0) {
      if (!unit.stageDone) {
        if (!checkpoint(game, unit)) break;
        unit.stageDone = true;
      }
      const from = unit.route[unit.edgeIndex], to = unit.route[unit.edgeIndex + 1];
      if (!to) break;
      const edge = game.map.edges[`${from}:${to}`];
      const step = Math.min(remaining, edge.length - unit.dist);
      unit.dist += step;
      remaining -= step;
      Object.assign(unit, pointAt(edge, unit.dist));
      if (unit.dist < edge.length) break;
      unit.node = to;
      unit.edgeIndex++;
      unit.dist = 0;
      unit.stageDone = false;
      // Check the destination on this tick even if movement used the exact remaining distance.
      if (!checkpoint(game, unit)) break;
      unit.stageDone = true;
    }
  }
}

export function updateAdvisory(game, dt) {
  if (!game.debt) return;
  game.debtTimer += dt;
  if (game.debtTimer >= 18) {
    game.debtTimer -= 18;
    incident(game, null, 'dependencyDebt', 1);
  }
  if (game.updatePending || !coveringTower(game, 'dependabot', 'pr')) return;
  game.updatePending = true;
  const unit = spawnTraffic(game, { route: 'dependency', updateFor: 'advisory-1', label: 'PATCH' });
  record(game, 'updatePR', unit);
}
