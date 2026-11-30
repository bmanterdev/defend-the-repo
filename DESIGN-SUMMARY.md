# Defend the System: implementation design

## Intent

The player secures a software-delivery platform while keeping releases flowing. Friendly convoys
and threats share an authored SDLC network, extending the original Internet-to-main tower-defence
prototype. Learning happens through visible cause and effect, not quizzes or required lessons.

Keep the neon procedural presentation, pause/speed controls, affordable upgrades, event-driven
feedback, EN/JA UI, static deployment, and DOM-free simulation. No framework, backend, live cloud
access, account, or external runtime dependency is required.

## Rules and economy

| Rule | Current implementation |
| --- | --- |
| Board | 24 x 14 tiles, Canvas 2D; narrow viewports scroll the board |
| Integrity | 20; compromised releases, exposed credentials and unpatched dependency debt cause damage |
| Mission | Finite manually launched assault batches with friendly and compromised release opportunities |
| Victory | All assaults settled, shipping quota met, integrity positive, no unresolved exposure/dependency debt |
| Holds | Explicit reason and repair/control/reject choices; holding forever is not victory |
| Income | 28 per clean deployment, 5 once per resolved issue, 25 per cleared assault |
| Rework | 8 credits; patch, invalidate evidence, review and check again |
| Upgrades | One per defence, costing 65% of base price rounded up; more range or gate throughput |
| Sell | 70% of total spent, rounded down |
| Timing | Browser fixed 1/60 second loop; simulation bounds larger calls to at most 1/30 second substeps |
| Difficulty | Authored mixed origins, matching controls, queue/repair decisions and optional dense sandbox traffic |

Release quotas require healthy shipments, not kills. Pure attackers do not become shipping points
when rejected. Issue IDs prevent repeat remediation income. Failed or rejected convoys consume a
finite opportunity. The player can reject a permanently held shipment and retry the mission rather
than face an invisible deadlock.

## Routes and stage transitions

`js/scenarios.js` defines nodes and route IDs:

- `developer`: workstation -> push -> branch -> PR -> merge -> main -> build -> artifact ->
  verification -> staging -> deployment -> production.
- `dependency`: registry -> PR -> normal release path.
- `fork`: contributor -> PR -> normal release path.
- `direct`: branch attempts merge without a PR, testing the merge rule.
- `download`: registry -> build -> normal artifact/deployment path.
- `impostor`: artifact registry -> consumer verification -> deployment.
- `unapproved`: staging -> deployment boundary -> production.

Routes share edge geometry. `buildMap()` constructs polylines and reserves route/node tiles.
Entities track an edge index and local distance, not incomparable global path progress.
Every boundary is processed even when one update crosses multiple edges. No shortest-path engine,
general workflow editor, or freeform attacker routing is involved.

`traffic.js` owns checkpoint semantics:

1. A recognised secret at a protected push is held, removed by the developer, and retried.
2. A secret entering branch history creates an exposure independent of its carrier's later fate.
   Repository sensors reveal it; rotation/revocation is a separate operation.
3. PR/merge scanners produce revision-bound code/dependency checks, including successful scans
   for healthy changes. Detection without an enforcing gate does not block a release.
4. Rulesets require PR review and the checks configured for the mission; direct pushes are denied.
   Review/check timers are automatic rather than player chores.
5. Eligible CodeQL findings can receive an Autofix suggestion. Manual-only flaws and known
   dependency versions need explicit rework. Patches invalidate checks, review and artifact evidence.
6. Release builds apply relevant build controls, produce a revision-specific artifact digest,
   and optionally bind source/workflow provenance to it.
7. Consumer verification rejects absent, foreign or mismatched provenance. Valid provenance
   cannot compensate for vulnerable source.
8. Staging runs a bounded authored health test. It is not a universal vulnerability detector.
9. Environment rules enforce approved release refs and deployment review; OIDC models denial of
   a credential-raider identity without providing stored long-lived keys.
10. A clean deployment funds future defence. An unresolved threat creates an incident instead.

Staging rework returns the convoy to PR and produces a new build, rather than magically modifying
a production artifact. Advisory-driven Dependabot updates also use PR/build/deployment; creating
an update PR alone does not clear dependency debt. Rejecting that PR permits another attempt.

## Defences and placement

Data lives in `TOWERS`. UI, scripted players and simulation use the same placement rules.

| Defence | Placement | Role |
| --- | --- | --- |
| Push Protection | Push socket | Pre-repository secret prevention |
| Secret Scanning | Repository zone, within sensor range of branch/PR/main | Reveals exposed credentials |
| CodeQL | Repository zone, within PR/merge range | Revision-bound source checks |
| Copilot Autofix | Repository zone, within PR/merge range | Eligible code-patch suggestions |
| Rulesets | Merge socket | PR/review/required-check enforcement |
| Dependency Review | Repository zone, within PR/merge range | Known vulnerability checks on dependency changes |
| Dependabot | Repository zone, within PR range | Update PR for advisory-driven existing dependency debt |
| Least Privilege | Build zone, within build range | Contains runner-hijack scenario powers |
| Pinned Actions | Build zone, within build range | Resists mutable-action substitution |
| Artifact Attestations | Build zone, within build range | Generates digest-bound provenance |
| Provenance Verification | Verification socket | Enforces trusted digest/source/workflow evidence |
| OIDC | Delivery zone, within deployment range | Restrictive short-lived cloud identity |
| Environments | Deployment socket | Ref and deployment-approval policy |

Gate sockets are reserved even when empty. Ordinary towers cannot occupy routes or nodes.
Selecting a defence highlights valid tiles/sockets. Inspectors explain behaviour, real feature
mapping, and availability limits. Invalid placement leaves credits untouched and explains why.
Spatial range never allows a source scanner to become a production firewall.

## State and event contracts

`createGame({scenarioId, seed, sandbox, intensity, allArsenal})` validates the scenario and seed.
`resetGame` preserves event listeners but recreates map, queues, evidence, IDs, issue rewards,
random generator, debt, and history. UI reset clears selections and modal-delayed work is avoided.

Key state:

```js
{
  scenario, seed, random, map, status, time, wave, waveActive, waveTime,
  credits, hp, maxHp, units, towers, occupied, spawnQueue,
  history, exposures, rewarded, debt, debtTimer, updatePending,
  stats: { delivered, stopped, rejected, incidents, spent }
}
```

Transport fields include `id`, release `label`, `kind`, route/edge position, `issueId`, threat,
revealed/resolved state, revision, review/check evidence, repair work, digest/attestation,
hold reason, and update lineage. Hidden flaws do not have a red silhouette or threat-name inspector
before detection. A package convoy represents the consuming release, not an independent deployable.

History entries are immutable scalar snapshots with simulation time, event type, carrier/release,
threat, checkpoint and reason. Later repair cannot rewrite previous incidents.

Important events: `detected`, `held`, `patchSuggested`, `patchApplied`, `reviewed`, `rejected`,
`credentialRevoked`, `artifactBuilt`, `artifactVerified`, `stagingTested`,
`deploymentApproved`, `deployed`, `incident`, `updatePR`, `advisoryResolved`, `gameOver`.
Presentation receives separate `fire`, `place`, `upgrade`, `sell`, `baseHit` and feedback events.

The renderer recomputes the small authored board each frame instead of caching one mission's
background. Scenario changes therefore cannot retain stale paths. Simulation uses a seeded RNG;
audio and presentation variation never affect outcomes.

## Campaign, sandbox and persistence

Six missions progressively introduce credentials, merge/source controls, dependencies, build
trust, delivery identity and an integrated siege. Each retains the developer-to-production spine.
Sandbox exposes all maps without campaign unlocks and offers seed, standard/busy traffic, optional
full arsenal and an extra 150 engineering credits.

`progress.js` stores a versioned local record of completed campaign missions/best integrity,
language, mute and motion preferences. It validates saved structure and known IDs. Storage
denial, malformed data and failed writes produce visible warnings while permitting play.
There is no full mid-assault save system. Sandbox results do not unlock campaign missions.

## UX and access

- Pointer/touch placement, Tab/focusable controls, keyboard grid navigation and Enter placement.
- Position/zone/socket announcements and selected-unit/tower inspectors.
- Shapes, text and borders supplement colour; feature information is not hover-only.
- Pause, speed, local audio toggle and reduced-motion control covering Canvas and CSS.
- EN/JA strings in UI, world labels and feature/scenario content.
- Mission and result dialogs use native modal focus handling.
- Explicit operations list for holds, patch/rework, rejection and credential response.
- Local causal results timeline; no telemetry or remote data submission.

## Verification

Run `node --test tools/logic.test.mjs`, then `node tools/simulate.mjs`.
The fixed-seed strategy matrix includes layered defence, field repair without Push Protection or
Autofix, scanner-only, gate-only, cheap-tower spam, reject-all, careless bypass and no-build.
Reports include actual deliveries and remaining integrity. An unfinished run throws rather than
being counted as a normal defeat.

The browser harness exercises real construction, invalid placement, feature inspection, EN/JA,
audio/pause/speed/motion, source holds, manual/automatic patching, a full multi-route sandbox siege,
provenance, advisory updates, retry, keyboard controls, responsive layouts and local progress/errors.
Fast-forward calls the real simulation; it does not inflate credits/integrity or force victories.

Automated success is not a human-fun or learning-outcome claim. Observe unfamiliar players before
claiming the campaign is intuitive or educationally effective; rebalance pacing and feedback from
that evidence rather than adding more feature descriptions.

## Accuracy boundaries

The game models selected recognised secrets, supported code findings, known dependency advisories
and explicit authored trust mistakes. There is no universal unknown-malware or zero-day detector.
Autofix is not automatic incident recovery. A safe-looking scan is not proof of safety.
Provenance is not vulnerability freedom, and OIDC does not make an authorised unsafe job safe.
Health tests, credential response and production integrity are game abstractions.

Not every defence is part of the same paid product. GitHub Code Security, Secret Protection,
governance and Actions have distinct entitlement/configuration limits:
[Advanced Security overview](https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security),
[dependency review](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependency-review),
[artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations),
[OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect),
[environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments).
