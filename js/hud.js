// DOM HUD: stats bar, tower cards + tooltips, inspector, incoming preview, banners, overlays.
// Tower cards are generated from config.js, so a new TOWERS entry appears here automatically.
import { TOWERS, ENEMIES, WAVES } from './config.js';
import { t, loc, onLangChange } from './i18n.js';
import { towerStats, upgradeCost, sellValue } from './towers.js';
import { canStartWave, nextWavePreview } from './state.js';
import { drawIcon, drawEnemyShape } from './render.js';

const $ = (id) => document.getElementById(id);

function iconCanvas(draw, size = 40) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = size * dpr;
  c.style.width = c.style.height = `${size}px`;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  draw(g, size);
  return c;
}

const towerIcon = (def, size = 40) => iconCanvas((g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, `${def.color}55`); grad.addColorStop(1, `${def.color}00`);
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
  drawIcon(g, def.icon, s / 2, s / 2, s * 0.24, def.color, def.name.en);
}, size);

const enemyIcon = (def, size = 30) => iconCanvas((g, s) => {
  drawEnemyShape(g, def, s / 2, s / 2, Math.min(s * 0.36, 6 + def.radius * 24), 0, 0.3);
}, size);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Human-readable stat rows for a tower level; `next` adds "a → b" upgrade previews.
function statRows(def, level, next = false) {
  const s = def.levels[level];
  const n = next ? def.levels[level + 1] : null;
  const fmt = (k, f = (v) => v) => (n && n[k] !== s[k] ? `${f(s[k])} → <em>${f(n[k])}</em>` : f(s[k]));
  const rows = [];
  if (s.damage != null) {
    let v = fmt('damage');
    if (s.bonusVs) for (const [type, m] of Object.entries(s.bonusVs)) v += ` <small>×${m} ${esc(loc(ENEMIES[type].name))}</small>`;
    if (def.kind === 'beam') v += ` <small>${t('pierce')}</small>`;
    rows.push([t('damage'), v]);
  }
  if (s.range != null) rows.push([t('range'), fmt('range')]);
  if (s.rate != null) rows.push([t('rate'), fmt('rate', (v) => `${v}${t('perSec')}`)]);
  if (s.shred) rows.push([t('armorStrip'), fmt('shred', (v) => `−${v}`)]);
  if (s.slow) rows.push([t('slow'), fmt('slow', (v) => `${Math.round(v * 100)}%`)]);
  if (s.stun) rows.push([t('stun'), `${fmt('stun', (v) => `${v}s`)} / ${fmt('pulseEvery', (v) => `${v}s`)}`]);
  if (s.heal) rows.push([t('heal'), `+${s.heal} HP / ${fmt('healEvery', (v) => `${v}s`)}`]);
  return rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('');
}

export function createHud(game, ui, actions) {
  const els = {
    credits: $('credits'), wave: $('wave'), hp: $('hp'), hpFill: $('hp-fill'),
    towers: $('tower-list'), inspect: $('inspect'), incoming: $('incoming'), incomingTitle: $('incoming-title'),
    start: $('start-wave'), speed: $('speed'), mute: $('mute'), lang: $('lang'), pause: $('pause-flag'),
    tooltip: $('tooltip'), banner: $('banner'), overlay: $('overlay'), hint: $('hint'),
  };
  const cards = new Map();
  let last = {};
  let toastUntil = 0;

  function buildCards() {
    els.towers.innerHTML = '';
    cards.clear();
    for (const [id, def] of Object.entries(TOWERS)) {
      const b = document.createElement('button');
      b.className = 'card';
      b.style.setProperty('--c', def.color);
      b.innerHTML = `<span class="ico"></span><span class="nm">${esc(loc(def.name))}</span>
        <span class="cost">◆ ${def.cost}</span>${def.hotkey ? `<kbd>${esc(def.hotkey)}</kbd>` : ''}`;
      b.querySelector('.ico').append(towerIcon(def, 34));
      b.addEventListener('click', () => actions.selectTower(id));
      b.addEventListener('mouseenter', () => showTooltip(def, b));
      b.addEventListener('mouseleave', hideTooltip);
      els.towers.append(b);
      cards.set(id, b);
    }
  }

  function showTooltip(def, anchor) {
    const tip = els.tooltip;
    tip.style.setProperty('--c', def.color);
    tip.innerHTML = `<h3>${esc(loc(def.name))}<span>◆ ${def.cost}</span></h3>
      <p class="role">${esc(loc(def.role))}</p>
      <p class="feature"><b>${esc(t('githubFeature'))}</b>${esc(loc(def.feature))}</p>
      <dl>${statRows(def, 0)}</dl>`;
    tip.classList.add('show');
    const r = anchor.getBoundingClientRect();
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.max(8, r.left - tw - 14)}px`;
    tip.style.top = `${Math.min(window.innerHeight - tip.offsetHeight - 8, r.top)}px`;
  }
  const hideTooltip = () => els.tooltip.classList.remove('show');

  function renderInspect() {
    const tw = ui.selected;
    if (!tw || !game.towers.includes(tw)) {
      ui.selected = null;
      els.inspect.hidden = true;
      return;
    }
    const def = tw.def;
    const up = upgradeCost(tw);
    els.inspect.hidden = false;
    els.inspect.style.setProperty('--c', def.color);
    els.inspect.innerHTML = `<div class="head"><span class="ico"></span><div><b>${esc(loc(def.name))}</b>
        <span class="lv">${t('level')} ${tw.level + 1}/${def.levels.length}</span></div></div>
      <p class="feature">${esc(loc(def.feature))}</p>
      <dl>${statRows(def, tw.level, up != null)}</dl>
      <div class="row">
        <button class="btn up" ${up == null || game.credits < up ? 'disabled' : ''}>${up == null ? t('maxLevel') : `${t('upgrade')} ◆ ${up}`} <kbd>U</kbd></button>
        <button class="btn sell">${t('sell')} ◆ ${sellValue(tw)} <kbd>S</kbd></button>
      </div>`;
    els.inspect.querySelector('.ico').append(towerIcon(def, 34));
    els.inspect.querySelector('.up').addEventListener('click', actions.upgrade);
    els.inspect.querySelector('.sell').addEventListener('click', actions.sell);
  }

  function renderIncoming() {
    const p = nextWavePreview(game);
    if (!p) { els.incomingTitle.textContent = t('incoming'); els.incoming.innerHTML = ''; return; }
    const n = game.waveActive ? game.wave : game.wave + 1;
    els.incomingTitle.textContent = `${game.waveActive ? t('incoming') : t('nextWave')} · ${n} — ${loc(p.def.name)}`;
    els.incoming.innerHTML = '';
    for (const [type, count] of Object.entries(p.counts)) {
      const def = ENEMIES[type];
      const row = document.createElement('div');
      row.className = `foe${def.boss ? ' boss' : ''}`;
      row.style.setProperty('--c', def.color);
      row.innerHTML = `<span class="ico"></span><span class="nm">${esc(loc(def.name))}</span><span class="ct">×${count}</span>`;
      row.querySelector('.ico').append(enemyIcon(def));
      els.incoming.append(row);
    }
  }

  function applyLang() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    buildCards();
    last = {};
    if (els.overlay.dataset.kind) showOverlay(els.overlay.dataset.kind);
  }

  function showOverlay(kind) {
    const o = els.overlay;
    if (!kind) { o.classList.remove('show'); delete o.dataset.kind; return; }
    o.dataset.kind = kind;
    const vars = { kills: game.stats.kills, hp: game.hp, max: game.maxHp, wave: game.wave };
    if (kind === 'intro') {
      const tips = t('introTips').map((tip, i) => {
        const def = Object.values(TOWERS)[i] || Object.values(TOWERS)[0];
        return `<li style="--c:${def.color}">${esc(tip)}</li>`;
      }).join('');
      o.innerHTML = `<div class="panel intro"><div class="kicker">GitHub Advanced Security · Tower Defense</div>
        <h2 class="title glitch" data-text="${esc(t('introTitle'))}">${esc(t('introTitle'))}</h2>
        <p>${t('introBody')}</p><ul class="tips">${tips}</ul>
        <button class="btn primary" id="begin">${esc(t('deploy'))} ▸</button></div>`;
      o.querySelector('#begin').addEventListener('click', actions.begin);
    } else {
      const won = kind === 'win';
      o.innerHTML = `<div class="panel ${kind}"><div class="kicker">${won ? 'ALL CHECKS PASSED' : 'SECURITY INCIDENT'}</div>
        <h2 class="title">${esc(t(won ? 'winTitle' : 'loseTitle'))}</h2>
        <p>${esc(t(won ? 'winBody' : 'loseBody', vars))}</p>
        <button class="btn primary" id="restart">${esc(t('restart'))} ↻</button></div>`;
      o.querySelector('#restart').addEventListener('click', actions.restart);
    }
    o.classList.add('show');
  }

  function banner(title, sub = '', cls = '') {
    const b = els.banner;
    b.className = '';
    b.innerHTML = `<div class="b-title">${esc(title)}</div>${sub ? `<div class="b-sub">${esc(sub)}</div>` : ''}`;
    void b.offsetWidth; // restart CSS animation
    b.className = `show ${cls}`;
  }

  function toast(msg) {
    els.hint.textContent = msg;
    els.hint.classList.add('error');
    toastUntil = performance.now() + 1400;
  }

  function hintText() {
    if (ui.placing) return t('hintPlacing', { name: loc(TOWERS[ui.placing].name) });
    if (ui.selected) return t('hintSelected');
    return t('hintIdle', { n: Object.keys(TOWERS).length });
  }

  // Called every frame; only touches the DOM when something changed.
  function sync() {
    const s = {
      credits: game.credits, wave: game.wave, hp: game.hp, active: game.waveActive, status: game.status,
      placing: ui.placing, speed: ui.speed, paused: ui.paused, sel: ui.selected?.id, lvl: ui.selected?.level,
      towers: game.towers.length, hint: hintText(),
    };
    const ch = (k) => s[k] !== last[k];
    if (ch('credits')) {
      els.credits.textContent = s.credits;
      els.credits.parentElement.classList.remove('pulse'); void els.credits.offsetWidth; els.credits.parentElement.classList.add('pulse');
    }
    if (ch('wave')) els.wave.textContent = `${s.wave}/${WAVES.length}`;
    if (ch('hp')) {
      els.hp.textContent = `${s.hp}/${game.maxHp}`;
      els.hpFill.style.transform = `scaleX(${s.hp / game.maxHp})`;
      els.hpFill.dataset.level = s.hp / game.maxHp > 0.5 ? 'ok' : s.hp / game.maxHp > 0.25 ? 'warn' : 'crit';
    }
    if (ch('credits') || ch('placing')) {
      for (const [id, b] of cards) {
        b.classList.toggle('poor', game.credits < TOWERS[id].cost);
        b.classList.toggle('active', ui.placing === id);
      }
    }
    if (ch('wave') || ch('active') || ch('status')) {
      const can = canStartWave(game);
      els.start.disabled = !can;
      els.start.querySelector('span').textContent = game.waveActive ? t('waveRunning')
        : game.wave >= WAVES.length ? t('allWavesDone') : `${t('startWave')} ${game.wave + 1}`;
      els.start.classList.toggle('ready', can);
      renderIncoming();
    }
    if (ch('sel') || ch('lvl') || ch('credits') || ch('towers')) renderInspect();
    if (ch('speed')) els.speed.textContent = `${s.speed}×`;
    if (ch('paused')) els.pause.hidden = !s.paused;
    if (performance.now() > toastUntil && (ch('hint') || els.hint.classList.contains('error'))) {
      els.hint.classList.remove('error');
      els.hint.textContent = s.hint;
    }
    last = s;
  }

  function syncToggles(muted) {
    els.mute.classList.toggle('off', muted);
    els.mute.setAttribute('aria-pressed', String(!muted));
  }

  els.start.addEventListener('click', actions.startWave);
  els.speed.addEventListener('click', actions.toggleSpeed);
  els.mute.addEventListener('click', actions.toggleMute);
  els.lang.addEventListener('click', actions.toggleLang);
  onLangChange(applyLang);
  applyLang();

  return { sync, showOverlay, banner, toast, syncToggles, refresh: () => { last = {}; } };
}
