// Enemy spawning, movement, special abilities and damage. Pure logic, no DOM.
import { ENEMIES, ECONOMY } from './config.js';
import { pointAt } from './map.js';
import { emit } from './events.js';

export function spawnEnemy(game, type, { hpMult = 1, dist = 0 } = {}) {
  const def = ENEMIES[type];
  const hp = Math.round(def.hp * hpMult);
  const e = {
    id: game.nextId++, type, def, hp, maxHp: hp, hpMult,
    armor: def.armor, speed: def.speed, dist,
    x: 0, y: 0, angle: 0,
    slow: 0, slowed: 0, stunUntil: 0, hitFlash: 0,
    blinkTimer: def.blink ? Math.random() * def.blink.every * 0.5 : 0,
    empTimer: 0, alive: true, born: game.time,
  };
  Object.assign(e, pointAt(game.path, dist));
  game.enemies.push(e);
  emit(game, 'spawn', { enemy: e });
  return e;
}

// Applies type bonus and armor; returns damage actually dealt.
export function damageEnemy(game, e, raw, { bonusVs, source } = {}) {
  if (!e.alive) return 0;
  const dmg = raw * (bonusVs?.[e.type] ?? 1);
  const dealt = Math.max(dmg * ECONOMY.minDamageRatio, dmg - e.armor);
  e.hp -= dealt;
  e.hitFlash = 0.12;
  emit(game, 'hit', { enemy: e, amount: dealt, source });
  if (e.hp <= 0) killEnemy(game, e);
  return dealt;
}

function killEnemy(game, e) {
  e.alive = false;
  game.credits += e.def.reward;
  game.stats.kills += 1;
  emit(game, 'kill', { enemy: e });
  if (e.def.boss) emit(game, 'bossDown', { enemy: e });
  const split = e.def.split;
  if (split) {
    for (let i = 0; i < split.count; i++) {
      const m = spawnEnemy(game, split.into, { hpMult: e.hpMult, dist: Math.max(0, e.dist - i * 0.3) });
      m.stunUntil = game.time + 0.25; // brief pop-out pause so the split is readable
    }
  }
}

function leak(game, e) {
  e.alive = false;
  game.hp = Math.max(0, game.hp - e.def.damage);
  game.stats.leaks += 1;
  emit(game, 'baseHit', { enemy: e, amount: e.def.damage });
  if (game.hp <= 0 && game.status === 'playing') {
    game.status = 'lost';
    emit(game, 'gameOver', { won: false });
  }
}

export function updateEnemies(game, dt) {
  for (const e of game.enemies) {
    if (!e.alive) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    const stunned = e.stunUntil > game.time;
    const mult = stunned ? 0 : 1 - e.slow;
    e.dist += e.speed * mult * dt;

    const blink = e.def.blink;
    if (blink && !stunned) {
      e.blinkTimer += dt;
      if (e.blinkTimer >= blink.every) {
        e.blinkTimer = 0;
        const from = { x: e.x, y: e.y };
        e.dist += blink.distance;
        Object.assign(e, pointAt(game.path, e.dist));
        emit(game, 'blink', { enemy: e, from, to: { x: e.x, y: e.y } });
      }
    }

    const emp = e.def.emp;
    if (emp) {
      e.empTimer += dt;
      if (e.empTimer >= emp.every) {
        e.empTimer = 0;
        for (const t of game.towers) {
          if (Math.hypot(t.x - e.x, t.y - e.y) <= emp.radius) t.disabledUntil = game.time + emp.duration;
        }
        emit(game, 'emp', { enemy: e, radius: emp.radius });
      }
    }

    Object.assign(e, pointAt(game.path, e.dist));
    e.slowed = e.slow; // kept for rendering
    e.slow = 0;        // auras re-apply every tick
    if (e.dist >= game.path.length) leak(game, e);
    if (game.status !== 'playing') break;
  }
  game.enemies = game.enemies.filter((e) => e.alive);
}
