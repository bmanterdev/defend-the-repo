import { GRID, TOWERS, ZONES } from './config.js';
import { NODES, ROUTES } from './scenarios.js';

export const tileKey = (c, r) => `${c},${r}`;
export const inBounds = (c, r) => c >= 0 && r >= 0 && c < GRID.cols && r < GRID.rows;

export function buildPath(waypoints) {
  const points = waypoints.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
  const segs = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, len, start: length });
    length += len;
  }
  return { points, segs, length };
}

export function pointAt(path, distance) {
  const d = Math.max(0, Math.min(distance, path.length));
  const s = path.segs.find((seg) => d <= seg.start + seg.len) || path.segs.at(-1);
  const k = s.len ? (d - s.start) / s.len : 0;
  return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k, angle: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) };
}

export function buildMap() {
  const edges = {};
  const tiles = new Set();
  for (const route of Object.values(ROUTES)) {
    for (let i = 1; i < route.length; i++) {
      const from = route[i - 1], to = route[i], id = `${from}:${to}`;
      if (edges[id]) continue;
      const a = NODES[from], b = NODES[to];
      let waypoints = [[a.x, a.y], [b.x, a.y], [b.x, b.y]];
      if (from === 'oss' && to === 'pr') waypoints = [[6, 6], [9, 6], [9, 2], [11, 2]];
      if (from === 'fork') waypoints = [[12, 6], [12, 4], [11, 4], [11, 2]];
      if (from === 'branch' && to === 'merge') waypoints = [[7, 2], [7, 0], [14, 0], [14, 2]];
      if (from === 'oss' && to === 'build') waypoints = [[6, 6], [6, 7], [21, 7], [21, 6]];
      waypoints = waypoints.filter((p, n, all) => !n || p[0] !== all[n - 1][0] || p[1] !== all[n - 1][1]);
      const edge = edges[id] = { id, from, to, ...buildPath(waypoints) };
      for (let d = 0; d <= edge.length; d += 0.1) {
        const p = pointAt(edge, d);
        tiles.add(tileKey(Math.floor(p.x), Math.floor(p.y)));
      }
    }
  }
  return { edges, tiles, nodes: NODES, routes: ROUTES };
}

export function placementReason(game, type, col, row) {
  const def = TOWERS[type];
  if (!def || !game.scenario.arsenal.includes(type)) return 'unavailable';
  if (!inBounds(col, row)) return 'outside';
  if (game.occupied.has(tileKey(col, row))) return 'occupied';
  const socket = Object.entries(NODES).find(([, n]) => n.socket && n.x === col && n.y === row)?.[0];
  if (def.socket) return socket === def.socket ? null : 'socketRequired';
  if (socket || Object.values(NODES).some((n) => Math.abs(n.x - col) <= 0 && Math.abs(n.y - row) <= 0) || game.map.tiles.has(tileKey(col, row))) return 'pathBlocked';
  const zone = ZONES.find((z) => def.zones.includes(z.id) && col >= z.x && col < z.x + z.w && row >= z.y && row < z.y + z.h);
  return zone ? null : 'wrongZone';
}

export const canBuild = (game, col, row, type) => placementReason(game, type, col, row) === null;
