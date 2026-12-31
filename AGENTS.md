# Vex & Bram

Desktop browser co-op roguelike. Sim in `src/sim`, render in `src/render`, loop in `src/game.ts`.

## Commands

```bash
npm install
npm test
npm run build
npm run dev
```

Dev server: `http://127.0.0.1:5173` (Vite uses the next free port if 5173 is taken).

## Screenshots

Headless Chrome, High tier, 1280x720. Wait ~2.8s per scene on SwiftShader.

```bash
npm run dev
ZO_URL=http://127.0.0.1:5173/ node scripts/capture.mjs /tmp/zo-shots/after after
```

If the dev server landed on another port, set `ZO_URL` to that origin. `puppeteer-core` must be installed (`npm install --no-save puppeteer-core`) and Chrome at `/usr/bin/google-chrome-stable` or `CHROME_PATH`.

Debug hooks on `window.__ZO_GAME__`: `debugSanctuary()`, `debugEnter(floor, boss)`, `debugPuzzle()`, `debugNewEnemies()`, `debugFloor4()`, `setGraphics("high")`, `getDebug()`.

F9 opens the look-tune panel. The Shake slider on the HUD scales camera trauma.
