// Canvas 2D renderer: procedural neon art for board, towers, enemies and effects.
// Reads game state + fx; never mutates game rules.
import { GRID } from './config.js';
import { towerStats } from './towers.js';
import { canBuild } from './map.js';
import { getSprite } from './sprites.js';
import { t as tr } from './i18n.js';

const T = GRID.tile;
const W = GRID.cols * T;
const H = GRID.rows * T;
const TAU = Math.PI * 2;
const FONT_UI = "'Chakra Petch', 'Hiragino Sans', 'Noto Sans JP', sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Hiragino Sans', monospace";

// ── shared helpers ───────────────────────────────────────────────────────────
const glowCache = new Map();
function glowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(0.25, hexA(color, 0.45));
  grad.addColorStop(1, hexA(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowCache.set(color, c);
  return c;
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function glow(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function poly(ctx, x, y, r, sides, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function pathPolyline(ctx, path) {
  ctx.beginPath();
  path.points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x * T, p.y * T));
}

// Deterministic pseudo-random so the background is stable between reloads.
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ── icons (also used by the HUD cards) ────────────────────────────────────────
export function drawIcon(ctx, icon, x, y, s, color, fallbackLabel = '?') {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (icon) {
    case 'key':
      ctx.beginPath(); ctx.arc(-s * 0.4, 0, s * 0.32, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.08, 0); ctx.lineTo(s * 0.75, 0);
      ctx.moveTo(s * 0.45, 0); ctx.lineTo(s * 0.45, s * 0.28);
      ctx.moveTo(s * 0.68, 0); ctx.lineTo(s * 0.68, s * 0.22); ctx.stroke();
      break;
    case 'bot':
      ctx.strokeRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.85);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.35); ctx.lineTo(0, -s * 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -s * 0.78, s * 0.1, 0, TAU); ctx.fill();
      ctx.fillRect(-s * 0.34, -s * 0.05, s * 0.2, s * 0.2);
      ctx.fillRect(s * 0.14, -s * 0.05, s * 0.2, s * 0.2);
      break;
    case 'beam':
      poly(ctx, 0, 0, s * 0.7, 6, Math.PI / 6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.22, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s * 0.22, 0); ctx.lineTo(s * 0.95, 0); ctx.stroke();
      break;
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.75); ctx.lineTo(s * 0.62, -s * 0.48); ctx.lineTo(s * 0.55, s * 0.2);
      ctx.quadraticCurveTo(s * 0.35, s * 0.6, 0, s * 0.8); ctx.quadraticCurveTo(-s * 0.35, s * 0.6, -s * 0.55, s * 0.2);
      ctx.lineTo(-s * 0.62, -s * 0.48); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.25, 0); ctx.lineTo(-s * 0.05, s * 0.22); ctx.lineTo(s * 0.3, -s * 0.2); ctx.stroke();
      break;
    case 'visor':
      ctx.beginPath(); ctx.ellipse(-s * 0.36, 0, s * 0.3, s * 0.36, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(s * 0.36, 0, s * 0.3, s * 0.36, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.06, -s * 0.1); ctx.lineTo(s * 0.06, -s * 0.1); ctx.stroke();
      ctx.fillRect(-s * 0.42, -s * 0.06, s * 0.1, s * 0.18); ctx.fillRect(s * 0.32, -s * 0.06, s * 0.1, s * 0.18);
      break;
    default: // unknown icon → letter glyph so a brand-new tower still renders
      ctx.font = `700 ${s * 1.3}px ${FONT_UI}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(fallbackLabel.slice(0, 1).toUpperCase(), 0, s * 0.05);
  }
  ctx.restore();
}

export function drawEnemyShape(ctx, def, x, y, r, angle = 0, time = 0, color = def.color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  switch (def.shape) {
    case 'diamond':
      ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(0, r * 0.8); ctx.lineTo(-r, 0); ctx.lineTo(0, -r * 0.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(-r * 0.2, -r * 0.15, r * 0.6, r * 0.3);
      break;
    case 'box':
      ctx.rotate(Math.sin(time * 2) * 0.08);
      ctx.fillStyle = '#1a0e05'; ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r, -r * 0.3); ctx.moveTo(0, -r); ctx.lineTo(0, -r * 0.3); ctx.stroke();
      ctx.font = `700 ${r * 0.8}px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CVE', 0, r * 0.35);
      break;
    case 'hex':
      ctx.rotate(time * 0.8);
      poly(ctx, 0, 0, r, 6); ctx.fillStyle = '#2a0606'; ctx.fill(); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.2, 0, TAU); ctx.fillStyle = color; ctx.fill();
      }
      break;
    case 'tri':
      ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(r * 1.2, 0); ctx.lineTo(-r * 0.8, r * 0.85); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r * 0.8, -r * 0.85); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000'; ctx.fillRect(-r * 0.1, -r * 0.35, r * 0.5, r * 0.18); ctx.fillRect(-r * 0.1, r * 0.17, r * 0.5, r * 0.18);
      break;
    case 'boss': {
      ctx.rotate(time * 0.6);
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU, rr = i % 2 ? r * 0.72 : r * (1.05 + 0.08 * Math.sin(time * 6 + i));
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fillStyle = '#1a0006'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
      ctx.rotate(-time * 1.4);
      poly(ctx, 0, 0, r * 0.5, 8); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * (0.22 + 0.05 * Math.sin(time * 8)), 0, TAU); ctx.fillStyle = color; ctx.fill();
      break;
    }
    default:
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ── renderer ──────────────────────────────────────────────────────────────────
export function createRenderer(canvas, game, fx, ui) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let bg = null;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    bg = renderBackground();
  }

  function renderBackground() {
    const c = document.createElement('canvas');
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    const grad = g.createRadialGradient(W * 0.55, H * 0.5, 50, W * 0.5, H * 0.5, W * 0.75);
    grad.addColorStop(0, '#0b1426');
    grad.addColorStop(1, '#03050a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // Faint "threat intel" text texture.
    const rand = rng(7);
    const snippets = ['git push --force', 'curl | sh', 'ghp_****************', 'CVE-2026-0451', 'eval(atob(payload))',
      'npm i left-pad@6.6.6', 'SELECT * FROM users', 'AKIA****************', '0x7f3a9c', 'rm -rf /', 'pip install reqeusts'];
    g.font = `11px ${FONT_MONO}`;
    g.fillStyle = 'rgba(94,241,255,0.045)';
    for (let i = 0; i < 46; i++) g.fillText(snippets[i % snippets.length], rand() * W, rand() * H);

    // Build grid.
    for (let c2 = 0; c2 < GRID.cols; c2++) for (let r = 0; r < GRID.rows; r++) {
      if (game.path.tiles.has(`${c2},${r}`)) continue;
      g.strokeStyle = 'rgba(94,241,255,0.06)';
      g.strokeRect(c2 * T + 3.5, r * T + 3.5, T - 7, T - 7);
      g.fillStyle = 'rgba(94,241,255,0.22)';
      g.fillRect(c2 * T + 2, r * T + 2, 2, 2);
    }

    // Data conduit (the path).
    g.lineJoin = 'round'; g.lineCap = 'butt';
    pathPolyline(g, game.path);
    g.save(); g.shadowColor = '#1ec8ff'; g.shadowBlur = 24; g.strokeStyle = 'rgba(30,200,255,0.35)'; g.lineWidth = T * 0.9; g.stroke(); g.restore();
    pathPolyline(g, game.path); g.strokeStyle = 'rgba(94,241,255,0.55)'; g.lineWidth = T * 0.84; g.stroke();
    pathPolyline(g, game.path); g.strokeStyle = '#050a16'; g.lineWidth = T * 0.76; g.stroke();
    pathPolyline(g, game.path); g.strokeStyle = 'rgba(94,241,255,0.07)'; g.lineWidth = T * 0.5; g.stroke();
    return c;
  }

  function drawPathFlow(time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    pathPolyline(ctx, game.path);
    ctx.setLineDash([3, 26]);
    ctx.lineDashOffset = -time * 70;
    ctx.strokeStyle = 'rgba(94,241,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function drawGate(time) {
    const p = game.path.points[1];
    const y = p.y * T;
    ctx.save();
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = hexA('#ff2d55', 0.7 - i * 0.15);
      ctx.lineWidth = 2;
      ctx.beginPath();
      const rr = T * (0.45 + i * 0.16) + Math.sin(time * 3 + i) * 3;
      ctx.ellipse(0, y, rr * 0.45, rr, 0, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    }
    glow(ctx, 0, y, T * 1.4, '#ff2d55', 0.55);
    ctx.fillStyle = '#ff6b86';
    ctx.font = `600 11px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.fillText('INTERNET', 6, y - T * 0.95);
    ctx.restore();
  }

  function drawVault(time) {
    const v = game.path.end;
    const x = v.x * T, y = v.y * T, r = T * 0.8;
    const ratio = game.hp / game.maxHp;
    const hitCol = fx.baseHit > 0 ? '#ff2d55' : fx.heal > 0 ? '#3dffa2' : '#5ef1ff';
    glow(ctx, x, y, r * 2.6, hitCol, 0.45 + 0.15 * Math.sin(time * 2));
    ctx.save();
    poly(ctx, x, y, r, 6, Math.PI / 6);
    ctx.fillStyle = '#06111f'; ctx.fill();
    ctx.strokeStyle = hitCol; ctx.lineWidth = 2.5; ctx.stroke();
    // HP ring
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.arc(x, y, r + 9, 0, TAU); ctx.stroke();
    ctx.strokeStyle = ratio > 0.5 ? '#3dffa2' : ratio > 0.25 ? '#ffb22e' : '#ff2d55';
    ctx.beginPath(); ctx.arc(x, y, r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * ratio); ctx.stroke();
    // rotating dashed shield
    ctx.setLineDash([6, 10]); ctx.lineDashOffset = time * 20; ctx.lineWidth = 1.5;
    ctx.strokeStyle = hexA('#5ef1ff', 0.4);
    ctx.beginPath(); ctx.arc(x, y, r + 18, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // git-branch glyph
    ctx.strokeStyle = '#e8fbff'; ctx.fillStyle = '#e8fbff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 8, y - 14); ctx.lineTo(x - 8, y + 10);
    ctx.moveTo(x + 9, y - 8); ctx.quadraticCurveTo(x + 9, y + 2, x - 8, y + 4); ctx.stroke();
    for (const [cx, cy] of [[x - 8, y - 14], [x - 8, y + 12], [x + 9, y - 10]]) { ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, TAU); ctx.fill(); }
    ctx.font = `700 13px ${FONT_MONO}`; ctx.textAlign = 'center';
    ctx.fillText('main', x, y + r + 34);
    ctx.restore();
  }

  function drawRange(x, y, range, color, dashed = false, alpha = 0.5) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x * T, y * T, range * T, 0, TAU);
    ctx.fillStyle = hexA(color, 0.06); ctx.fill();
    if (dashed) ctx.setLineDash([6, 6]);
    ctx.strokeStyle = hexA(color, alpha); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  function drawTower(t, time) {
    const x = t.x * T, y = t.y * T, c = t.def.color;
    const disabled = t.disabledUntil > game.time;
    const firing = game.time - t.lastFire < 0.12;
    const sprite = getSprite(t.def);
    if (t.def.kind === 'aura' && !disabled) {
      const s = towerStats(t);
      ctx.save(); ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 3 + t.id);
      ctx.beginPath(); ctx.arc(x, y, s.range * T, 0, TAU); ctx.strokeStyle = c; ctx.setLineDash([2, 8]); ctx.stroke();
      ctx.restore();
    }
    glow(ctx, x, y, T * (firing ? 1.1 : 0.85), disabled ? '#556070' : c, disabled ? 0.2 : 0.4);
    if (sprite) { ctx.drawImage(sprite, x - T / 2, y - T / 2, T, T); return; }
    ctx.save();
    poly(ctx, x, y, T * 0.42, 6, Math.PI / 6);
    ctx.fillStyle = '#0a1222'; ctx.fill();
    ctx.strokeStyle = disabled ? '#556070' : c; ctx.lineWidth = 2; ctx.stroke();
    if (t.level > 0) {
      poly(ctx, x, y, T * 0.5, 6, Math.PI / 6);
      ctx.strokeStyle = hexA(c, 0.7); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = c;
      for (const dx of [-5, 5]) { ctx.beginPath(); ctx.arc(x + dx, y + T * 0.32, 2, 0, TAU); ctx.fill(); }
    }
    const aims = ['hitscan', 'projectile', 'beam'].includes(t.def.kind);
    if (aims && !disabled) {
      ctx.strokeStyle = firing ? '#ffffff' : c; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(t.angle) * T * 0.2, y + Math.sin(t.angle) * T * 0.2);
      ctx.lineTo(x + Math.cos(t.angle) * T * 0.48, y + Math.sin(t.angle) * T * 0.48);
      ctx.stroke();
    }
    drawIcon(ctx, t.def.icon, x, y - 1, T * 0.2, disabled ? '#6b7a8f' : firing ? '#ffffff' : c, t.def.name.en);
    if (disabled) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 40);
      ctx.strokeStyle = '#ff1744'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 8, y - 14); ctx.lineTo(x + 2, y - 2); ctx.lineTo(x - 3, y + 1); ctx.lineTo(x + 8, y + 14); ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemy(e, time) {
    const x = e.x * T, y = e.y * T, r = e.def.radius * T;
    if (x < -r * 2) return;
    const sprite = getSprite(e.def);
    glow(ctx, x, y, r * 3.2, e.def.color, e.def.boss ? 0.8 : 0.5);
    if (sprite) ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
    else drawEnemyShape(ctx, e.def, x, y, r, e.angle, time + e.id, e.hitFlash > 0 ? '#ffffff' : e.def.color);

    ctx.save();
    if (e.armor > 0) { // armor pips
      ctx.strokeStyle = '#a9bcd6'; ctx.lineWidth = 2;
      const n = Math.min(10, Math.ceil(e.armor));
      for (let i = 0; i < n; i++) {
        const a0 = -Math.PI / 2 + (i / 10) * TAU;
        ctx.beginPath(); ctx.arc(x, y, r + 5, a0, a0 + TAU / 10 - 0.18); ctx.stroke();
      }
    }
    if (e.stunUntil > game.time) {
      ctx.strokeStyle = '#ffb22e'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + (i * TAU) / 3;
        ctx.beginPath(); ctx.arc(x, y, r + 9, a, a + 0.6); ctx.stroke();
      }
    } else if (e.slowed > 0) {
      ctx.strokeStyle = 'rgba(255,178,46,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r + 8, 0, TAU); ctx.stroke();
    }
    if (e.hp < e.maxHp && !e.def.boss) {
      const w = Math.max(20, r * 2.4);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - w / 2, y - r - 12, w, 4);
      ctx.fillStyle = e.hp / e.maxHp > 0.5 ? '#3dffa2' : e.hp / e.maxHp > 0.25 ? '#ffb22e' : '#ff2d55';
      ctx.fillRect(x - w / 2, y - r - 12, (w * Math.max(0, e.hp)) / e.maxHp, 4);
    }
    if (e.def.boss) {
      ctx.font = `700 12px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('0-DAY', x, y - r - 12);
    }
    ctx.restore();
  }

  function drawProjectiles() {
    for (const p of game.projectiles) {
      const x = p.x * T, y = p.y * T;
      glow(ctx, x, y, 16, p.color, 0.9);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
    }
  }

  function drawFx() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of fx.rings) {
      const k = 1 - r.life / r.max;
      ctx.globalAlpha = Math.max(0, r.life / r.max);
      ctx.strokeStyle = r.color; ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(r.x * T, r.y * T, (r.r0 + (r.r1 - r.r0) * k) * T, 0, TAU); ctx.stroke();
    }
    for (const l of fx.lines) {
      ctx.globalAlpha = Math.max(0, l.life / l.max);
      ctx.strokeStyle = l.color; ctx.lineWidth = l.width; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(l.x1 * T, l.y1 * T); ctx.lineTo(l.x2 * T, l.y2 * T); ctx.stroke();
    }
    for (const p of fx.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x * T - p.size / 2, p.y * T - p.size / 2, p.size, p.size);
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    for (const o of fx.texts) {
      ctx.globalAlpha = Math.min(1, (o.life / o.max) * 1.5);
      ctx.font = `700 ${o.size}px ${FONT_MONO}`;
      ctx.fillStyle = o.color;
      ctx.fillText(o.str, o.x * T, o.y * T);
    }
    ctx.restore();
  }

  function drawPlacement() {
    if (ui.selected) {
      const s = towerStats(ui.selected);
      if (s.range) drawRange(ui.selected.x, ui.selected.y, s.range, ui.selected.def.color, false, 0.7);
    }
    if (!ui.placing || !ui.hover) return;
    const def = ui.placingDef;
    const { col, row } = ui.hover;
    const ok = canBuild(game, col, row) && game.credits >= def.cost;
    const color = ok ? def.color : '#ff2d55';
    ctx.save();
    ctx.fillStyle = hexA(color, 0.15); ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.fillRect(col * T + 2, row * T + 2, T - 4, T - 4);
    ctx.strokeRect(col * T + 2, row * T + 2, T - 4, T - 4);
    if (def.levels[0].range) drawRange(col + 0.5, row + 0.5, def.levels[0].range, color, true, 0.8);
    ctx.globalAlpha = 0.8;
    drawIcon(ctx, def.icon, (col + 0.5) * T, (row + 0.5) * T, T * 0.2, color, def.name.en);
    ctx.restore();
  }

  function drawBossBar(time) {
    const boss = game.enemies.find((e) => e.def.boss);
    if (fx.bossAlert > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, fx.bossAlert) * (0.6 + 0.4 * Math.sin(time * 14));
      ctx.fillStyle = 'rgba(255,23,68,0.12)'; ctx.fillRect(0, H / 2 - 40, W, 80);
      ctx.font = `700 44px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff1744'; ctx.fillText(tr('bossWarning'), W / 2, H / 2);
      ctx.restore();
    }
    if (!boss) return;
    const w = 420, x = (W - w) / 2, y = 14;
    ctx.save();
    ctx.fillStyle = 'rgba(10,0,4,0.8)'; ctx.fillRect(x - 2, y - 2, w + 4, 14);
    ctx.fillStyle = '#ff1744'; ctx.fillRect(x, y, (w * Math.max(0, boss.hp)) / boss.maxHp, 10);
    glow(ctx, x + (w * boss.hp) / boss.maxHp, y + 5, 22, '#ff1744', 0.9);
    ctx.font = `600 11px ${FONT_UI}`; ctx.fillStyle = '#ffd6de'; ctx.textAlign = 'center';
    ctx.fillText(`${tr('bossLabel')} · ${Math.ceil(boss.hp)}`, W / 2, y + 26);
    ctx.restore();
  }

  function draw(time) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sh = fx.shake * 9;
    if (sh) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    ctx.drawImage(bg, 0, 0, W, H);
    drawPathFlow(time);
    drawGate(time);
    drawVault(time);
    drawPlacement();
    for (const t of game.towers) drawTower(t, time);
    for (const e of game.enemies) drawEnemy(e, time);
    drawProjectiles();
    drawFx();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (fx.baseHit > 0) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
      g.addColorStop(0, 'rgba(255,45,85,0)'); g.addColorStop(1, `rgba(255,45,85,${fx.baseHit * 0.6})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${fx.flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
    drawBossBar(time);
  }

  // Converts a pointer event to a tile (handles CSS scaling).
  function tileFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * W;
    const y = ((ev.clientY - rect.top) / rect.height) * H;
    return { col: Math.floor(x / T), row: Math.floor(y / T) };
  }

  resize();
  return { draw, resize, tileFromEvent, size: { W, H } };
}

