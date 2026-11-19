# Demo notes and iteration backlog

Context for anyone (human or agent) continuing work on this project.

## Why this exists

Defend the Repo is the candidate end-state application for a live Copilot App demo
(about 40 minutes, hands-on). The intended flow is:

1. WorkIQ locates a prepared PowerPoint (and optionally meeting transcripts).
2. Copilot turns it into a technical design document.
3. Copilot builds a working browser game from that document.

The game is a static site (no backend) so it can be hosted on GitHub Pages. It doubles as a
GitHub Advanced Security story: each tower and enemy maps to a real feature or threat.

## Current state (prototype v1)

- About 2.3k lines: plain HTML, ES modules, Canvas 2D, procedural art and audio.
- 5 towers, 4 enemy types plus a boss, 10 waves, EN/JA UI.
- All tuning lives in `js/config.js`; adding a tower is one `TOWERS` entry.
- Verified: Playwright smoke test (19/19, no console errors) and the balance simulator.
- Balance: a decent player wins about 95% of runs; a casual player usually loses on waves 9-10.

## Known risks

- Balance depends on `tools/simulate.mjs`; re-run it after any change to towers, enemies or waves.
- `js/render.js` (about 500 lines) is the largest module and the main risk for a live rebuild.
- HUD and CSS polish take disproportionate time.
- Parallel agents must agree on the contracts first. `DESIGN-SUMMARY.md` defines them.
- A full from-scratch rebuild in about 25 minutes is not realistic. A reduced build (core loop,
  5 towers, 10 waves, simple shapes) is. Put the pre-tuned `config.js` numbers in the deck.

## Live-demo moments worth protecting

- "Add Push Protection": a single `TOWERS` entry (see the README) that appears everywhere
  (card, hotkey, tooltip, placement, upgrades).
- Tooltips that name the real GitHub feature behind each tower.
- JA/EN toggle (`L`).

## Improvement ideas (not started)

Add items here as they are picked up. Keep tuning changes in `js/config.js` and run the
simulator and smoke test before committing.

- [ ] Newest GitHub features as towers or events (for example Projects, image generation).
- [ ] Gameplay depth: tower targeting modes, more enemy types, a second map.
- [ ] Accessibility: colour-blind-safe palette, keyboard-only placement, reduced-motion option.
- [ ] Touch and mobile layout.
- [ ] Deploy to GitHub Pages from the repo root.
- [ ] CI: run `tools/simulate.mjs` and `tools/smoke_test.py` on pull requests.
