# Vex & Bram

**Play now:** [https://vex-bram.apps.grok.bot](https://vex-bram.apps.grok.bot)

Public desktop build. Open the link in a PC browser and play. No sign-in required.

A desktop PC prototype of Zach and Owen's two-player co-op action roguelike. Two distinct heroes share one flask, one revive budget, and one dungeon that learns how you fight. The live build uses a **Three.js 3D renderer** with an angled co-op camera, procedural biome materials, and articulated hero silhouettes.

This repo is the playable feel-test: snappy combat, co-op combos, short escalating runs, and a Sanctuary hub between deaths. Target **widescreen desktop browsers** with keyboard + mouse, shared 2P keyboard, and PC gamepads.

## Pitch

**Vex & Bram** is a punishing two-player co-op roguelike.

- **Hades 1 & 2:** snappy combat, dash i-frames, angled 3D arenas, punchy boon drafts, and a between-run hub.
- **It Takes Two:** two genuinely different kits that only sing when they work together.
- **The Binding of Isaac:** tight room-to-room dungeon crawl and risk/reward relics.
- **Cult of the Lamb:** crisp dark-occult shapes, dodge-roll snap, and a Sanctuary between runs.

You descend three floors, draft synergistic boons after rooms, and try to break **The Split Sovereign** in the Crown Vault. If both heroes fall, the run ends. The Sanctuary Keeper remembers what killed you.

## Design pillars

1. **Two kits, one fight.** Vex creates openings. Bram cashes them in. Solo play still uses both bodies: Tab swaps who you drive, and a co-op AI runs the partner.
2. **Co-op combos over solo DPS.** Mark + Shatter, Tether Beam crossfire, and parried shots are the intended damage spikes.
3. **Scarce shared resources.** One Soul Flask. A handful of Soul Embers. Healing and revives are table talk, not personal cooldowns.
4. **Punishing stakes with a readable revive.** 0 HP starts Soul Bleed. The living partner has to stand in the ring. Both down, or the bleed timer expiring, is permadeath.
5. **A dungeon that adapts.** Ranged spam, clumping, and heavy Tether use change what the next floor throws at you, telegraphed on the floor gate.
6. **Short runs, loud feedback.** Three floors, a few rooms each, hitstop, shake, telegraphs, and procedural Web Audio. No external art or audio files.

## Characters

Players choose who plays whom. In local 2P, P1 starts on Vex and P2 on Bram.

### Vex — The Spark (Striker)

Fast blink-dash with brief i-frames. Arc-blade / scatter-shot combo applies **Marked**. **Tether Anchor** plants a point Bram can slam off, or that the Tether Beam can arc through.

### Bram — The Ward (Vanguard)

Directional energy shield that blocks and parries enemy shots. **Shatter Slam** detonates Marked enemies for co-op burst + stun. **Link Pulse** fires a high-voltage **Tether Beam** between Vex and Bram, slicing everything caught on the line.

### Co-op synergies

| Combo | How it happens | Why it matters |
| --- | --- | --- |
| Mark + Shatter | Vex brands a target; Bram slams | Biggest burst + stun window |
| Tether Beam | Bram pulses while enemies sit between the pair | Crossfire clear, especially on the Split Sovereign |
| Anchor arc | Vex plants the Anchor; Bram slams near it or pulses through it | Lets the beam bend around pillars and split bosses |
| Parry | Bram catches a shot on the shield / parry window | Turns enemy pressure into return fire |

## Stakes and systems

### Soul Bleed revive and permadeath

When a hero hits 0 HP they enter a **Soul Bleed** ring instead of vanishing. The surviving partner must stand inside that ring to revive, spending a shared **Soul Ember**. If both are down, or the bleed timer expires, the run **permadeaths**: floor boons are lost, the duo returns to the Sanctuary, and the Keeper's line changes based on the killer.

### Shared Soul Flask

One flask, limited charges, both heroes. Drinking is a co-op call. A room clear restores at most a single charge.

### Adaptive enemy director

The director tracks duo behavior across rooms:

- Ranged spam → **Shielded Rushers**
- Clumping together → **Mortar Splitters**
- Heavy Tether use → **Rift Stalkers** that try to sever the link

Floor transitions surface a crisp telegraph: `The Dungeon Adapts: ...`

### Run shape

| Floor | Name | Boss |
| --- | --- | --- |
| 1 | The Sunken Kiln | Kiln Heart |
| 2 | The Glass Ossuary | Ossuary Heart |
| 3 | The Crown Vault | The Split Sovereign |

Each floor is 3 combat rooms plus a boss. Between rooms, **each character drafts a boon/relic**. Floor 3's Split Sovereign rewards splitting up and crossing the Tether Beam when the crown divides.

The **Sanctuary** is the hub: Keeper dialogue, seat select, and the gate down. Deaths advance a short reactive story beat.

## PC controls

Desktop only. Click the canvas once if a browser swallows the first key.

### Shared

| Key | Action |
| --- | --- |
| H | Toggle on-screen control hints |
| M | Mute / unmute procedural SFX |
| Tab | Solo only: swap which hero you drive |

### 1P + smart co-op partner

The AI partner Marks, Shatters, lines up Tether Beams, and tries to revive you.

**Playing Vex**

| Input | Action |
| --- | --- |
| WASD | Move |
| Mouse | Aim |
| LMB or J | Attack / Mark combo |
| RMB or K | Blink dash |
| L or Q | Tether Anchor |
| Space or E | Shared Soul Flask |

**Playing Bram** (after Tab, or start as Bram)

| Input | Action |
| --- | --- |
| WASD | Move |
| Mouse | Aim / shield facing |
| LMB or J | Heavy strike |
| RMB or K | Shield / parry step |
| L | Shatter Slam |
| R | Link Pulse / Tether Beam |
| Space or E | Shared Soul Flask |

### 2P local co-op (shared keyboard)

**P1** uses the Vex bindings above (WASD + mouse, or J/K/L/Space).

**P2**

| Input | Action |
| --- | --- |
| Arrow keys | Move and face |
| U or Numpad 0 / 2 | Shield / parry |
| P or Numpad 5 / 6 | Attack |
| I or Numpad 1 | Shatter Slam |
| O or Numpad 3 | Link Pulse |
| Right Shift or Numpad Enter | Shared Soul Flask |

### Gamepad (Web Gamepad API)

Plug in one or two controllers. The game auto-detects them.

| Pad | Action |
| --- | --- |
| Left stick | Move |
| Right stick | Aim |
| A or RT | Attack |
| B | Dash / shield |
| X | Ability (Anchor or Slam) |
| Y | Flask |
| RB | Tether Beam (Bram) |

Pad 1 drives P1 / the solo hero. Pad 2 drives P2 in local co-op.

## Codebase architecture

Vite + TypeScript + Three.js / WebGL. Simulation is deterministic and unit-tested; rendering, input, and audio sit on top. No runtime art or sound assets — textures, characters, and VFX are generated in code.

```
ZO-Game-/
  index.html              App shell
  package.json            Scripts: dev, test, build, preview
  vite.config.ts
  vitest.config.ts
  tsconfig.json
  public/favicon.svg
  src/
    main.ts               Boot
    game.ts               Scene flow: title, select, Sanctuary, combat, draft, adapt, permadeath, victory
    content.ts            Floor names, boon pool, Keeper lines
    style.css             HUD and menu chrome
    audio/sfx.ts          Procedural Web Audio + mute
    input/input.ts        Keyboard, mouse, Gamepad API
    render/               Three.js 3D renderer, heroes, foes, biomes, VFX
    sim/
      types.ts            Shared combat types
      combat.ts           Mark, Shatter, player/enemy factories
      tether.ts           Beam vs segment intersection
      flask.ts            Shared Soul Flask
      revive.ts           Soul Bleed / revive / permadeath
      director.ts         Adaptive spawn bias + telegraph
      run.ts              Run reset helpers
      world.ts            Live room simulation
      ai.ts               Solo co-op partner brain
  tests/                  Combat, tether, flask, revive, director, permadeath, playtest kits
```

**Data flow:** `input` / `ai` produce intents → `CombatWorld.step` resolves combat → `Game` advances scenes → `Renderer` + HUD draw the frame.

Core rules live in `src/sim/*` so they can be tested without a canvas.

## Run, test, build

Requires Node 18+.

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://127.0.0.1:5173`).

```bash
npm test          # unit tests for combat, tether, flask, revive, director, permadeath
npm run build     # typecheck + production bundle in dist/
npm run preview   # serve the production build
```

## What's next / ideas to explore

- Online co-op (lockstep or rollback) so Zach and Owen can play from two machines
- More heroes, dual-boon synergies, and cursed relics with sharper risk/reward
- Camera experiments: closer Hades follow-cam vs locked arena, plus hit-pause tuning on the 3D co-op rig
- Richer Split Sovereign tells, more Rift Stalker sever rules, and elite room variants
- Sanctuary upgrades that persist across deaths without softening permadeath
- Local replay / death recap so the Keeper can quote the exact combo that failed
