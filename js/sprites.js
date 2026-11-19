// Optional sprite hook. Everything is drawn procedurally by default; to use art instead,
// drop a PNG in assets/sprites/ and add `sprite: 'assets/sprites/<file>.png'` to any
// TOWERS or ENEMIES entry in config.js. Missing/failed images fall back to procedural art.
const cache = new Map();

export function loadSprites(...defGroups) {
  for (const group of defGroups) {
    for (const def of Object.values(group)) {
      if (!def.sprite) continue;
      const img = new Image();
      img.onload = () => cache.set(def, img);
      img.src = def.sprite;
    }
  }
}

export const getSprite = (def) => cache.get(def) || null;
