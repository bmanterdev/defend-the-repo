import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, startWave, update, resetGame } from '../js/state.js';
import { SCENARIOS } from '../js/scenarios.js';
import { placeTower, sellTower, upgradeTower, coveringTower } from '../js/towers.js';
import { spawnTraffic, reworkUnit, rejectUnit } from '../js/traffic.js';
import { rotateKeys, record } from '../js/enemies.js';
import { loadProgress, saveProgress } from '../js/progress.js';
import { PLACEMENTS, run } from './simulate.mjs';

function game() { return createGame({ scenarioId: 'system-siege', seed: 7 }); }
function install(g, ...types) {
  g.credits = 2000;
  for (const type of types) assert.ok(placeTower(g, type, ...PLACEMENTS[type]), type);
}
function advance(g, seconds, whilePlaying = false) {
  if (!whilePlaying) { g.status = 'playing'; g.waveActive = true; g.wave = 1; }
  for (let i = 0; i < seconds * 30 && g.status === 'playing'; i++) update(g, 1 / 30);
}
function until(g, predicate, max = 120) {
  g.status = 'playing'; g.waveActive = true; g.wave = 1;
  // Keep the encounter active without introducing more units.
  g.spawnQueue = [{ at: 10000, spec: {} }];
  for (let i = 0; i < max * 30 && !predicate(); i++) update(g, 1 / 30);
  assert.ok(predicate(), 'condition reached');
}

test('placement validates socket, zone, route and occupancy without spending', () => {
  const g = game(), before = g.credits;
  for (const [type, c, r] of [['pushProtection', 3, 3], ['codeql', 20, 5], ['codeql', 11, 2], ['codeql', -1, 0]]) {
    assert.equal(placeTower(g, type, c, r), null);
    assert.equal(g.credits, before);
  }
  const tower = placeTower(g, 'codeql', 12, 1);
  assert.ok(tower);
  const after = g.credits;
  assert.equal(placeTower(g, 'autofix', 12, 1), null);
  assert.equal(g.credits, after);
  assert.equal(coveringTower(g, 'codeql', 'build'), null);
  assert.ok(upgradeTower(g, tower));
  assert.equal(upgradeTower(g, tower), false);
  assert.ok(sellTower(g, tower));
  assert.equal(sellTower(g, tower), false);
});

test('push prevention removes the secret before it can enter history', () => {
  const g = game(); install(g, 'pushProtection');
  const unit = spawnTraffic(g, { threat: 'secret' });
  until(g, () => unit.node === 'main');
  assert.equal(g.exposures.size, 0);
  assert.ok(unit.resolved);
  assert.ok(g.history.some((e) => e.type === 'pushRetried'));
});

test('secret detection is not revocation, rejection does not revoke exposed keys', () => {
  const g = game(); install(g, 'secretScanning');
  const unit = spawnTraffic(g, { threat: 'secret' });
  until(g, () => g.exposures.size === 1);
  const exposure = g.exposures.get(unit.issueId);
  assert.equal(exposure.revoked, false);
  rejectUnit(g, unit);
  assert.equal(exposure.revoked, false);
  assert.equal(rotateKeys(g), 1);
  assert.equal(exposure.revoked, true);
  assert.equal(rotateKeys(g), 0);
});

test('scanner detects without enforcing; gate alone holds missing checks', () => {
  const g = game(); install(g, 'codeql');
  const unit = spawnTraffic(g, { threat: 'flaw' });
  until(g, () => unit.state === 'delivered');
  assert.ok(unit.revealed);
  assert.equal(g.stats.delivered, 0);
  assert.ok(g.hp < g.maxHp);
  const gated = game(); install(gated, 'rulesets');
  const held = spawnTraffic(gated);
  until(gated, () => held.hold?.reason === 'missingCodeQL');
  assert.equal(held.node, 'merge');
  assert.equal(held.state, 'held');
});

test('Autofix repairs an eligible finding and rechecks without healing production', () => {
  const g = game(); install(g, 'codeql', 'autofix', 'rulesets', 'dependencyReview');
  g.hp = 10;
  const unit = spawnTraffic(g, { threat: 'flaw' });
  until(g, () => unit.state === 'delivered');
  assert.equal(g.hp, 10);
  assert.ok(unit.resolved && unit.reviewed);
  assert.equal(unit.revision, 2);
  assert.ok(unit.checks.code.passed);
  assert.equal(unit.checks.code.revision, 2);
  assert.ok(g.history.some((e) => e.type === 'patchSuggested'));
  assert.equal(g.stats.delivered, 1);
});

test('manual-only findings do not receive magic patches', () => {
  const g = game(); install(g, 'codeql', 'autofix', 'rulesets', 'dependencyReview');
  const unit = spawnTraffic(g, { threat: 'flaw', manualOnly: true });
  until(g, () => unit.hold?.reason === 'sourceFlaw');
  advance(g, 3);
  assert.equal(unit.resolved, false);
  assert.equal(unit.repair, false);
  assert.ok(reworkUnit(g, unit));
  until(g, () => unit.state === 'delivered');
  assert.equal(unit.revision, 2);
});

test('PR-stage Autofix repairs eligible findings before merge', () => {
  const g = game();
  g.credits = 2000;
  for (const [type, col, row] of [['codeql', 8, 1], ['autofix', 8, 3], ['dependencyReview', 12, 3], ['rulesets', 14, 2]]) {
    assert.ok(placeTower(g, type, col, row), type);
  }
  const unit = spawnTraffic(g, { threat: 'flaw' });
  until(g, () => unit.state === 'delivered');
  assert.equal(unit.revision, 2);
  assert.equal(unit.checks.code.revision, 2);
  assert.equal(unit.checks.code.passed, true);
  assert.ok(g.history.some((entry) => entry.type === 'patchSuggested'));
});

test('repairs at MERGE return to PR so PR-only scanners refresh evidence', () => {
  const g = game();
  g.credits = 2000;
  for (const [type, col, row] of [['codeql', 8, 1], ['dependencyReview', 8, 3], ['rulesets', 14, 2]]) {
    assert.ok(placeTower(g, type, col, row), type);
  }
  const unit = spawnTraffic(g, { route: 'dependency', threat: 'dependency' });
  until(g, () => unit.hold?.reason === 'vulnerableDependency');
  assert.equal(unit.node, 'merge');
  assert.ok(reworkUnit(g, unit));
  until(g, () => unit.state === 'delivered');
  assert.equal(unit.revision, 2);
  assert.equal(unit.checks.code.revision, 2);
  assert.equal(unit.checks.dependencies.revision, 2);
  assert.equal(unit.checks.dependencies.passed, true);
});

test('direct pushes are denied; dependency review needs a reviewed safe-version change', () => {
  const g = game(); install(g, 'rulesets', 'codeql', 'dependencyReview');
  const direct = spawnTraffic(g, { route: 'direct', threat: 'direct', releaseValue: false });
  const dep = spawnTraffic(g, { route: 'dependency', threat: 'dependency' });
  until(g, () => direct.state === 'rejected' && dep.hold?.reason === 'vulnerableDependency');
  const originalIssue = dep.issueId;
  assert.ok(reworkUnit(g, dep));
  until(g, () => dep.state === 'delivered');
  assert.equal(dep.issueId, originalIssue);
  assert.equal(g.rewarded.size, 2);
  const credits = g.credits;
  assert.equal(rejectUnit(g, dep), false);
  assert.equal(g.credits, credits);
});

test('build privilege and action pinning contain distinct build threats', () => {
  const g = game(); install(g, 'leastPrivilege', 'pinnedActions');
  const a = spawnTraffic(g, { route: 'fork', threat: 'runner' });
  const b = spawnTraffic(g, { route: 'download', threat: 'mutable' });
  until(g, () => a.state === 'delivered' && b.state === 'delivered');
  assert.ok(a.resolved && b.resolved);
  assert.equal(g.stats.delivered, 2);
});

test('verification rejects mismatched artifacts; generation alone does not enforce', () => {
  const g = game(); install(g, 'verification');
  const unit = spawnTraffic(g, { route: 'impostor', threat: 'impostor', releaseValue: false });
  until(g, () => unit.state === 'rejected');
  assert.ok(g.history.some((e) => e.reason === 'provenanceMismatch'));
  const unguarded = game(); install(unguarded, 'attestations');
  const impostor = spawnTraffic(unguarded, { route: 'impostor', threat: 'impostor' });
  until(unguarded, () => impostor.state === 'delivered');
  assert.equal(unguarded.stats.delivered, 0);
  assert.ok(unguarded.hp < 20);
});

test('valid provenance passes but does not make vulnerable code safe', () => {
  const g = game(); install(g, 'attestations', 'verification');
  const unit = spawnTraffic(g, { threat: 'flaw' });
  until(g, () => unit.state === 'delivered');
  assert.ok(g.history.some((e) => e.type === 'artifactVerified'));
  assert.equal(g.stats.delivered, 0);
  assert.ok(g.hp < 20);
});

test('OIDC denies the cloud raider, not an unsafe authorised source job', () => {
  const g = game(); install(g, 'oidc', 'environments');
  const cloud = spawnTraffic(g, { threat: 'cloud', releaseValue: false });
  const source = spawnTraffic(g, { threat: 'flaw' });
  const rogue = spawnTraffic(g, { route: 'unapproved', threat: 'unapproved', releaseValue: false });
  until(g, () => cloud.state === 'rejected' && source.state === 'delivered' && rogue.state === 'rejected');
  assert.equal(source.resolved, false);
  assert.ok(g.hp < 20);
});

test('gate upgrades measurably improve review and verification throughput', () => {
  for (const [type, event] of [['rulesets', 'reviewed'], ['verification', 'artifactVerified'], ['environments', 'deploymentApproved']]) {
    const times = [];
    for (const upgraded of [false, true]) {
      const g = game();
      install(g, 'rulesets', 'codeql', 'dependencyReview', 'attestations', 'verification', 'environments');
      if (upgraded) assert.ok(upgradeTower(g, g.towers.find((tower) => tower.type === type)));
      const unit = spawnTraffic(g);
      until(g, () => unit.state === 'delivered');
      times.push(g.history.find((entry) => entry.type === event).time);
    }
    assert.ok(times[0] - times[1] > 0.4, `${type} improves throughput`);
  }
});

test('failed staging rework returns to PR and produces a new artifact', () => {
  const g = game(); install(g, 'environments');
  const unit = spawnTraffic(g, { threat: 'flaw', manualOnly: true });
  until(g, () => unit.hold?.reason === 'stagingFailed');
  const oldDigest = unit.digest;
  assert.ok(reworkUnit(g, unit));
  assert.equal(unit.node, 'pr');
  until(g, () => unit.state === 'delivered');
  assert.notEqual(unit.digest, oldDigest);
  assert.equal(unit.revision, 2);
  assert.ok(g.history.some((e) => e.type === 'deploymentApproved'));
});

test('new advisory remains active until the update PR is deployed', () => {
  const g = game(); install(g, 'dependabot');
  g.debt = true;
  until(g, () => g.units.some((u) => u.updateFor));
  assert.equal(g.debt, true);
  const patch = g.units.find((u) => u.updateFor);
  assert.equal(patch.routeId, 'dependency');
  until(g, () => patch.state === 'delivered');
  assert.equal(g.debt, false);
  assert.ok(g.history.some((e) => e.type === 'advisoryResolved'));
});

test('large steps process every boundary and snapshots survive mutation', () => {
  const g = game(); install(g, 'pushProtection', 'rulesets');
  const unit = spawnTraffic(g, { threat: 'secret' });
  record(g, 'incident', unit, 'test');
  const snapshot = g.history.at(-1);
  g.status = 'playing'; g.waveActive = true; g.wave = 1;
  g.spawnQueue = [{ at: 10000, spec: {} }];
  update(g, 30);
  assert.ok(unit.resolved);
  assert.equal(unit.hold.reason, 'missingCodeQL');
  unit.threat = null;
  assert.equal(snapshot.threat, 'secret');
  assert.ok(Object.isFrozen(snapshot));
});

test('active work and exposed credentials prevent premature wave completion', () => {
  const g = game();
  g.status = 'playing'; g.waveActive = true; g.wave = 1;
  const unit = spawnTraffic(g, { threat: 'secret' });
  until(g, () => g.exposures.size === 1);
  g.spawnQueue = [];
  rejectUnit(g, unit);
  update(g, 1 / 60);
  assert.equal(g.waveActive, true);
  rotateKeys(g);
  update(g, 1 / 60);
  assert.equal(g.waveActive, false);
  assert.equal(g.status, 'playing');
});

test('sandbox loadout is isolated and invalid seeds or intensity are rejected', () => {
  const g = createGame({ scenarioId: 'first-shipment', sandbox: true, allArsenal: true, seed: 0 });
  assert.equal(g.scenario.arsenal.length, 13);
  assert.equal(SCENARIOS[0].arsenal.length, 3);
  assert.equal(g.credits, 370);
  assert.throws(() => createGame({ seed: -1 }), RangeError);
  assert.throws(() => createGame({ seed: 1.2 }), RangeError);
  assert.throws(() => createGame({ intensity: 0 }), RangeError);
  assert.throws(() => update(g, Infinity), RangeError);
});

test('reset clears routes, queues, evidence and debt but preserves listeners', () => {
  const g = game(); const listeners = g.listeners;
  install(g, 'codeql');
  spawnTraffic(g, { threat: 'flaw' });
  g.debt = true;
  resetGame(g, { scenarioId: 'first-shipment' });
  assert.equal(g.scenario.id, 'first-shipment');
  assert.equal(g.towers.length + g.units.length + g.history.length + g.exposures.size, 0);
  assert.equal(g.debt, false);
  assert.equal(g.listeners, listeners);
  assert.equal(g.stats.delivered, 0);
});

test('progress validation surfaces corrupt and unavailable storage', () => {
  const storage = { getItem: () => '{' };
  assert.equal(loadProgress(storage).warning, 'storageInvalid');
  assert.equal(loadProgress({ getItem() { throw new Error('denied'); } }).warning, 'storageUnavailable');
  const data = loadProgress({ getItem: () => null }).data;
  assert.equal(saveProgress({ setItem() { throw new Error('quota'); } }, data), 'saveFailed');
  assert.equal(loadProgress({ getItem: () => JSON.stringify({ ...data, completed: { fake: 20 } }) }).warning, 'storageInvalid');
  assert.equal(loadProgress({ getItem: () => 'null' }).warning, 'storageInvalid');
});

test('fixed seeds replay deterministically and layered builds complete all missions', () => {
  for (const scenario of SCENARIOS) {
    assert.ok(run(scenario.id).won, scenario.id);
    assert.ok(run(scenario.id, 'field-repair').won, `${scenario.id} alternative build`);
  }
  const a = run('system-siege', 'layered', 9), b = run('system-siege', 'layered', 9);
  assert.deepEqual(a.game.history, b.game.history);
  assert.deepEqual(a.game.stats, b.game.stats);
});

test('reject-all and no-build cannot win any scenario', () => {
  for (const scenario of SCENARIOS) {
    assert.equal(run(scenario.id, 'reject-all').won, false, scenario.id);
    assert.equal(run(scenario.id, 'no-build').won, false, scenario.id);
  }
});
