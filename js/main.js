// Boot: wires state, renderer, HUD, effects and audio; owns input and the main loop.
import { TOWERS, ENEMIES, WAVES } from './config.js';
import { createGame, resetGame, startWave, update, on } from './state.js';
import { placeTower, upgradeTower, upgradeCost, sellTower, towerAt } from './towers.js';
import { canBuild, inBounds } from './map.js';
import { createEffects } from './effects.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { loadSprites } from './sprites.js';
import { t, loc, getLang, setLang } from './i18n.js';

const STEP = 1 / 60;
const game = createGame();
const ui = { placing: null, placingDef: null, selected: null, hover: null, speed: 1, paused: false };
const fx = createEffects(game);
const audio = createAudio();
const canvas = document.getElementById('board');
const renderer = createRenderer(canvas, game, fx, ui);
loadSprites(TOWERS, ENEMIES);

const cancelPlacing = () => { ui.placing = null; ui.placingDef = null; };
const playable = () => game.status === 'ready' || game.status === 'playing';

const actions = {
  selectTower(type) {
    audio.unlock();
    if (!playable()) return;
    if (ui.placing === type) return cancelPlacing();
    if (game.credits < TOWERS[type].cost) { hud.toast(t('noCredits')); audio.play('error'); return; }
    ui.placing = type;
    ui.placingDef = TOWERS[type];
    ui.selected = null;
    audio.play('click');
  },
  startWave() {
    audio.unlock();
    startWave(game);
  },
  toggleSpeed() { ui.speed = ui.speed === 1 ? 2 : 1; audio.play('click'); },
  togglePause() { ui.paused = !ui.paused; },
  toggleMute() { hud.syncToggles(audio.toggleMute()); audio.unlock(); },
  toggleLang() { setLang(getLang() === 'en' ? 'ja' : 'en'); },
  upgrade() {
    if (!ui.selected || upgradeCost(ui.selected) == null) return;
    if (!upgradeTower(game, ui.selected)) { hud.toast(t('noCredits')); audio.play('error'); }
  },
  sell() {
    if (!ui.selected) return;
    sellTower(game, ui.selected);
    ui.selected = null;
  },
  begin() { audio.unlock(); audio.play('click'); hud.showOverlay(null); },
  restart() {
    resetGame(game);
    cancelPlacing();
    ui.selected = null;
    ui.paused = false;
    hud.refresh();
    hud.showOverlay(null);
  },
};

const hud = createHud(game, ui, actions);
hud.syncToggles(audio.isMuted());
hud.showOverlay('intro');

// ── game events → sound + banners ─────────────────────────────────────────────
on(game, 'fire', ({ kind }) => audio.play(kind));
for (const name of ['impact', 'kill', 'bossDown', 'baseHit', 'blink', 'emp', 'place', 'upgrade', 'sell']) {
  on(game, name, () => audio.play(name));
}
on(game, 'waveStart', ({ wave, def }) => {
  hud.banner(t('waveBanner', { n: wave }), loc(def.name), def.groups.some((g) => ENEMIES[g.enemy].boss) ? 'boss' : '');
  audio.play('waveStart');
});
on(game, 'spawn', ({ enemy }) => { if (enemy.def.boss) audio.play('bossAlarm'); });
on(game, 'waveCleared', ({ bonus, wave }) => {
  if (game.status === 'won') return;
  const next = WAVES[wave];
  hud.banner(t('cleared', { bonus }), next ? `${t('nextWave')}: ${loc(next.name)}` : '', 'ok');
  audio.play('waveCleared');
});
on(game, 'gameOver', ({ won }) => {
  audio.play(won ? 'win' : 'lose');
  cancelPlacing();
  setTimeout(() => game.status !== 'playing' && game.status !== 'ready' && hud.showOverlay(won ? 'win' : 'lose'), won ? 1800 : 1000);
});

// ── input ─────────────────────────────────────────────────────────────────────
canvas.addEventListener('mousemove', (ev) => {
  const tile = renderer.tileFromEvent(ev);
  ui.hover = inBounds(tile.col, tile.row) ? tile : null;
  canvas.style.cursor = ui.placing ? 'crosshair' : ui.hover && towerAt(game, ui.hover.col, ui.hover.row) ? 'pointer' : 'default';
});
canvas.addEventListener('mouseleave', () => { ui.hover = null; });
canvas.addEventListener('contextmenu', (ev) => { ev.preventDefault(); cancelPlacing(); ui.selected = null; });
canvas.addEventListener('click', (ev) => {
  audio.unlock();
  if (!playable()) return;
  const { col, row } = renderer.tileFromEvent(ev);
  const existing = towerAt(game, col, row);
  if (ui.placing) {
    if (existing) { cancelPlacing(); ui.selected = existing; return; }
    if (!canBuild(game, col, row)) { hud.toast(t('blocked')); audio.play('error'); return; }
    if (game.credits < ui.placingDef.cost) { hud.toast(t('noCredits')); audio.play('error'); return; }
    placeTower(game, ui.placing, col, row);
    if (!ev.shiftKey || game.credits < ui.placingDef.cost) cancelPlacing();
    return;
  }
  ui.selected = existing;
});

window.addEventListener('keydown', (ev) => {
  if (ev.target.closest?.('input, textarea')) return;
  const k = ev.key.toLowerCase();
  const tower = Object.entries(TOWERS).find(([, d]) => d.hotkey === ev.key);
  if (tower) return actions.selectTower(tower[0]);
  if (k === ' ') { ev.preventDefault(); if (document.getElementById('overlay').classList.contains('show')) return; actions.startWave(); }
  else if (k === 'f') actions.toggleSpeed();
  else if (k === 'p') actions.togglePause();
  else if (k === 'm') actions.toggleMute();
  else if (k === 'l') actions.toggleLang();
  else if (k === 'u') actions.upgrade();
  else if (k === 's') actions.sell();
  else if (k === 'escape') { cancelPlacing(); ui.selected = null; }
});

window.addEventListener('resize', () => renderer.resize());
document.fonts?.ready.then(() => renderer.resize());

// ── main loop (fixed timestep, speed multiplier) ─────────────────────────────
let lastTs = performance.now();
let acc = 0;
function frame(ts) {
  const real = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!ui.paused) acc += real * ui.speed;
  let steps = 0;
  while (acc >= STEP && steps < 32) {
    update(game, STEP);
    fx.update(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps >= 32) acc = 0;
  const boss = game.enemies.some((e) => e.def.boss);
  audio.setIntensity(game.status !== 'playing' ? 0 : boss ? 2 : game.waveActive ? 1 : 0);
  renderer.draw(ts / 1000);
  hud.sync();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy for debugging and automated smoke tests.
window.__dtr = { game, ui, actions, fx };
