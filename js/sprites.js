// Optional sprite hook. Everything is drawn procedurally by default; to use art instead,
// drop a PNG in assets/sprites/ and add `sprite: 'assets/sprites/<file>.png'` to any
// TOWERS or THREATS entry in config.js. Failed images report a warning and keep procedural art.
const cache = new Map();

export function loadSprites(...defGroups) {
  for (const group of defGroups) {
    for (const def of Object.values(group)) {
      if (!def.sprite) continue;
      const img = new Image();
      img.onload = () => cache.set(def, img);
      img.onerror = () => console.warn(`Sprite could not be loaded: ${def.sprite}. Keeping procedural art.`);
      img.src = def.sprite;
    }
  }
}

export const getSprite = (def) => cache.get(def) || null;
