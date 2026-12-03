# Defend the System

**Keep shipping. Hold the line.** A browser strategy game about defending software's journey
from a developer's workstation to production. Formerly **Defend the Repo**.

Healthy releases share the routes with secret smugglers, vulnerable packages, rogue mergers,
runner hijackers, and artifact impostors. Place GitHub security tools where they belong:
scanners in SDLC zones, gates at trust boundaries, and repair drones beside pull requests.
Win by shipping enough clean releases **and** surviving every assault. Blocking everything loses.

Plain HTML, ES modules, Canvas 2D, and procedural art/audio. No backend, build step, framework,
CDN, account, cloud credentials, live repository access, or analytics. Fonts are vendored.

## Run

```bash
python3 -m http.server 8000 --bind 127.0.0.1
# Open http://localhost:8000/
```

Use an HTTP server rather than `file://` for ES modules. Pushes to `main` deploy to GitHub Pages
via `.github/workflows/pages.yml`, which runs the logic tests and publishes only `index.html`,
`css/`, `js/`, and `assets/` (Settings → Pages → Source: **GitHub Actions**). All application
paths are relative.

## Play

Choose **Campaign** for six progressively unlocked missions, or **Sandbox** to access every map
immediately. Sandbox has a selectable seed, traffic intensity, full/scenario arsenal, and an
extra engineering grant. Sandbox wins do not unlock campaign progress.

1. Read the release objective and incoming assault.
2. Select a defence. Valid zone tiles or the matching gate socket light up.
3. Place complementary tools, then launch the assault.
4. Repair held shipments, rotate detected exposed keys, and let normal reviews/checks run.
5. Fund upgrades with clean deployments. Survive the last assault and meet the shipping quota.

| Input | Action |
| --- | --- |
| Click/tap a defence, then a highlighted tile/socket | Build |
| `1`–`7` | Select the corresponding labelled defence |
| Shift-click / Shift-Enter | Keep placing the same defence |
| Click a tower | Inspect feature details, upgrade, or sell |
| `U` / `S` | Upgrade once / sell for 70% of spending |
| Tab to the board, arrow keys, Enter | Aim and place/select without a mouse |
| Right-click / `Esc` | Cancel selection |
| `Space` | Launch the next assault |
| `P` / `F` | Pause / 1x–2x speed |
| `M` / `L` | Sound / English–Japanese |

Use **Operations** below the board for explicit hold reasons and rework/rejection controls.
Routine reviews, checks, secret removal after a blocked push, builds, and deployment approvals are
automated; there is no per-PR approval chore. Rework costs 8 engineering credits.
On narrow screens the board scrolls horizontally instead of shrinking its targets.
Reduced motion covers Canvas effects and CSS. Feature details are available by keyboard and touch,
not only on hover. Local progress/preferences persist when browser storage is available; failures
are shown explicitly.

## The battlefield

```text
Workstation -> push -> branch -> PR -> merge -> main -> CI build
                               ^                       |
OSS dependency changes --------+                       v
External contributions --------+                  Artifact -> verify
OSS package downloads -------------------> CI          |
                                                       v
Production <---- deployment gate <---- staging <--------+
```

Dependency changes and package downloads are different routes. A package convoy represents the
release consuming that package, not an independently deployable source package.
Late advisories produce dependency debt; a Dependabot update PR must pass through the delivery
pipeline before that debt disappears.

| Mission | New pressure |
| --- | --- |
| First Shipment | Secret prevention versus detection and credential response |
| Merge Under Fire | CodeQL, Autofix, review/check enforcement, direct-push raiders |
| Dependency Storm | Dependency review versus advisory-driven Dependabot updates |
| Factory Intrusion | External contributions, package downloads, minimal privileges, pinned actions |
| Release Lockdown | Artifact identity, OIDC, environment approval, actual deployment |
| System Siege | Combined routes, late advisories, and a flaw requiring manual rework |

## Features, not interchangeable guns

- **Push Protection** prevents recognised secrets entering the repository. **Secret Scanning**
  detects exposed credentials; detection or deleting code does not revoke them.
- **CodeQL** supplies source findings. **Rulesets** enforce configured review/check requirements.
  Neither is a universal detector or runtime firewall.
- **Copilot Autofix** suggests eligible patches. Applied patches invalidate old evidence and rerun
  review/checks; it never heals production directly. Some findings need manual rework.
- **Dependency Review** checks introduced dependency changes against known advisories.
  **Dependabot** addresses already-present dependency vulnerabilities with update PRs.
- **Least Privilege** contains build-job powers; **Pinned Actions** prevent mutable-reference
  substitution. Neither makes arbitrary workflow code safe.
- **Artifact Attestations** bind build provenance to a digest. **Provenance Verification** enforces
  expected identity downstream. A valid attestation does not mean vulnerability-free software.
- **OIDC** models scoped, short-lived cloud access with restrictive trust. **Environments** enforce
  release-ref and deployment-review requirements. Staging health tests are separate workflow tests.

This is a local game, not a feature configurator or a complete attack simulator. Manual incident
response, staging tests, and integrity are game abstractions. Not all these controls are paid
Advanced Security features: Code Security, Secret Protection, repository governance, and Actions
have different availability and configuration requirements.

## Project structure

```text
index.html / css/style.css   responsive shell, dialogs, HUD, accessible controls
js/config.js                defence/threat tuning and SDLC zones
js/scenarios.js             authored routes, nodes, six missions, objectives
js/map.js                   edge geometry and shared placement validation
js/state.js                 seeded simulation, assaults, reset and mission outcomes
js/traffic.js               shipments, gate queues, evidence, repairs, builds and deployment
js/enemies.js               detection, credential exposure, incidents, immutable history
js/towers.js                placement, upgrades, selling and stage-compatible coverage
js/render.js / effects.js    procedural network board, convoys and event-driven effects
js/hud.js / main.js          campaign/sandbox, inspectors, input and fixed-step loop
js/i18n.js / progress.js     EN/JA content and validated local progress
js/audio.js / sprites.js     procedural audio and optional sprite hook
tools/logic.test.mjs         focused simulation regressions
tools/simulate.mjs           seeded balance strategies using the real engine
tools/smoke_test.py          browser acceptance flows
```

Logic modules do not access the DOM. New defences can reuse a placement/visual pattern, but new
security semantics require an explicit checkpoint behaviour and tests; they are not merely another
damage multiplier. See [DESIGN-SUMMARY.md](DESIGN-SUMMARY.md) for contracts and
[demo notes](docs/DEMO-NOTES.md) for walkthroughs and limitations.

## Validation

```bash
node --test tools/logic.test.mjs
node tools/simulate.mjs                         # 20 seeds x 8 strategies x 6 missions
node tools/simulate.mjs field-repair --seeds=20  # alternative viable build

# Optional browser-test setup; the game itself has no dependencies.
python3 -m venv .venv
.venv/bin/python -m pip install playwright
.venv/bin/python -m playwright install chromium
# With the static server running:
.venv/bin/python tools/smoke_test.py http://localhost:8000/
```

The simulator fails on unfinished runs, inadequate layered/recovery win rates, or victories for
reject-all/no-build strategies. Fixed-seed results are reproducible. These scripted checks validate
rules and baseline balance, **not** evidence that unfamiliar human players find the game intuitive.
