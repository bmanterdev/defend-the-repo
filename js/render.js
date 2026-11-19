import { GRID, ZONES, THREATS } from './config.js';
import { NODES, ROUTES } from './scenarios.js';
import { placementReason } from './map.js';
import { loc } from './i18n.js';
import { getSprite } from './sprites.js';

const T = GRID.tile, W = GRID.cols * T, H = GRID.rows * T;
const FONT = "'JetBrains Mono', monospace";

function hex(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 6;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * radius, y + Math.sin(a) * radius);
  }
  ctx.closePath();
}

export function createRenderer(canvas, game, fx, ui) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  function label(text, x, y, color = '#b3c9e6', size = 10) {
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = 'center';
    ctx.fillText(text, x, y);
  }
  function draw(time) {
    const motionTime = ui.reduced ? 0 : time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#060b15'; ctx.fillRect(0, 0, W, H);
    if (!ui.reduced && fx.shake) ctx.translate(Math.sin(time * 70) * fx.shake * 5, Math.cos(time * 87) * fx.shake * 5);
    for (const z of ZONES) {
      ctx.fillStyle = `${z.color}08`;
      ctx.fillRect(z.x * T, z.y * T, z.w * T, z.h * T);
      ctx.strokeStyle = `${z.color}22`;
      ctx.strokeRect(z.x * T + 3, z.y * T + 3, z.w * T - 6, z.h * T - 6);
      ctx.textAlign = 'left'; ctx.font = `10px ${FONT}`; ctx.fillStyle = `${z.color}aa`;
      ctx.fillText(loc(z.name), (z.x + 0.25) * T, (z.y + 0.45) * T);
    }
    for (let c = 0; c < GRID.cols; c++) for (let r = 0; r < GRID.rows; r++) {
      const valid = ui.placing && !placementReason(game, ui.placing, c, r);
      ctx.fillStyle = valid ? '#5ef1ff19' : '#b4cde60b';
      ctx.fillRect(c * T + 5, r * T + 5, T - 10, T - 10);
      if (valid) { ctx.strokeStyle = '#5ef1ff33'; ctx.strokeRect(c * T + 5, r * T + 5, T - 10, T - 10); }
    }
    const routes = new Set(['developer', ...game.scenario.waves.flatMap((w) => w.routes)]);
    if (game.scenario.arsenal.includes('dependencyReview')) routes.add('dependency');
    for (const w of game.scenario.waves) for (const threat of w.threats) if (ROUTES[threat]) routes.add(threat);
    const activeEdges = new Set([...routes].flatMap((id) => ROUTES[id].slice(1).map((to, i) => `${ROUTES[id][i]}:${to}`)));
    for (const edge of Object.values(game.map.edges)) {
      if (!activeEdges.has(edge.id)) continue;
      ctx.beginPath();
      edge.points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x * T, p.y * T));
      ctx.strokeStyle = '#183347'; ctx.lineWidth = 19; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = '#070e1c'; ctx.lineWidth = 14; ctx.stroke();
      ctx.save();
      ctx.setLineDash([2, 20]); ctx.lineDashOffset = -motionTime * 28;
      ctx.strokeStyle = edge.from === 'oss' ? '#bc9fff99' : '#5ef1ff99'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      const s = edge.segs.find((seg) => seg.len > 1);
      if (s) {
        const x = (s.a.x + s.b.x) / 2 * T, y = (s.a.y + s.b.y) / 2 * T;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x));
        ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(2, 0); ctx.lineTo(-4, 4);
        ctx.strokeStyle = '#5ef1ff77'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      }
    }
    const visibleNodes = new Set([...activeEdges].flatMap((id) => id.split(':')));
    for (const [id, node] of Object.entries(NODES)) {
      if (!visibleNodes.has(id)) continue;
      const x = (node.x + 0.5) * T, y = (node.y + 0.5) * T;
      const tower = game.towers.find((tw) => tw.def.socket === id);
      const color = tower?.def.color || (id === 'production' ? '#3dffa2' : node.socket ? '#ffbd55' : '#5ef1ff');
      ctx.save();
      ctx.shadowColor = color; ctx.shadowBlur = 12;
      if (node.socket) {
        ctx.fillStyle = '#0c1826'; ctx.strokeStyle = color; ctx.lineWidth = tower ? 3 : 1;
        ctx.setLineDash(tower ? [] : [4, 3]);
        ctx.fillRect(x - 15, y - 22, 30, 44); ctx.strokeRect(x - 15, y - 22, 30, 44);
      } else {
        hex(ctx, x, y, id === 'production' ? 30 : 22);
        ctx.fillStyle = '#091627'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.restore();
      label(tower ? tower.def.icon : id === 'production' ? `${game.hp}` : node.socket ? '+' : id === 'oss' ? 'OSS' : id === 'pr' ? 'PR' : id === 'main' ? 'git' : '>', x, y + 5, color, 14);
      label(loc(node.name), x, y + (id === 'production' ? 49 : 39), color, 10);
      if (id === 'production') {
        ctx.beginPath(); ctx.arc(x, y, 37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * game.hp / game.maxHp);
        ctx.lineWidth = 4; ctx.strokeStyle = game.hp > 8 ? '#3dffa2' : '#ff527a'; ctx.stroke();
      }
    }
    for (const tower of game.towers) {
      if (tower.def.socket) continue;
      const x = tower.x * T, y = tower.y * T;
      if (tower.id === ui.selected?.id && tower.def.range) {
        ctx.beginPath(); ctx.arc(x, y, (tower.def.range + tower.level) * T, 0, Math.PI * 2);
        ctx.fillStyle = `${tower.def.color}08`; ctx.fill(); ctx.strokeStyle = `${tower.def.color}44`; ctx.stroke();
      }
      hex(ctx, x, y, 17 + tower.level * 3);
      ctx.fillStyle = '#0a1422'; ctx.fill(); ctx.strokeStyle = tower.def.color; ctx.lineWidth = 2; ctx.stroke();
      const sprite = getSprite(tower.def);
      if (sprite) ctx.drawImage(sprite, x - 18, y - 18, 36, 36);
      else label(tower.def.icon, x, y + 5, tower.def.color, 15);
      if (tower.level) label('II', x, y + 30, tower.def.color, 9);
    }
    for (const unit of game.units) {
      if (!['moving', 'held'].includes(unit.state)) continue;
      const x = unit.x * T, y = unit.y * T + (unit.state === 'held' ? (unit.id % 3 - 1) * 13 : 0);
      const color = unit.resolved ? '#3dffa2' : unit.revealed ? THREATS[unit.threat]?.color || '#ffbd55' : '#a9dbeb';
      const sprite = unit.revealed && !unit.resolved ? getSprite(THREATS[unit.threat]) : null;
      ctx.save(); ctx.translate(x, y); ctx.rotate(unit.angle);
      ctx.fillStyle = '#09131f'; ctx.strokeStyle = color; ctx.lineWidth = 2;
      if (sprite) ctx.drawImage(sprite, -12, -12, 24, 24);
      else if (unit.revealed && !unit.resolved) {
        ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else { ctx.fillRect(-8, -6, 16, 12); ctx.strokeRect(-8, -6, 16, 12); }
      ctx.restore();
      if (unit.state === 'held') label(unit.repair ? '+' : 'II', x, y - 13, color, 12);
      if (ui.unitId === unit.id) { ctx.strokeStyle = '#fff'; ctx.strokeRect(x - 15, y - 15, 30, 30); }
    }
    if (!ui.reduced) {
      for (const line of fx.lines) {
        ctx.globalAlpha = Math.min(1, line.life * 2);
        ctx.beginPath(); ctx.moveTo(line.x * T, line.y * T); ctx.lineTo(line.x2 * T, line.y2 * T);
        ctx.strokeStyle = line.color; ctx.lineWidth = 2; ctx.stroke();
      }
      for (const ring of fx.rings) {
        ctx.globalAlpha = ring.life;
        ctx.beginPath(); ctx.arc(ring.x * T, ring.y * T, (1 - ring.life) * 45 + 5, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const hover = ui.hover;
    if (hover) {
      const color = !ui.placing || !placementReason(game, ui.placing, hover.col, hover.row) ? '#5ef1ff' : '#ff527a';
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.strokeRect(hover.col * T + 2, hover.row * T + 2, T - 4, T - 4);
      if (ui.placing) label('+', (hover.col + 0.5) * T, (hover.row + 0.6) * T, color, 25);
    }
  }
  function tileFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    return { col: Math.floor((ev.clientX - rect.left) / rect.width * GRID.cols), row: Math.floor((ev.clientY - rect.top) / rect.height * GRID.rows) };
  }
  resize();
  return { draw, resize, tileFromEvent };
}
