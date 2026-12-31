# Vex & Bram

Desktop browser co-op roguelike. Sim in `src/sim`, render in `src/render`, loop in `src/game.ts`.

## Commands

```bash
npm install
npm test
npm run build
npm run dev
```

Dev server: `http://127.0.0.1:5173`

## Screenshots

Headless Chrome, High tier, 1280x720. Wait ~2.8s per scene on SwiftShader.

```bash
npm run dev
node /tmp/zo-shots/capture.mjs /tmp/zo-shots/round after
```

Debug hooks on `window.__ZO_GAME__`: `debugSanctuary()`, `debugEnter(floor, boss)`, `debugPuzzle()`, `debugNewEnemies()`, `debugFloor4()`, `setGraphics("high")`, `getDebug()`.

F9 opens the look-tune panel.
