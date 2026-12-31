# Agent notes for Vex & Bram

Playable Three.js + TypeScript co-op roguelike. Sim is deterministic in `src/sim`. Rendering lives in `src/render`. Scene flow is `src/game.ts`.

## Commands

```bash
npm install
npm test
npm run build
npm run dev          # http://127.0.0.1:5173
npm run preview
```

Headless screenshot (Chrome):

```bash
google-chrome --headless --disable-gpu --window-size=1280,720 --screenshot=/tmp/vb.png http://127.0.0.1:5173
```

Debug hooks on `window.__ZO_GAME__`: `debugDraft`, `debugPuzzle`, `debugFloor4`, `debugBuildSheet`, `debugShowcase`.

## Rules

- Keep the game playable after every change. Commit often.
- Put new tunables in `src/data/tunables.ts`. Risky features sit behind `FEATURES`.
- Do not change post-processing, materials, lighting, or shaders unless the task is a visual pass.
- Simulation changes need a vitest. Net press queue, draft picks, attack tokens, and duo prerequisites already have tests in `tests/pass2.test.ts`.
- Boon and weapon blurbs stay at 6 words or fewer (`tests/ux.test.ts`).
- Online: host is authoritative. Guest sends held input plus press counters. Snapshots echo the last processed guest seq.
- Enemy tokens, spacing, and encounter recipes must stay deterministic (no `Math.random` in those paths).
- `npm test` and `npm run build` must pass. Browser console should stay clean.
- Open a PR against `main`. Do not merge unless asked.

## Layout

- `src/sim/world.ts` — combat step
- `src/sim/tokens.ts`, `spacing.ts`, `encounters.ts` — pack AI
- `src/net/pressQueue.ts`, `interp.ts`, `protocol.ts` — online co-op
- `src/settings.ts` — saved accessibility and volume
- `STYLE_GUIDE.md` — art direction
