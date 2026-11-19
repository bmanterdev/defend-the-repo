# Defend the Repo: Design Summary (rebuild spec)

This is the minimum spec Copilot needs to rebuild the game from scratch. Every number here
matches the reference prototype's `js/config.js`.

## 1. Concept

A browser tower-defense game. Attacks stream from the **Internet** gate along a fixed path
toward the **`main` vault**. The player places **GitHub security features as towers** beside
the path. Each tower and enemy maps to a real security concept, so the game also works as a
GitHub Advanced Security story.

**Tech constraints**
- Static site: `index.html`, ES modules and Canvas 2D.
- No backend, build step, framework or CDN.
- Must run with `python3 -m http.server` and deploy as-is to GitHub Pages.
- All art is procedural (shapes, glow, particles) in a dark neon style. `assets/sprites/` is
  an optional hook for PNGs.
- All tuning lives in one file, `js/config.js`. **Adding a tower is a one-entry change.**

## 2. Rules

| Rule | Value |
|---|---|
| Grid | 20 × 12 tiles, 48 px each (canvas 960 × 576, scaled to fit) |
| Path waypoints (col,row) | (-1,2) → (3,2) → (3,9) → (8,9) → (8,2) → (13,2) → (13,9) → (17,9) → (17,5) → (18,5) = vault |
| Base HP / starting credits | 20 / 300 |
| Waves | 10, started manually with the **Start Wave** button or Space |
| Build | Any in-bounds tile that isn't path or occupied. One tower per tile |
| Upgrade | Each tower has 2 levels (one upgrade) |
| Sell | Refunds 70% of the total spent |
| Income | Kill reward per enemy, plus a wave-clear bonus |
| Armor | `dealt = max(dmg − armor, dmg × 0.2)` |
| Targeting | "First": the enemy furthest along the path within range |
| Leak | An enemy reaching the vault subtracts its `damage` from base HP |
| Lose | HP ≤ 0 |
| Win | Wave 10 cleared |
| Speed | 1x / 2x toggle, plus pause. Fixed 1/60 s simulation step × speed |

## 3. Towers

Ranges are in tiles and rates are shots per second. Level 2 values are after the upgrade.

| Tower (hotkey) | `kind` | Cost | Lv1 | Upgrade → Lv2 | GitHub feature (tooltip line) |
|---|---|---|---|---|---|
| Secret Scanning (1) | hitscan | 55 | range 2.5, rate 1.6, dmg 9, ×3 vs Leaked Secret | 75 → range 2.9, rate 2.2, dmg 17 | Detects leaked credentials and blocks them at push time with push protection. |
| Dependabot (2) | projectile | 85 | range 2.7, rate 0.75, dmg 26, shred 3, speed 7 | 95 → range 3.0, rate 0.95, dmg 48, shred 5 | Finds vulnerable dependencies and opens PRs to update them. |
| CodeQL (3) | beam | 130 | range 4.3, rate 0.45, dmg 48, width 0.4 | 140 → range 5.0, rate 0.6, dmg 85, width 0.5 | Semantic analysis that queries code like data to find vulnerabilities. |
| Branch Protection (4) | aura | 70 | range 1.6, slow 40%, stun 0.7 s every 4 s | 80 → range 1.9, slow 55%, stun 1.0 s every 3 s | Rulesets require reviews and passing checks before merging to main. |
| Copilot Autofix (5) | support | 120 | +1 base HP every 13 s (during waves) | 110 → every 7 s | AI-generated fixes for code scanning alerts, suggested in the PR. |

**Behaviour by `kind`** (implemented once in `towers.js`)

| `kind` | Behaviour |
|---|---|
| `hitscan` | Instant damage to the target. |
| `projectile` | Homing bolt that retargets if its target dies. On impact it permanently reduces armor by `shred`. |
| `beam` | A line of length `range` toward the target that damages **every** enemy within `width/2`. |
| `aura` | Constant slow on enemies in range. Every `pulseEvery` seconds it stuns them. The boss is immune to stun and takes half the slow. |
| `support` | Heals the base on a timer while a wave is active. |

Each tower entry has these fields: `name{en,ja}`, `feature{en,ja}`, `role{en,ja}`, `kind`,
`icon`, `color`, `hotkey`, `cost` and `levels[2]` (level 2 also has `upgradeCost`).

## 4. Enemies

`radius` is in tiles. HP is multiplied by the wave's `hpMult`, except for the boss.

| Enemy | HP | Speed | Armor | Reward | Leak dmg | Special |
|---|---|---|---|---|---|---|
| Leaked Secret | 26 | 2.3 | 0 | 4 | 1 | Fast, fragile |
| Vulnerable Dependency | 150 | 0.75 | 6 | 11 | 2 | Armored tank (counter: Dependabot shred) |
| Supply-chain Trojan | 100 | 1.0 | 2 | 8 | 2 | On death, splits into 3 Malicious Payloads |
| Malicious Payload | 20 | 1.7 | 0 | 2 | 1 | Spawned by Trojan |
| Token Thief | 62 | 1.15 | 0 | 8 | 2 | Every 3.2 s, jumps 2.2 tiles ahead along the path |
| **Zero-day** (boss) | 8000 | 0.42 | 5 | 0 | 20 (instant loss) | Every 7 s an EMP disables towers within 2.4 tiles for 2.5 s |

## 5. Waves

Each group is `count × enemy`, with `gap` seconds between spawns, starting `delay` seconds
into the wave.

| # | Name | hpMult | Bonus | Groups |
|---|---|---|---|---|
| 1 | Recon | 1.0 | 30 | 10 leak @0.9 |
| 2 | Credential Stuffing | 1.1 | 35 | 14 leak @0.6; 3 thief @2 (+5 s) |
| 3 | Outdated Packages | 1.4 | 40 | 4 vuln @2.5; 10 leak @0.7 (+3 s) |
| 4 | Supply Chain Attack | 1.7 | 45 | 5 trojan @2.5; 8 leak @0.6 (+6 s) |
| 5 | Token Heist | 2.25 | 50 | 10 thief @1.2; 3 vuln @2.5 (+4 s) |
| 6 | Dependency Hell | 2.8 | 55 | 8 vuln @1.6; 4 trojan @2.5 (+5 s) |
| 7 | Combined Assault | 3.4 | 60 | 20 leak @0.35; 6 thief @1.4 (+3 s); 4 trojan @2.2 (+8 s) |
| 8 | Armored Advance | 4.1 | 70 | 12 vuln @1.2; 8 thief @1.2 (+6 s) |
| 9 | Swarm | 4.9 | 80 | 10 trojan @1.2; 25 leak @0.3 (+4 s); 8 thief @1 (+10 s) |
| 10 | Zero-day | 5.2 | 0 | 6 vuln @1.5; 20 leak @0.4 (+3 s); **1 zeroday** (+8 s); 6 thief @1.5 (+12 s) |

**Balance target:** a decent player wins, but waves 8–10 can kill a sloppy build. Measured
with the headless simulator over 20 runs per strategy:

- A decent mixed build wins 95–100% of runs.
- A casual build wins about 30%.
- Cheapest-tower spam dies on wave 8.
- Random placement dies on waves 2–8.

## 6. Look, feel and UI

- **Style.** A dark "SOC war-room" look:
  - Background `#05070d` with a faint grid and drifting code/CVE text.
  - The path is a glowing cyan circuit trace. Each tower and enemy has its own neon colour.
  - The vault is a pulsing hex labelled `main`.
- **Juice:**
  - Particles on hit and kill, plus floating damage numbers.
  - Screen shake when the base is hit.
  - Visible beam, bolt and pulse rings for each attack.
  - A blink trail for Token Thief, an EMP shockwave for the boss, and a heal pulse for Autofix.
- **HUD:**
  - Top bar: credits, wave `n/10` and the base HP bar, plus speed, mute and language toggles.
  - Sidebar: tower cards with icon, cost and hotkey (greyed out when unaffordable).
  - Inspector for the selected tower: stats, upgrade and sell.
  - "Incoming" preview of the next wave's enemies, and a big **Start Wave** button.
  - Wave banners. Intro, win and lose overlays with **Restart**.
- **Tooltip** on each tower card: name, role line, the **GitHub feature line** and stats.
- **Placement:** a ghost tower with its range ring, green on valid tiles and red on invalid ones.
- **i18n:** EN/JA toggle for all UI text, saved to localStorage. Config strings are `{en, ja}`.
- **Audio:** procedural Web Audio with no files:
  - Per-tower fire sounds, kill and leak sounds, and wave stings.
  - A low adaptive drone that intensifies with the number of enemies.
  - A mute button.

## 7. Module breakdown and contracts

The **logic modules have no DOM**. Communication goes logic → presentation through an event
bus. The presentation modules only read `game`.

| Module | Responsibility | Key exports |
|---|---|---|
| `config.js` | All data in §2–§5 | `GRID, PATH, ECONOMY, TOWERS, ENEMIES, WAVES` |
| `events.js` | Event bus stored on `game.listeners` | `on(game,type,fn)`, `emit(game,type,data)` |
| `map.js` | Path polyline in tile units, build rules | `buildPath()`, `pointAt(path, dist)→{x,y,angle}`, `canBuild(game,c,r)`, `isPathTile` |
| `state.js` | Game object, waves, fixed-step tick | `createGame()`, `resetGame(game)`, `startWave(game)`, `update(game, dt)`, `nextWavePreview(game)` |
| `enemies.js` | Spawn, move, abilities, damage/armor, leaks | `spawnEnemy`, `damageEnemy`, `updateEnemies` |
| `towers.js` | Place, upgrade, sell; `BEHAVIOURS[kind]` | `placeTower`, `upgradeTower`, `sellTower`, `towerAt`, `updateTowers`, `updateProjectiles` |
| `render.js` | Canvas drawing of all world objects | `createRenderer(canvas, game, fx, ui)→{draw, resize, tileFromEvent}`, `drawIcon`, `drawEnemyShape` |
| `effects.js` | Particles, floaters, shake; subscribes to events | `createEffects(game)→fx{particles, lines, rings, texts, shake, update(dt)}` (render draws it) |
| `hud.js` | DOM HUD, cards, tooltip, inspector, overlays | `createHud(game, ui, actions)→{sync, banner, toast, showOverlay}` |
| `i18n.js` | Strings and language switch | `t(key, vars)`, `loc({en,ja})`, `setLang`, `onLangChange` |
| `audio.js` | Procedural SFX and music | `createAudio()→{play(name), unlock(), toggleMute(), isMuted(), setIntensity(v)}` |
| `main.js` | Boot, input, actions, rAF loop | — |

**`game` state shape**

```js
{
  status: 'ready' | 'playing' | 'won' | 'lost',
  credits, hp, maxHp,
  wave, waveActive, waveTime,
  time, enemies[], towers[], projectiles[], spawnQueue[],
  occupied: Map, path, stats: { kills, leaks, spent },
}
```

- **Enemy objects:** `{type, def, hp, maxHp, armor, speed, dist, x, y, slow, stunUntil, alive}`.
- **Tower objects:** `{type, def, level, col, row, x, y, cooldown, timer, disabledUntil, spent, angle}`.

**Update order per tick:** spawn due enemies → `updateTowers` → `updateEnemies` (move, blink,
EMP, leak) → `updateProjectiles` → check for wave cleared (bonus) and win.

**Events:** `reset`, `waveStart{wave,def}`, `waveCleared{wave,bonus}`, `spawn`,
`hit{enemy,amount}`, `kill{enemy}`, `bossDown`, `baseHit{amount}`, `gameOver{won}`,
`place`, `upgrade`, `sell`, `fire{tower,kind,…}`, `impact`, `heal`, `blink{from,to}`, `emp`.

## 8. Parallel work packages

Build **WP-A first**: about 5 minutes, it fixes the contracts. B–E then run in parallel
against those contracts, and each package owns its own files, so there are no merge conflicts.

| WP | Files | Delivers | Depends on |
|---|---|---|---|
| **A: Core and data** | `config.js`, `events.js`, `map.js`, `state.js`, `index.html` skeleton | All §2–§5 data, the event bus, the path math, the wave/tick loop and DOM element IDs | — |
| **B: Combat logic** | `enemies.js`, `towers.js` | Movement, split/blink/EMP, armor, 5 tower kinds, place/upgrade/sell | A |
| **C: Rendering and FX** | `render.js`, `effects.js` | Board, path, vault, towers, enemies, attacks, particles, placement ghost | A (reads state, listens to events) |
| **D: HUD and UI** | `hud.js`, `i18n.js`, `css/style.css`, `main.js` | Top bar, cards from `TOWERS`, tooltip, inspector, overlays, input, loop | A |
| **E: Audio and QA** | `audio.js`, `tools/simulate.mjs`, `tools/smoke_test.py` | SFX and music on events; headless balance sim; browser smoke test | A, then B for the sim |

## 9. Acceptance criteria

1. `python3 -m http.server` then opening `/` shows the board, HUD and intro with **0 console
   errors**.
2. Selecting a tower (card or hotkey) and clicking a non-path tile places it and deducts its
   cost. Path tiles and occupied tiles are rejected.
3. **Start Wave** spawns the configured enemies. Towers fire visibly. Kills add their reward,
   and clearing the wave adds its bonus.
4. All 5 tower behaviours and all 5 enemy specials (armor, split, blink, boss HP and EMP) work
   as in §3–§4.
5. Upgrade (once) and sell (70%) work from the inspector.
6. Base HP drops on leaks. 0 HP shows the lose screen; clearing wave 10 shows the win screen.
   **Restart** fully resets.
7. 1x/2x speed, mute and EN/JA toggles work. Each tooltip shows the GitHub feature line.
8. **Adding one entry to `TOWERS`** gives a new card, hotkey, tooltip and working tower with no
   other code changes.
9. Balance: a reasonable mixed build can win, and spamming the cheapest tower loses by wave 8–9.

## 10. Live-demo moments

- **"Add a tower" (about 1 minute):** ask Copilot to add *Push Protection*. It is one
  `TOWERS` entry (`kind: 'hitscan'`, hotkey 6), and it shows up on reload.
- **Re-balance:** "Wave 9 is too hard". Copilot edits `hpMult` in `config.js` and runs
  `node tools/simulate.mjs` to prove the change.
- **Localise:** toggle 日本語, which shows that all strings are data.

## 11. Scope cuts if time is short

Cut in this order, keeping the core loop:

1. Audio
2. JA strings
3. Sprite hook
4. Boss EMP
5. Token Thief blink
6. Speed toggle
7. Fancy FX (keep simple circles and lines)

The minimum still worth demoing:

- path, 5 towers and 10 waves
- the HUD (credits, wave, HP, Start Wave)
- the win and lose screens
- tooltips with the GitHub feature line
