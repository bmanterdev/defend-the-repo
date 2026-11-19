import { on } from './events.js';

export function createEffects(game) {
  const fx = { lines: [], rings: [], shake: 0 };
  on(game, 'fire', ({ tower, unit }) => {
    fx.lines.push({ x: tower.x, y: tower.y, x2: unit.x, y2: unit.y, color: tower.def.color, life: 0.6 });
  });
  for (const name of ['remediated', 'rejected', 'deployed']) {
    on(game, name, ({ unit }) => fx.rings.push({ x: unit.x, y: unit.y, color: name === 'deployed' ? '#3dffa2' : '#5ef1ff', life: 0.8 }));
  }
  on(game, 'baseHit', () => { fx.shake = 0.5; });
  on(game, 'reset', () => { fx.lines.length = fx.rings.length = 0; fx.shake = 0; });
  fx.update = (dt) => {
    for (const item of [...fx.lines, ...fx.rings]) item.life -= dt;
    fx.lines = fx.lines.filter((l) => l.life > 0);
    fx.rings = fx.rings.filter((r) => r.life > 0);
    fx.shake = Math.max(0, fx.shake - dt);
  };
  return fx;
}
