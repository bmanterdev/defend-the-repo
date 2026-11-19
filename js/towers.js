// Tower placement, upgrades and per-kind attack behaviours. Pure logic, no DOM.
import { TOWERS, ECONOMY } from './config.js';
import { canBuild, tileKey } from './map.js';
import { damageEnemy } from './enemies.js';
import { emit } from './events.js';

export const towerStats = (t) => t.def.levels[t.level];
export const upgradeCost = (t) => t.def.levels[t.level + 1]?.upgradeCost ?? null;
export const sellValue = (t) => Math.floor(t.spent * ECONOMY.sellRefund);

export function placeTower(game, type, col, row) {
  const def = TOWERS[type];
  if (!def || !canBuild(game, col, row) || game.credits < def.cost) return null;
  const t = {
    id: game.nextId++, type, def, level: 0, col, row, x: col + 0.5, y: row + 0.5,
    cooldown: 0, timer: 0, disabledUntil: 0, spent: def.cost, angle: -Math.PI / 2, lastFire: -1,
  };
  game.credits -= def.cost;
  game.stats.spent += def.cost;
  game.towers.push(t);
  game.occupied.set(tileKey(col, row), t);
  emit(game, 'place', { tower: t });
  return t;
}

export function upgradeTower(game, t) {
  const cost = upgradeCost(t);
  if (cost == null || game.credits < cost) return false;
  game.credits -= cost;
  game.stats.spent += cost;
  t.spent += cost;
  t.level += 1;
  emit(game, 'upgrade', { tower: t });
  return true;
}

export function sellTower(game, t) {
  game.credits += sellValue(t);
  game.towers = game.towers.filter((x) => x !== t);
  game.occupied.delete(tileKey(t.col, t.row));
  emit(game, 'sell', { tower: t });
}

export const towerAt = (game, col, row) => game.occupied.get(tileKey(col, row)) || null;

const inRange = (t, e, range) => Math.hypot(e.x - t.x, e.y - t.y) <= range + e.def.radius;

// "First" targeting: the enemy furthest along the path.
function leadTarget(game, t, range) {
  let best = null;
  for (const e of game.enemies) {
    if (e.alive && inRange(t, e, range) && (!best || e.dist > best.dist)) best = e;
  }
  return best;
}

function aimAndCooldown(game, t, s) {
  const target = leadTarget(game, t, s.range);
  if (target) t.angle = Math.atan2(target.y - t.y, target.x - t.x);
  if (!target || t.cooldown > 0) return null;
  t.cooldown = 1 / s.rate;
  t.lastFire = game.time;
  return target;
}

const BEHAVIOURS = {
  hitscan(game, t, s) {
    const target = aimAndCooldown(game, t, s);
    if (!target) return;
    emit(game, 'fire', { tower: t, target, kind: 'hitscan' });
    damageEnemy(game, target, s.damage, { bonusVs: s.bonusVs, source: t });
  },

  projectile(game, t, s) {
    const target = aimAndCooldown(game, t, s);
    if (!target) return;
    game.projectiles.push({
      id: game.nextId++, x: t.x, y: t.y, target, tower: t, speed: s.projectileSpeed,
      damage: s.damage, shred: s.shred || 0, bonusVs: s.bonusVs, color: t.def.color,
    });
    emit(game, 'fire', { tower: t, target, kind: 'projectile' });
  },

  beam(game, t, s) {
    const target = aimAndCooldown(game, t, s);
    if (!target) return;
    const dx = Math.cos(t.angle), dy = Math.sin(t.angle);
    const x2 = t.x + dx * s.range, y2 = t.y + dy * s.range;
    emit(game, 'fire', { tower: t, target, kind: 'beam', x2, y2 });
    for (const e of [...game.enemies]) {
      const ex = e.x - t.x, ey = e.y - t.y;
      const along = ex * dx + ey * dy;
      const across = Math.abs(ex * dy - ey * dx);
      if (along >= 0 && along <= s.range + e.def.radius && across <= s.beamWidth / 2 + e.def.radius) {
        damageEnemy(game, e, s.damage, { bonusVs: s.bonusVs, source: t });
      }
    }
  },

  aura(game, t, s, dt) {
    let any = false;
    for (const e of game.enemies) {
      if (!e.alive || !inRange(t, e, s.range)) continue;
      any = true;
      e.slow = Math.max(e.slow, e.def.boss ? s.slow * 0.5 : s.slow);
    }
    t.timer = Math.min(s.pulseEvery, t.timer + dt);
    if (any && t.timer >= s.pulseEvery) {
      t.timer = 0;
      t.lastFire = game.time;
      for (const e of game.enemies) {
        if (e.alive && !e.def.boss && inRange(t, e, s.range)) e.stunUntil = Math.max(e.stunUntil, game.time + s.stun);
      }
      emit(game, 'fire', { tower: t, kind: 'aura', range: s.range });
    }
  },

  support(game, t, s, dt) {
    if (!game.waveActive) return;
    t.timer += dt;
    if (t.timer < s.healEvery) return;
    t.timer = 0;
    t.lastFire = game.time;
    const before = game.hp;
    game.hp = Math.min(game.maxHp, game.hp + s.heal);
    emit(game, 'fire', { tower: t, kind: 'support' });
    if (game.hp > before) emit(game, 'heal', { tower: t, amount: game.hp - before });
  },
};

export function updateTowers(game, dt) {
  for (const t of game.towers) {
    t.cooldown = Math.max(0, t.cooldown - dt);
    if (t.disabledUntil > game.time) continue;
    const behave = BEHAVIOURS[t.def.kind];
    if (behave) behave(game, t, towerStats(t), dt);
  }
}

export function updateProjectiles(game, dt) {
  for (const p of game.projectiles) {
    if (!p.target.alive) {
      // Retarget to the closest live enemy nearby, otherwise fizzle.
      let best = null, bestD = 1.5;
      for (const e of game.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (e.alive && d < bestD) { best = e; bestD = d; }
      }
      if (!best) { p.dead = true; continue; }
      p.target = best;
    }
    const dx = p.target.x - p.x, dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= step + p.target.def.radius * 0.5) {
      p.dead = true;
      p.target.armor = Math.max(0, p.target.armor - p.shred);
      emit(game, 'impact', { x: p.target.x, y: p.target.y, color: p.color, shred: p.shred });
      damageEnemy(game, p.target, p.damage, { bonusVs: p.bonusVs, source: p.tower });
    } else {
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    }
  }
  game.projectiles = game.projectiles.filter((p) => !p.dead);
}
