// Path geometry and build-grid rules. Pure logic, no DOM.
import { GRID, PATH } from './config.js';

const key = (c, r) => `${c},${r}`;

// Converts waypoints to tile-centre coordinates and pre-computes segment lengths
// so any enemy position can be expressed as a single `dist` along the path.
export function buildPath(waypoints = PATH) {
  const points = waypoints.map(([c, r]) => ({ x: c + 0.5, y: r + 0.5 }));
  const segs = [];
  let length = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, len, start: length, angle: Math.atan2(b.y - a.y, b.x - a.x) });
    length += len;
  }
  const tiles = new Set();
  for (const s of segs) {
    const steps = Math.ceil(s.len * 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      tiles.add(key(Math.floor(s.a.x + (s.b.x - s.a.x) * t), Math.floor(s.a.y + (s.b.y - s.a.y) * t)));
    }
  }
  // Keep the vault surroundings clear.
  const end = waypoints[waypoints.length - 1];
  for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) tiles.add(key(end[0] + dc, end[1] + dr));
  return { points, segs, length, tiles, start: points[0], end: points[points.length - 1] };
}

export function pointAt(path, dist) {
  const d = Math.max(0, Math.min(dist, path.length));
  for (const s of path.segs) {
    if (d <= s.start + s.len) {
      const t = s.len ? (d - s.start) / s.len : 0;
      return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, angle: s.angle };
    }
  }
  const last = path.segs[path.segs.length - 1];
  return { x: last.b.x, y: last.b.y, angle: last.angle };
}

export function inBounds(col, row) {
  return col >= 0 && row >= 0 && col < GRID.cols && row < GRID.rows;
}

export function isPathTile(path, col, row) {
  return path.tiles.has(key(col, row));
}

export function canBuild(game, col, row) {
  return inBounds(col, row) && !isPathTile(game.path, col, row) && !game.occupied.has(key(col, row));
}

export { key as tileKey };
