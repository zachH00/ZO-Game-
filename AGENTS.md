# Vex & Bram

Desktop browser co-op roguelike. Sim in `src/sim`, render in `src/render`, loop in `src/game.ts`.

## Commands

```bash
npm install
npm test
npm run build
npm run dev
npm run preview
```

Dev server: `http://127.0.0.1:5173` (Vite uses the next free port if 5173 is taken).

## Screenshots

Headless Chrome, High tier, 1280x720. Wait ~2.8s per scene on SwiftShader.

```bash
npm run dev
ZO_URL=http://127.0.0.1:5173/ node scripts/capture.mjs /tmp/zo-shots/after after
```

If the dev server landed on another port, set `ZO_URL` to that origin. `puppeteer-core` must be installed (`npm install --no-save puppeteer-core`) and Chrome at `/usr/bin/google-chrome-stable` or `CHROME_PATH`.

A simpler still:

```bash
google-chrome --headless --disable-gpu --window-size=1280,720 --screenshot=/tmp/vb.png http://127.0.0.1:5173
```

Debug hooks on `window.__ZO_GAME__`: `debugSanctuary()`, `debugEnter(floor, boss)`, `debugPuzzle()`, `debugNewEnemies()`, `debugFloor4()`, `debugDraft()`, `debugBuildSheet()`, `debugShowcase()`, `setGraphics("high")`, `getDebug()`.

F9 opens the look-tune panel. The HUD Shake slider and the Settings Shake slider share one camera-trauma scale.

## Rules

- Keep the game playable after every change. Commit often.
- Put new gameplay tunables in `src/data/tunables.ts`. Risky features sit behind `FEATURES`.
- Visual work owns post-processing, materials, lighting, and shaders. Gameplay work should only add the hooks it needs.
- Hostile attack telegraphs stay at least 500 ms, and damaging strikes stagger by 220 ms.
- Hitstop and trauma shake from the visual pass stay in place. The Shake slider scales camera trauma.
- Simulation changes need a vitest. Net press queue, draft picks, attack tokens, and duo prerequisites are in `tests/pass2.test.ts`.
- Boon and weapon blurbs stay at 6 words or fewer (`tests/ux.test.ts`).
- Online: host is authoritative. Guest sends held input plus press counters. Snapshots echo the last processed guest seq.
- Enemy tokens, spacing, and encounter recipes must stay deterministic (no `Math.random` in those paths).
- `npm test` and `npm run build` must pass. Browser console should stay clean.
- Open a PR against `main`. Do not merge unless asked.

## Layout

- `src/sim/world.ts` — combat step
- `src/sim/tokens.ts`, `spacing.ts`, `encounters.ts` — pack AI
- `src/net/pressQueue.ts`, `interp.ts`, `protocol.ts` — online co-op
- `src/settings.ts` — saved accessibility, volume, and shake
- `src/render/` — Three.js scene, N8AO, bloom, trauma shake
- `STYLE_GUIDE.md` — art direction
