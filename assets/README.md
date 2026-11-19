# assets/

Everything in the game is drawn procedurally on the canvas (shapes, glow, particles), so this
folder only holds vendored fonts by default. It is also the hook for optional sprite art.

## fonts/
- `ChakraPetch-SemiBold.ttf`: UI and display font (SIL OFL 1.1, see `OFL-ChakraPetch.txt`)
- `JetBrainsMono.ttf`: numbers and terminal text (SIL OFL 1.1, see `OFL-JetBrainsMono.txt`)

## sprites/ (optional)
To replace the procedural art for a tower or enemy:

1. Drop a square, transparent PNG into `assets/sprites/` (128×128 works well).
2. Add a `sprite` field to that entry in `js/config.js`:

   ```js
   codeql: { /* ... */ sprite: 'assets/sprites/codeql.png' },
   ```

The sprite is drawn centred on the tower or enemy at roughly tile size. Range rings, HP bars and
effects are still drawn on top. If the file is missing or fails to load, the game silently keeps
the procedural art, so nothing breaks.
