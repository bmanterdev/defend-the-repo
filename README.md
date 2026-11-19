# Defend the Repo

A neon tower-defense game in the browser. Threats stream from the **Internet** toward your
`main` branch, and you hold the line with GitHub's security features as towers: Secret
Scanning, Dependabot, CodeQL, Branch Protection and Copilot Autofix.

It is a static site: plain HTML, ES modules and Canvas 2D. There is no backend, no build step
and no CDN, and all art and sound are procedural.

![Defend the Repo, wave 7](docs/screenshot.png)

## Run it

```bash
cd defend-the-repo
python3 -m http.server 8000
# open http://localhost:8000
```

You need a local server because ES modules don't load from `file://`. Any static server works.

**Deploy to GitHub Pages:** push the folder as-is and enable Pages on the branch root. Nothing
needs building, and all paths are relative.

## How to play

Enemies follow the glowing path from the **INTERNET** gate to the `main` vault. Each enemy
that reaches the vault costs base HP. You lose at 0 HP and win by surviving all 10 waves.

| Input | Action |
|---|---|
| `1`–`5` or click a card | Select a tower to build |
| Click a tile beside the path | Place it (Shift-click places several) |
| Right-click / `Esc` | Cancel placement or deselect |
| Click a tower | Inspect it, then upgrade (`U`) or sell (`S`, 70% refund) |
| `Space` | Start the next wave |
| `F` / `P` | 1x/2x speed, pause |
| `M` / `L` | Mute, English/日本語 |

Hover a tower card to see its role, stats and a one-line description of the real GitHub
feature.

### Towers

| Tower | Cost | Behaviour |
|---|---|---|
| Secret Scanning | 55 | Instant hit, ×3 damage vs Leaked Secrets |
| Dependabot | 85 | Slow homing shot that permanently strips armor |
| CodeQL | 130 | Long-range piercing beam |
| Branch Protection | 70 | Slow aura plus a periodic stun pulse ("review required") |
| Copilot Autofix | 120 | Repairs base HP during waves |

### Threats

Leaked Secret (fast, fragile) · Vulnerable Dependency (armored tank) · Supply-chain Trojan
(splits into 3 payloads) · Token Thief (blinks ahead along the path) · **Zero-day** boss on
wave 10 (8000 HP, EMP pulse that disables nearby towers).

## Project structure

```
index.html          layout shell (top bar, board, sidebar, overlays)
css/style.css       dark neon theme
js/
  config.js         ALL tuning data: grid, path, economy, TOWERS, ENEMIES, WAVES
  events.js         tiny event bus (on / emit) — logic → presentation
  map.js            path geometry, pointAt(dist), build rules
  state.js          game state, waves, fixed-step update()
  enemies.js        spawn, movement, abilities (split / blink / EMP), damage + armor
  towers.js         place / upgrade / sell, one behaviour per tower `kind`
  render.js         procedural Canvas 2D drawing (board, towers, enemies, beams)
  effects.js        particles, floating numbers, screen shake (listens to events)
  hud.js            DOM HUD: stats, tower cards, tooltips, inspector, overlays
  i18n.js           EN / JA strings
  audio.js          procedural Web Audio SFX + adaptive music
  sprites.js        optional sprite loader (assets/ hook)
  main.js           boot, input, actions, main loop
assets/             vendored fonts + optional sprites (see assets/README.md)
tools/
  simulate.mjs      headless balance simulator (Node)
  smoke_test.py     end-to-end browser test (Playwright)
```

Logic modules (`config`, `events`, `map`, `state`, `enemies`, `towers`) never touch the DOM.
That keeps them testable in Node and means presentation and logic can be built in parallel.

## Add a tower in one entry

Every tower is data. Add an entry to `TOWERS` in `js/config.js` that reuses an existing `kind`
(`hitscan`, `projectile`, `beam`, `aura`, `support`). The card, hotkey, tooltip, placement and
upgrades all appear automatically:

```js
pushProtection: {
  name: { en: 'Push Protection', ja: 'プッシュ保護' },
  feature: {
    en: 'Blocks commits containing secrets before they ever reach the repository.',
    ja: 'シークレットを含むコミットを、リポジトリに届く前にブロックします。',
  },
  role: { en: 'Rapid instant hits, short range.', ja: '高速の即着弾、短射程。' },
  kind: 'hitscan', icon: 'lock', color: '#b388ff', hotkey: '6', cost: 60,
  levels: [
    { range: 2.0, rate: 3.0, damage: 6 },
    { upgradeCost: 70, range: 2.3, rate: 4.0, damage: 10 },
  ],
},
```

An icon name with no procedural drawing falls back to a letter glyph. To add custom art, drop a
PNG into `assets/sprites/` and add a `sprite: 'assets/sprites/<name>.png'` field (see
`assets/README.md`).

## Balance and tests

```bash
node tools/simulate.mjs             # 20 runs × 4 player strategies, headless
node tools/simulate.mjs decent -v   # per-wave log for one strategy
node tools/simulate.mjs --hp=1.2    # try all waves with +20% enemy HP

# browser smoke test (needs Python Playwright + Chrome/Chromium) with a server running
python tools/smoke_test.py http://localhost:8000/ ./shots
```

Current tuning, from `simulate.mjs` with 20 runs each:

- A **decent** player who builds varied towers and upgrades wins 95–100% of runs.
- A **casual** player wins about 30% and usually falls on wave 9 or 10.
- **Cheapest-tower spam** always dies on wave 8.
- **Random placement** dies between waves 2 and 8.

The smoke test does the following and fails if the page logs any console or network error:

- loads the page and opens a tooltip
- places towers and checks that the path can't be built on
- plays wave 1 to the end
- upgrades and sells a tower
- toggles JA/EN, mute and speed
- fast-forwards to the end screen and restarts

See [DESIGN-SUMMARY.md](DESIGN-SUMMARY.md) for the rebuild spec and
[docs/DEMO-NOTES.md](docs/DEMO-NOTES.md) for demo context, known risks and the improvement
backlog.
