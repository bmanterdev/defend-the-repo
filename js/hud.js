import { TOWERS, THREATS, ZONES } from './config.js';
import { SCENARIOS, NODES } from './scenarios.js';
import { getLang, t, loc, onLangChange } from './i18n.js';
import { upgradeCost, sellValue } from './towers.js';
import { canStartWave, nextWavePreview } from './state.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const button = (action, text, disabled = false) => `<button data-action="${action}" ${disabled ? 'disabled' : ''}>${esc(text)}</button>`;

export function createHud(game, ui, actions, progress) {
  let last = '', holdsKey = '', inspectKey = '', toastUntil = 0, bannerUntil = 0;
  const dialog = $('overlay');
  const sandboxOptions = { seed: game.seed, intensity: 1, allArsenal: true };

  function applyLang() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelector('#board').setAttribute('aria-label', `${t('title')}: ${t('keyboard')}`);
    document.querySelector('.toggles').setAttribute('aria-label', t('operations'));
    last = holdsKey = inspectKey = '';
    buildCards();
    if (ui.menuOpen) ui.result ? showResult() : showMenu(ui.menuMode);
  }

  function buildCards() {
    $('tower-list').innerHTML = game.scenario.arsenal.map((type) => {
      const def = TOWERS[type];
      return `<button class="card" data-tower="${type}" style="--c:${def.color}" aria-pressed="false">
        <span class="glyph" aria-hidden="true">${def.icon}</span><span>${esc(loc(def.name))}<small>${def.socket ? t('gate') : t('zone')}${def.hotkey ? ` · ${def.hotkey}` : ''}</small></span><span class="cost">${def.cost}</span></button>`;
    }).join('');
  }

  function inspect() {
    const tower = ui.selected;
    const def = tower?.def || TOWERS[ui.placing];
    const unit = game.units.find((u) => u.id === ui.unitId);
    const key = [tower?.id, tower?.level, ui.placing, game.credits, getLang(), unit?.id, unit?.node, unit?.revision, unit?.revealed, unit?.resolved, unit?.hold?.reason, unit?.state, JSON.stringify(unit?.checks)].join(':');
    if (key === inspectKey) return;
    inspectKey = key;
    const panel = $('inspect');
    panel.hidden = !def && !unit;
    if (def) {
      const cost = tower ? upgradeCost(tower) : null;
      const location = def.socket ? `${t('gate')}: ${loc(NODES[def.socket].name)}` : def.zones.map((id) => loc(ZONES.find((z) => z.id === id).name)).join(', ');
      panel.innerHTML = `<h3>${esc(loc(def.name))}</h3><span class="chip">${esc(location)}</span><p>${esc(loc(def.role))}</p>
        <details open><summary>${t('feature')}</summary><p class="feature">${esc(loc(def.feature))}<small>${t('limits')}</small></p></details>
        ${tower ? `<p>${t(def.socket ? 'gateUpgrade' : 'zoneUpgrade')}</p><div class="row">${button('upgrade', cost === null ? t('maxLevel') : `${t('upgrade')} · ${cost}`, cost === null || cost > game.credits)}${button('sell', `${t('sell')} · ${sellValue(tower)}`)}</div>` : ''}`;
    } else if (unit) {
      const name = unit.resolved ? t('cleared') : unit.revealed ? loc(THREATS[unit.threat]?.name) : t('healthy');
      const evidence = [['secrets', 'secretCheck'], ['code', 'sourceCheck'], ['dependencies', 'dependencyCheck']].map(([id, label]) => {
        const check = unit.checks[id];
        const result = !check || check.revision !== unit.revision ? 'pending' : check.passed ? 'passed' : 'failed';
        return `<span class="chip">${t(label)}: ${t(result)}</span>`;
      }).join('');
      panel.innerHTML = `<h3>${esc(unit.label)} · ${esc(name)}</h3>
        <p>${t('origin')}: ${esc(loc(NODES[unit.route[0]].name))}<br>${t('checkpoint')}: ${esc(loc(NODES[unit.node].name))}<br>${t('revision')}: ${unit.revision}</p>
        <p>${esc(unit.hold ? t(unit.hold.reason) : t('moving'))}</p><h4>${t('evidence')}</h4><div class="incoming">${evidence}</div>`;
    }
  }

  function sync() {
    const active = game.units.filter((u) => ['moving', 'held'].includes(u.state));
    const exposures = [...game.exposures.values()].filter((e) => !e.revoked && e.unit.revealed).length;
    const key = [game.credits, game.hp, game.wave, game.waveActive, game.status, game.stats.delivered, game.stats.stopped, ui.paused, ui.speed, ui.muted, ui.reduced, ui.placing, ui.selected?.id, getLang(), game.debt, game.updatePending, exposures, active.length].join(':');
    if (last !== key) {
      $('credits').textContent = game.credits;
      $('hp').textContent = `${game.hp}/${game.maxHp}`;
      $('shipped').textContent = `${game.stats.delivered}/${game.scenario.quota}`;
      $('wave').textContent = `${t('assault')} ${game.wave}/${game.scenario.waves.length}`;
      $('mission-number').textContent = `${game.sandbox ? t('sandbox') : t('campaign')} / ${String(SCENARIOS.findIndex((s) => s.id === game.scenario.id) + 1).padStart(2, '0')}`;
      $('mission-name').textContent = loc(game.scenario.name);
      $('objective').textContent = t('objectives', { quota: game.scenario.quota });
      $('mission-hint').textContent = loc(game.scenario.hint);
      $('start-wave').disabled = !canStartWave(game) || ui.menuOpen;
      $('start-wave').textContent = t(game.waveActive ? 'waveRunning' : game.wave >= game.scenario.waves.length ? 'allWavesDone' : 'startWave');
      $('pause').textContent = t(ui.paused ? 'resume' : 'pause');
      $('pause').setAttribute('aria-pressed', String(ui.paused));
      $('speed').textContent = `${ui.speed}x`;
      $('mute').setAttribute('aria-pressed', String(!ui.muted));
      $('reduced').checked = ui.reduced;
      $('rotate').textContent = `${t('rotate')} (${exposures})`;
      $('rotate').disabled = exposures === 0;
      $('advisory').textContent = game.debt ? `${t('advisory')} — ${t(game.updatePending ? 'patchPending' : 'buildDependabot')}` : '';
      for (const card of $('tower-list').children) {
        const type = card.dataset.tower;
        card.classList.toggle('active', type === ui.placing);
        card.classList.toggle('poor', TOWERS[type].cost > game.credits);
        card.setAttribute('aria-pressed', String(type === ui.placing));
      }
      const preview = nextWavePreview(game);
      if (preview) {
        const counts = {};
        for (const type of preview.threats) if (type) counts[type] = (counts[type] || 0) + 1;
        $('incoming').innerHTML = `<p>${esc(loc(preview.name))}</p><div class="incoming">${Object.entries(counts).map(([type, count]) => `<span class="chip">${esc(loc(THREATS[type].name))} ×${count}</span>`).join('')}</div>`;
      } else $('incoming').textContent = t('allWavesDone');
      last = key;
    }
    const held = active.filter((u) => u.state === 'held');
    const nextHoldsKey = held.map((u) => `${u.id}:${u.hold?.reason}:${!!u.repair}`).join('|') + `:${getLang()}:${game.credits >= 8}`;
    if (nextHoldsKey !== holdsKey) {
      const focused = document.activeElement?.dataset;
      $('holds').innerHTML = held.length ? held.map((u) => {
        const repairable = ['sourceFlaw', 'vulnerableDependency', 'stagingFailed'].includes(u.hold?.reason) && !u.repair;
        return `<div class="hold"><div><b>${esc(u.label)}</b><span>${esc(t(u.hold.reason))}</span></div><div class="row">
          ${repairable ? `<button data-repair="${u.id}" ${game.credits < 8 ? 'disabled' : ''}>${t('repair')}</button>` : ''}
          <button data-reject="${u.id}">${t('reject')}</button></div></div>`;
      }).join('') : `<span class="empty">${t('noHolds')}</span>`;
      if (focused?.repair || focused?.reject) {
        const attr = focused.repair ? 'repair' : 'reject', value = focused[attr];
        $('holds').querySelector(`[data-${attr}="${value}"]`)?.focus();
      }
      holdsKey = nextHoldsKey;
    }
    inspect();
    if (performance.now() > toastUntil) {
      $('hint').textContent = t('hint');
      $('hint').style.color = '';
    }
    if (performance.now() > bannerUntil && $('banner').textContent) {
      $('banner').textContent = '';
      $('banner').classList.remove('show');
    }
  }

  function showMenu(mode = false) {
    ui.menuMode = !!mode; ui.menuOpen = true; ui.result = false;
    const sandbox = !!mode;
    dialog.innerHTML = `<div class="dialog-top"><span class="eyebrow">${t('title')}</span><div class="row">
      <button data-mode="campaign" aria-pressed="${!sandbox}">${t('campaign')}</button><button data-mode="sandbox" aria-pressed="${sandbox}">${t('sandbox')}</button>
      <button data-resume>${t('resume')}</button></div></div>
      <h2 id="dialog-title">${t('choose')}</h2><p>${t(sandbox ? 'sandboxIntro' : 'intro')}</p>
      ${sandbox ? `<div class="sandbox-options"><label>${t('seed')}<input id="seed" type="number" min="0" max="4294967295" step="1" required value="${sandboxOptions.seed}"></label>
      <label>${t('intensity')}<select id="intensity"><option value="1">${t('standard')}</option><option value="1.5" ${sandboxOptions.intensity === 1.5 ? 'selected' : ''}>${t('busy')}</option></select></label>
      <label><input id="all-arsenal" type="checkbox" ${sandboxOptions.allArsenal ? 'checked' : ''}>${t('allArsenal')}</label></div>` : ''}
      <div class="mission-grid">${SCENARIOS.map((s, i) => {
        const done = progress.completed[s.id], locked = !sandbox && i > 0 && !progress.completed[SCENARIOS[i - 1].id];
        return `<button class="mission-card ${done ? 'done' : ''}" data-mission="${s.id}" ${locked ? 'disabled' : ''}>
          <span class="number">${String(i + 1).padStart(2, '0')} / ${done ? `${t('complete')} · ${done}/20` : locked ? t('locked') : `${t('play')} →`}</span>
          <b>${esc(loc(s.name))}</b><p>${esc(loc(s.brief))}</p></button>`;
      }).join('')}</div><p class="empty">${t('abstract')}</p>`;
    if (!dialog.open) dialog.showModal();
    last = '';
  }

  function closeDialog() {
    dialog.close(); ui.menuOpen = false; ui.result = false; last = '';
    $('board').focus();
  }

  function showResult() {
    ui.menuOpen = true; ui.result = true;
    const won = game.status === 'won', index = SCENARIOS.findIndex((s) => s.id === game.scenario.id);
    const relevant = game.history.filter((e) => ['deployed', 'incident', 'rejected', 'patchApplied', 'detected', 'held', 'artifactVerified', 'credentialRevoked', 'advisoryResolved'].includes(e.type)).slice(-45);
    const reason = game.history.at(-1)?.reason;
    dialog.innerHTML = `<span class="eyebrow">${esc(loc(game.scenario.name))}</span><h2 id="dialog-title">${t(won ? 'victory' : 'defeat')}</h2><p>${t(reason)}</p>
      <div class="result-stats"><span>${game.stats.delivered}/${game.scenario.quota}</span><span>${game.stats.stopped}</span><span>${game.stats.incidents}</span></div><p>${t('result')}</p>
      <div class="row">${button('restart', t('restart'))}${won && !game.sandbox && index < SCENARIOS.length - 1 ? button('next', t('next')) : ''}${button('menu', t('menu'))}</div>
      <h3>${t('timeline')}</h3><ol class="timeline">${relevant.map((e) => `<li class="${e.type}"><time>${Math.floor(e.time)}s</time><span>${esc(e.release || '')} ${t(e.type)}${e.reason ? ` · ${esc(TOWERS[e.reason] ? loc(TOWERS[e.reason].name) : t(e.reason))}` : ''}</span></li>`).join('')}</ol>
      <p class="empty">${t('abstract')}</p>`;
    if (!dialog.open) dialog.showModal();
  }

  dialog.addEventListener('click', (ev) => {
    const target = ev.target.closest('button');
    if (!target) return;
    if (target.dataset.mode) return showMenu(target.dataset.mode === 'sandbox');
    if (target.hasAttribute('data-resume')) return closeDialog();
    if (target.dataset.mission) {
      const seed = dialog.querySelector('#seed');
      if (seed && !seed.reportValidity()) return;
      if (seed) {
        sandboxOptions.seed = Number(seed.value);
        sandboxOptions.intensity = Number(dialog.querySelector('#intensity').value);
        sandboxOptions.allArsenal = dialog.querySelector('#all-arsenal').checked;
      }
      const options = ui.menuMode
        ? { sandbox: true, ...sandboxOptions }
        : { sandbox: false, seed: 42, intensity: 1, allArsenal: false };
      actions.launch(target.dataset.mission, options);
      closeDialog();
    }
    if (target.dataset.action === 'restart') { actions.restart(); closeDialog(); }
    if (target.dataset.action === 'next') { actions.next(); closeDialog(); }
    if (target.dataset.action === 'menu') showMenu(false);
  });
  dialog.addEventListener('cancel', (ev) => { ev.preventDefault(); closeDialog(); });
  $('tower-list').addEventListener('click', (ev) => {
    const type = ev.target.closest('[data-tower]')?.dataset.tower;
    if (type) actions.selectTower(type);
  });
  $('inspect').addEventListener('click', (ev) => {
    const action = ev.target.closest('[data-action]')?.dataset.action;
    if (action) actions[action]();
  });
  $('holds').addEventListener('click', (ev) => {
    const target = ev.target.closest('button');
    if (target?.dataset.repair) actions.rework(Number(target.dataset.repair));
    if (target?.dataset.reject) actions.reject(Number(target.dataset.reject));
  });
  $('start-wave').addEventListener('click', actions.startWave);
  $('mission-menu').addEventListener('click', () => showMenu(false));
  $('rotate').addEventListener('click', actions.rotate);
  $('pause').addEventListener('click', actions.togglePause);
  $('speed').addEventListener('click', actions.toggleSpeed);
  $('mute').addEventListener('click', actions.toggleMute);
  $('lang').addEventListener('click', actions.toggleLang);
  $('reduced').addEventListener('change', (ev) => actions.toggleReduced(ev.target.checked));
  onLangChange(applyLang);
  applyLang();
  return {
    sync, showMenu, showResult, closeDialog,
    refresh() { last = holdsKey = inspectKey = ''; buildCards(); },
    toast(message) { $('hint').textContent = message; $('hint').style.color = '#ffbd55'; toastUntil = performance.now() + 3500; },
    banner(message) {
      const el = $('banner');
      el.classList.remove('show');
      void el.offsetWidth;
      el.textContent = message;
      el.classList.add('show');
      bannerUntil = performance.now() + 2400;
    },
    boardStatus(message) { $('board-status').textContent = message; },
  };
}
