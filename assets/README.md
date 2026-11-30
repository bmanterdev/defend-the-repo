# assets/

Everything in the game is drawn procedurally on the canvas (shapes, glow, particles), so this
folder only holds vendored fonts by default. It is also the hook for optional sprite art.

## fonts/
- `ChakraPetch-SemiBold.ttf`: UI and display font (SIL OFL 1.1, see `OFL-ChakraPetch.txt`)
- `JetBrainsMono.ttf`: numbers and terminal text (SIL OFL 1.1, see `OFL-JetBrainsMono.txt`)

## sprites/ (optional)
To replace procedural art for a zone tower or revealed threat:

1. Drop a square, transparent PNG into `assets/sprites/` (128×128 works well).
2. Add a `sprite` field to that entry in `js/config.js`:

   ```js
   codeql: { /* ... */ sprite: 'assets/sprites/codeql.png' },
   ```

Tower entries are in `TOWERS`; threat entries are in `THREATS`. Hidden threats keep their neutral
convoy appearance until detected. Sprites are drawn centred on the object at roughly tile size;
selection indicators and effects remain procedural. If a configured image fails to load, the game
reports a console warning and retains procedural art.
