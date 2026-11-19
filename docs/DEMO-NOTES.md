# Demo notes: Defend the System

## What changed

The original prototype was an Internet-to-main damage race. The current game is a secure-delivery
strategy game: friendly releases and compromised cargo share a multi-route SDLC, with actual builds,
artifacts, staging and production. Defence must preserve shipping, not merely destroy traffic.

Keep the demo game-first. Show a convoy, a cause, a response, and a release before opening any
feature explanations. The real-world details remain available in the tower inspector.

## Short walkthrough

1. Run the static server and select **First Shipment**.
2. Place Push Protection on the PUSH socket and Environments on DEPLOY. Optionally add Secret
   Scanning near BRANCH to contrast detection/recovery with prevention.
3. Launch the assault. Secret smugglers are intercepted, the developer removes the secret,
   and cleaned cargo rejoins delivery.
4. Follow a shipment through main, CI, artifact registry, staging, deployment review and production.
   Show that clean releases earn engineering credits.
5. After victory, open the timeline and continue to **Merge Under Fire**.

## Source-control combo

Place CodeQL near PR/MERGE, Rulesets at MERGE, Dependency Review nearby and Autofix within MERGE range.
CodeQL reveals a source flaw; the gate holds the failing check; a drone suggests a patch; old
evidence is invalidated and review/checks repeat before delivery.

For contrast, omit Autofix and use **Rework + recheck** on the held convoy. Or omit the ruleset:
the scanner's finding alone does not prevent an unsafe merge.

## Supply-chain and deployment demo

Use **Sandbox** to open later maps without completing the campaign. Leave full arsenal enabled.

- **Dependency Storm:** declared dependency changes enter through PRs. When the second assault
  discloses an advisory on an existing release, Dependabot opens an update PR. Debt persists until
  that update actually deploys.
- **Factory Intrusion:** external contributions and build-time package downloads are distinct
  routes. Source analysis cannot substitute for build trust boundaries.
- **Release Lockdown:** generate attestations near CI BUILD and verify them at VERIFY. Showing
  only the generator is deliberately insufficient. OIDC and Environments guard different aspects
  of deployment.
- **System Siege:** show all routes together and respond to manual-only code rework in the last
  assault. It replaces the prototype's arbitrary giant EMP boss.

Routine checks/reviews are automatic. The player manages placement and exceptional decisions,
not a per-PR approval queue. Pause freely to explain a visual moment.

## Adding content safely

- Shared tuning/feature descriptions: `js/config.js`.
- Nodes, authored routes, arsenal and mission batches: `js/scenarios.js`.
- Placement: `js/map.js`; checkpoint coverage: `js/towers.js`.
- Feature semantics/evidence: `js/traffic.js`; exposures/incidents: `js/enemies.js`.
- Keep new strings bilingual and feature claims bounded.

A visual variant can reuse data-driven cards, but a new semantic feature is not automatically
correct just because it reuses a tower icon or generic damage behaviour. Add a focused rule test
that would fail if its enforcement/detection/remediation relationship were wrong.

## Validation and current limits

Use the commands in the README. The seeded simulator covers two viable layered/recovery builds
and six deliberately weaker strategies. Reject-all and no-build cannot win the matrix.
Early missions intentionally permit mistakes; scanner-only or bypass play may barely survive
some of them rather than being artificially prohibited.

The browser harness includes direct-input construction/repair and complete secure deployments.
Its fast-forward mode calls the normal fixed-step engine; it does not force success.

Human playtesting remains important and is not replaced by scripted win rates. In particular:

- Are the route origins and gate hold reasons understandable without a lecture?
- Does repairing viable cargo feel better than rejecting it?
- Are routine build/review animations readable without cluttering Operations?
- Is the extra strategic depth still enjoyable when playing at normal speed?
- Are labels and controls usable on tablet screens and with keyboard-only input?

The missions use compact authored examples, not real source scanning or production integrations.
There is no general malware detection, live threat feed, runtime firewall, multiplayer, backend,
or account integration. GitHub feature availability varies; governance and Actions controls are not
all paid Advanced Security features.

`docs/screenshot.png` is retained as a historical image of the original prototype, not a screenshot
of the current game. Generate any new media from the current application rather than presenting
that image as the new SDLC view.
