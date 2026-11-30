import { GRID, TOWERS, THREATS, ZONES } from './config.js';
import { SCENARIOS } from './scenarios.js';
import { createGame, resetGame, startWave, update, on } from './state.js';
import { placeTower, upgradeTower, sellTower, towerAt } from './towers.js';
import { placementReason, inBounds } from './map.js';
import { reworkUnit, rejectUnit } from './traffic.js';
import { rotateKeys } from './enemies.js';
import { createEffects } from './effects.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { loadProgress, saveProgress } from './progress.js';
import { loadSprites } from './sprites.js';
import { t, loc, getLang, setLang } from './i18n.js';

let storage;
try { storage = window.localStorage; }
catch (error) { console.warn('Local progress storage unavailable:', error.message); }
const loaded = loadProgress(storage);
const progress = loaded.data;
setLang(progress.lang);
const game = createGame();
const ui = {
  placing: null, selected: null, unitId: null, hover: null,
  speed: 1, paused: false, menuOpen: false, result: false,
  muted: progress.muted, reduced: progress.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches,
};
const canvas = document.getElementById('board');
const fx = createEffects(game);
const renderer = createRenderer(canvas, game, fx, ui);
const audio = createAudio({ muted: ui.muted });
let hud;

function warning(key) {
  if (!key) return;
  const el = document.getElementById('storage-warning');
  el.hidden = false; el.textContent = t(key);
  console.warn(t(key));
}
function persist() {
  Object.assign(progress, { lang: getLang(), muted: ui.muted, reduced: ui.reduced });
  warning(saveProgress(storage, progress));
}
function clearSelection() { ui.placing = ui.selected = ui.unitId = ui.hover = null; }
const playable = () => ['ready', 'playing'].includes(game.status) && !ui.menuOpen;
const actions = {
  launch(id, options = {}) {
    resetGame(game, { scenarioId: id, sandbox: false, allArsenal: false, ...options });
    clearSelection(); ui.paused = false; ui.speed = 1;
    hud.refresh(); audio.unlock();
  },
  selectTower(type) {
    if (!playable() || !game.scenario.arsenal.includes(type)) return;
    ui.placing = ui.placing === type ? null : type; ui.selected = ui.unitId = null;
    if (ui.placing) hud.boardStatus(`${t('placing')}: ${loc(TOWERS[type].name)}. ${loc(TOWERS[type].role)}`);
    audio.unlock(); audio.play('click');
  },
  startWave() { if (playable()) { audio.unlock(); startWave(game); } },
  toggleSpeed() { ui.speed = ui.speed === 1 ? 2 : 1; },
  togglePause() { ui.paused = !ui.paused; },
  toggleMute() { ui.muted = audio.toggleMute(); audio.unlock(); persist(); },
  toggleLang() { setLang(getLang() === 'en' ? 'ja' : 'en'); persist(); },
  toggleReduced(reduced) { ui.reduced = reduced; document.body.classList.toggle('reduced', reduced); persist(); },
  upgrade() { if (playable() && ui.selected) upgradeTower(game, ui.selected); },
  sell() { if (playable() && ui.selected) { sellTower(game, ui.selected); ui.selected = null; } },
  rework(id) { if (playable()) reworkUnit(game, game.units.find((u) => u.id === id)); },
  reject(id) { if (playable()) rejectUnit(game, game.units.find((u) => u.id === id)); },
  rotate() { if (playable()) rotateKeys(game); },
  restart() {
    resetGame(game); clearSelection(); ui.paused = false; ui.speed = 1; hud.refresh();
  },
  next() {
    const index = SCENARIOS.findIndex((s) => s.id === game.scenario.id);
    if (index + 1 < SCENARIOS.length) actions.launch(SCENARIOS[index + 1].id);
  },
};
hud = createHud(game, ui, actions, progress);
loadSprites(TOWERS, THREATS);
document.body.classList.toggle('reduced', ui.reduced);
warning(loaded.warning);

for (const name of ['place', 'upgrade', 'sell']) on(game, name, () => audio.play(name));
on(game, 'fire', ({ kind }) => audio.play(kind));
on(game, 'deployed', () => audio.play('waveCleared'));
on(game, 'remediated', () => audio.play('kill'));
on(game, 'baseHit', () => audio.play('baseHit'));
on(game, 'actionError', ({ reason }) => { hud.toast(t(reason)); audio.play('error'); });
on(game, 'waveStart', ({ def }) => { hud.banner(loc(def.name)); audio.play('waveStart'); });
on(game, 'waveCleared', () => { hud.banner(t('passed')); audio.play('waveCleared'); });
on(game, 'gameOver', ({ won }) => {
  clearSelection();
  if (won && !game.sandbox) {
    progress.completed[game.scenario.id] = Math.max(progress.completed[game.scenario.id] || 0, game.hp);
    persist();
  }
  audio.play(won ? 'win' : 'lose');
  hud.showResult();
});

function interact(col, row, repeat = false) {
  if (!playable()) return;
  if (ui.placing) {
    const reason = placementReason(game, ui.placing, col, row);
    if (reason) { hud.toast(t(reason)); return; }
    const tower = placeTower(game, ui.placing, col, row);
    if (tower && !repeat) { ui.placing = null; ui.selected = tower; }
    return;
  }
  ui.selected = towerAt(game, col, row);
  ui.unitId = null;
  if (!ui.selected) ui.unitId = game.units.find((u) => ['moving', 'held'].includes(u.state) && Math.hypot(u.x - col - 0.5, u.y - row - 0.5) < 0.85)?.id ?? null;
  const node = Object.values(game.map.nodes).find((n) => n.x === col && n.y === row);
  hud.boardStatus(ui.selected ? `${t('selected')}: ${loc(ui.selected.def.name)}` : node ? loc(node.name) : `${col + 1}, ${row + 1}`);
}

function keepCellVisible(col, row) {
  const wrapper = canvas.parentElement;
  const board = canvas.getBoundingClientRect();
  const bounds = wrapper.getBoundingClientRect();
  const left = board.left + board.width * col / GRID.cols;
  const right = board.left + board.width * (col + 1) / GRID.cols;
  const top = board.top + board.height * row / GRID.rows;
  const bottom = board.top + board.height * (row + 1) / GRID.rows;
  const visibleLeft = bounds.left + wrapper.clientLeft;
  const visibleTop = bounds.top + wrapper.clientTop;
  const visibleRight = visibleLeft + wrapper.clientWidth;
  const visibleBottom = visibleTop + wrapper.clientHeight;
  if (left < visibleLeft) wrapper.scrollLeft -= visibleLeft - left;
  else if (right > visibleRight) wrapper.scrollLeft += right - visibleRight;
  if (top < visibleTop) wrapper.scrollTop -= visibleTop - top;
  else if (bottom > visibleBottom) wrapper.scrollTop += bottom - visibleBottom;
}

canvas.addEventListener('pointermove', (ev) => { const tile = renderer.tileFromEvent(ev); ui.hover = inBounds(tile.col, tile.row) ? tile : null; });
canvas.addEventListener('pointerleave', () => { if (document.activeElement !== canvas) ui.hover = null; });
canvas.addEventListener('click', (ev) => { audio.unlock(); const { col, row } = renderer.tileFromEvent(ev); interact(col, row, ev.shiftKey); });
canvas.addEventListener('contextmenu', (ev) => { ev.preventDefault(); clearSelection(); });
canvas.addEventListener('keydown', (ev) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(ev.key)) return;
  ev.preventDefault();
  const pos = ui.hover || { col: 4, row: 2 };
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (delta) ui.hover = { col: Math.max(0, Math.min(GRID.cols - 1, pos.col + delta[0])), row: Math.max(0, Math.min(GRID.rows - 1, pos.row + delta[1])) };
  else { ui.hover = pos; interact(pos.col, pos.row, ev.shiftKey); }
  const p = ui.hover;
  keepCellVisible(p.col, p.row);
  const node = Object.values(game.map.nodes).find((n) => n.x === p.col && n.y === p.row);
  const zone = ZONES.find((z) => p.col >= z.x && p.col < z.x + z.w && p.row >= z.y && p.row < z.y + z.h);
  hud.boardStatus(`${p.col + 1}, ${p.row + 1} · ${loc(node?.name || zone?.name)}${ui.placing ? ` · ${t(placementReason(game, ui.placing, p.col, p.row) || 'feedback')}` : ''}`);
});
window.addEventListener('keydown', (ev) => {
  if (ui.menuOpen || ev.target.closest?.('input,select,textarea,button,summary')) return;
  const key = ev.key.toLowerCase();
  const type = Object.keys(TOWERS).find((id) => TOWERS[id].hotkey === key);
  if (type) { ev.preventDefault(); actions.selectTower(type); }
  if (key === ' ') { ev.preventDefault(); actions.startWave(); }
  if (key === 'p') actions.togglePause();
  if (key === 'f') actions.toggleSpeed();
  if (key === 'm') actions.toggleMute();
  if (key === 'l') actions.toggleLang();
  if (key === 'u') actions.upgrade();
  if (key === 's') actions.sell();
  if (key === 'escape') clearSelection();
});
window.addEventListener('resize', renderer.resize);
document.fonts.ready.then(renderer.resize);
let last = performance.now(), accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!ui.paused && !ui.menuOpen) accumulator += elapsed * ui.speed;
  else accumulator = 0;
  while (accumulator >= 1 / 60) { update(game, 1 / 60); accumulator -= 1 / 60; }
  fx.update(elapsed);
  renderer.draw(now / 1000); hud.sync();
  audio.setIntensity(ui.menuOpen || ui.paused || !game.waveActive ? 0 : game.hp < 8 ? 2 : 1);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
hud.showMenu(false);
window.__dtr = { game, ui, actions, fx, hud, progress };
