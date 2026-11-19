// Visual-only effects driven by game events: particles, beams, rings, floating text, shake.
// Holds no game rules — deleting this module would leave the game fully playable.
import { on } from './events.js';

export function createEffects(game) {
  const fx = { particles: [], lines: [], rings: [], texts: [], shake: 0, flash: 0, baseHit: 0, heal: 0, bossAlert: 0 };

  const burst = (x, y, color, n = 10, speed = 3, life = 0.5, size = 2.5) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size: size * (0.5 + Math.random()) });
    }
  };
  const ring = (x, y, color, r0, r1, life = 0.5, width = 3) => fx.rings.push({ x, y, color, r0, r1, life, max: life, width });
  const line = (x1, y1, x2, y2, color, width, life) => fx.lines.push({ x1, y1, x2, y2, color, width, life, max: life });
  const text = (x, y, str, color, size = 13, life = 0.9) => fx.texts.push({ x, y, str, color, size, life, max: life });

  on(game, 'fire', ({ tower: t, target, kind, x2, y2, range }) => {
    const c = t.def.color;
    if (kind === 'hitscan') { line(t.x, t.y, target.x, target.y, c, 2, 0.09); burst(target.x, target.y, c, 4, 2, 0.25, 2); }
    if (kind === 'beam') {
      line(t.x, t.y, x2, y2, c, 7, 0.3);
      line(t.x, t.y, x2, y2, '#ffffff', 2, 0.18);
      for (let i = 0; i < 10; i++) { const k = Math.random(); burst(t.x + (x2 - t.x) * k, t.y + (y2 - t.y) * k, c, 1, 1.5, 0.4, 2); }
    }
    if (kind === 'projectile') burst(t.x, t.y, c, 3, 1.5, 0.2, 2);
    if (kind === 'aura') { ring(t.x, t.y, c, 0.2, range, 0.6, 4); ring(t.x, t.y, '#ffffff', 0.1, range * 0.8, 0.4, 1.5); }
    if (kind === 'support') {
      const v = game.path.end;
      line(t.x, t.y, v.x, v.y, c, 3, 0.6);
      ring(t.x, t.y, c, 0.2, 0.9, 0.5, 3);
    }
  });

  on(game, 'impact', ({ x, y, color, shred }) => {
    burst(x, y, color, 8, 2.5, 0.35, 2.5);
    if (shred) text(x, y - 0.3, `-${shred} ARM`, color, 11, 0.7);
  });

  on(game, 'hit', ({ enemy }) => { if (Math.random() < 0.3) burst(enemy.x, enemy.y, enemy.def.color, 2, 1.5, 0.2, 1.5); });

  on(game, 'kill', ({ enemy: e }) => {
    const big = e.def.boss;
    burst(e.x, e.y, e.def.color, big ? 120 : 16, big ? 7 : 3.5, big ? 1.6 : 0.6, big ? 4 : 2.5);
    burst(e.x, e.y, '#ffffff', big ? 40 : 4, big ? 5 : 2, 0.4, 1.5);
    ring(e.x, e.y, e.def.color, e.def.radius, e.def.radius * (big ? 8 : 3), big ? 1.2 : 0.35, big ? 6 : 2);
    if (e.def.reward) text(e.x, e.y - 0.2, `+${e.def.reward}`, '#ffd23f', 12, 0.8);
    if (big) { fx.shake = 1.2; fx.flash = 0.6; }
  });

  on(game, 'blink', ({ enemy, from, to }) => {
    line(from.x, from.y, to.x, to.y, enemy.def.color, 2, 0.35);
    burst(from.x, from.y, enemy.def.color, 8, 2, 0.4, 2);
    burst(to.x, to.y, enemy.def.color, 8, 2, 0.4, 2);
  });

  on(game, 'emp', ({ enemy, radius }) => {
    ring(enemy.x, enemy.y, '#ff1744', 0.3, radius, 0.8, 5);
    ring(enemy.x, enemy.y, '#ffffff', 0.2, radius * 0.7, 0.5, 2);
    text(enemy.x, enemy.y - 0.8, 'EMP', '#ff1744', 16, 1);
    fx.shake = Math.max(fx.shake, 0.5);
  });

  on(game, 'baseHit', ({ amount }) => {
    const v = game.path.end;
    burst(v.x, v.y, '#ff2d55', 24, 4, 0.7, 3);
    text(v.x, v.y - 0.9, `-${amount}`, '#ff2d55', 18, 1);
    fx.shake = Math.max(fx.shake, 0.35 + amount * 0.05);
    fx.baseHit = 0.5;
  });

  on(game, 'heal', ({ amount }) => {
    const v = game.path.end;
    text(v.x, v.y - 0.9, `+${amount} HP`, '#3dffa2', 15, 1);
    ring(v.x, v.y, '#3dffa2', 0.4, 1.4, 0.6, 3);
    fx.heal = 0.6;
  });

  on(game, 'spawn', ({ enemy }) => {
    if (enemy.def.boss) { fx.bossAlert = 3; fx.shake = 0.8; }
  });

  on(game, 'place', ({ tower: t }) => { ring(t.x, t.y, t.def.color, 0.1, 1.1, 0.5, 3); burst(t.x, t.y, t.def.color, 14, 3, 0.5); });
  on(game, 'upgrade', ({ tower: t }) => { ring(t.x, t.y, '#ffffff', 0.1, 1.4, 0.6, 3); burst(t.x, t.y, t.def.color, 24, 4, 0.7); });
  on(game, 'sell', ({ tower: t }) => burst(t.x, t.y, '#ffd23f', 12, 2.5, 0.5));
  on(game, 'reset', () => {
    fx.particles.length = fx.lines.length = fx.rings.length = fx.texts.length = 0;
    fx.shake = fx.flash = fx.baseHit = fx.heal = fx.bossAlert = 0;
  });

  fx.update = (dt) => {
    for (const p of fx.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
    for (const arr of [fx.lines, fx.rings]) for (const o of arr) o.life -= dt;
    for (const o of fx.texts) { o.life -= dt; o.y -= dt * 0.6; }
    fx.particles = fx.particles.filter((p) => p.life > 0).slice(-900);
    fx.lines = fx.lines.filter((o) => o.life > 0);
    fx.rings = fx.rings.filter((o) => o.life > 0);
    fx.texts = fx.texts.filter((o) => o.life > 0);
    for (const k of ['shake', 'flash', 'baseHit', 'heal', 'bossAlert']) fx[k] = Math.max(0, fx[k] - dt);
  };

  return fx;
}
