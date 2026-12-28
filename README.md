# Vex & Bram

**Play now:** [https://vex-bram.apps.grok.bot](https://vex-bram.apps.grok.bot)

Public desktop build. Open the link in a PC browser and play. No sign-in required.

A desktop PC prototype of Zach and Owen's two-player co-op action roguelike. Two distinct heroes share one flask, one revive budget, and a four-floor dungeon that learns how you fight. The live build uses a **Three.js 3D renderer** with an angled co-op camera, procedural biome materials, and articulated hero silhouettes.

This repo is the playable feel-test: snappy combat, co-op combos, co-op puzzle rooms, short escalating runs, and a Sanctuary hub between deaths. Target **widescreen desktop browsers** with keyboard + mouse, shared 2P keyboard, and PC gamepads.

Owen and Owen's bot: this README is the current map of the game. Simulation lives in `src/sim`, rendering in `src/render`, and the scene loop in `src/game.ts`.

## Pitch

**Vex & Bram** is a punishing two-player co-op roguelike.

- **Hades 1 & 2:** snappy combat, dash i-frames, angled 3D arenas, Forge Hammers, punchy boon drafts, and a between-run hub.
- **It Takes Two / Portal 2 / Split Fiction:** two kits, shared puzzle rooms, and a dual-palette co-op language.
- **Vampire Survivors:** weapon evolutions that turn a Hammer into a named super-weapon.
- **The Binding of Isaac:** stacking attack modifiers — Split, Homing, Bounce, Orbit, Trail.
- **Slay the Spire:** Burn, Frost, Mark, and Vulnerable stacks with Catalyst, Thermal Detonate, and Chain Exposure.
- **Cult of the Lamb:** crisp dark-occult shapes and a Sanctuary between runs.

You descend four floors, draft synergistic boons after rooms, solve a co-op puzzle on room 2 of each floor, and try to break **The Mirror Twins** in the Astral Spire. If both heroes fall, the run ends. The Sanctuary Keeper remembers what killed you.

## Design pillars

1. **Two kits, one fight.** Vex creates openings. Bram cashes them in. Solo play still uses both bodies: Tab swaps who you drive, and a co-op AI runs the partner.
2. **Co-op combos over solo DPS.** Mark + Shatter, Tether Beam crossfire, and parried shots are the intended damage spikes.
3. **Scarce shared resources.** One Soul Flask. A handful of Soul Embers. Healing and revives are table talk, not personal cooldowns.
4. **Punishing stakes with a readable revive.** 0 HP starts Soul Bleed. The living partner has to stand in the ring. Both down, or the bleed timer expiring, is permadeath.
5. **A dungeon that adapts.** Ranged spam, clumping, and heavy Tether use change what the next floor throws at you, telegraphed on the floor gate.
6. **Short runs, loud feedback.** Four floors, puzzle rooms, hitstop, shake, telegraphs, and procedural Web Audio. No external art or audio files.

## Characters

Players choose who plays whom. In local 2P, P1 starts on Vex and P2 on Bram.

### Vex — The Spark (Striker)

Fast blink-dash with brief i-frames. Attacks apply **Marked**. **Tether Anchor** plants a point Bram can slam off, or that the Tether Beam can arc through.

### Bram — The Ward (Vanguard)

Directional guard that blocks and parries. **Shatter Slam** detonates Marked enemies for co-op burst + stun. **Link Pulse** fires a **Tether Beam** between Vex and Bram.

### Weapons and fighting styles

Pick these in the Sanctuary armory before the gate.

| Hero | Weapon | Style |
| --- | --- | --- |
| Vex | Ember Twinblades | Fast 3-hit flurry. Dash leaves a blazing cut. |
| Vex | Sunfire Glaive | Wide polearm arcs. Third hit is a whirlwind. |
| Vex | Ricochet Chakrams | Thrown discs that return and can split. |
| Bram | Aegis Kite Shield | Guard dome that bounces shots, including mortar shells. |
| Bram | Glacier Greathammer | Heavy slam, chill, and fissures. |
| Bram | Runic Halberd | Long thrusts. Tether becomes a lance. |

Each weapon mutates dash, guard or special, and the co-op combo that weapon wants.

### Co-op synergies

| Combo | How it happens | Why it matters |
| --- | --- | --- |
| Mark + Shatter | Vex brands a target; Bram slams | Biggest burst + stun window |
| Tether Beam | Bram pulses while enemies sit between the pair | Crossfire clear |
| Anchor arc | Vex plants the Anchor; Bram slams near it or pulses through it | Beam bends around pillars |
| Shatter-Spark | Vex strikes a Greathammer-chilled foe | Thermal burst |
| Tether Ricochet | Chakrams or a dash cross the live Tether | Chain damage along the beam |
| Sunfire Bulwark | Vex strikes inside Bram's Aegis dome | Shared shockwave |
| Parry | Bram catches a shot | Turns pressure into return fire |

### Forge Hammers, evolutions, modifiers, statuses

- **Forge Hammers** are weapon-specific Hades upgrades: Phantom Flurry, Blazing Orbit, Split-Disc, Titan Ricochet, Avalanche Chain, Starlight Skewer.
- **Weapon Evolutions** unlock only while holding that weapon and its Hammer. Evolved weapons show a star in the HUD and a 3D aura.
- **Isaac modifiers** stack: Split, Homing, Bounce, Orbit, Trail.
- **Status engine:** attacks apply Burn, Frost, Mark, and Vulnerable. Catalyst doubles stacks on Special/Slam. Thermal Detonate pops Burn and Frost. Chain Exposure spreads Vulnerable. Boss detonations are capped so a stacked pop takes a chunk of the bar and leaves the phase fight intact.

Open the **Build & Synergy Sheet** with `Esc` or `B`, or the HUD **Build** button, to inspect both weapons, Hammers, Evolutions, modifiers, statuses, and boons. Combat pauses while the sheet is open.

## Co-op puzzle rooms

Room 2 of every floor is a puzzle, not a combat pack. A one-line objective sits under the room card. Solving it opens the Reliquary: a heal and a flask charge. In 1P+AI the partner helps, so a solo run cannot soft-lock.

| Puzzle | What to do |
| --- | --- |
| Prism Beam Relay | Bram stands on the reflector and raises Guard. The beam hits the crystal. Vex strikes the vault. |
| Tether Conduit Circuit | Stretch the Tether across the glowing pylons in order while hazard pulses sweep the floor. |
| Dual-Sigil Plates | Vex holds the amber plate and Bram holds the violet plate together while guardians press in. Standing on one plate lowers the barrier around the other. |

## Enemies, mini-boss, floors, and bosses

| Kind | Read | Counter |
| --- | --- | --- |
| Iron Phalanx | Tall sentinel, tower shield | Flank the back, or Bram's slam breaks the guard |
| Arcane Hex-Weaver | Floating robe, blinks when rushed | Leave the delayed void ring |
| Cinder Mortar | Squat bronze cauldron | Step out of the landing circle, or bounce the shell with Aegis |
| Chain-Binder | Lantern wraith | The free hero dashes or strikes the chain to sever it and stun the binder |
| Cinder Warden | Floor 2 room 3 furnace colossus | Halberd arcs and slag pools. Mark the core, then Shatter to open the shield |

| Floor | Name | Boss |
| --- | --- | --- |
| 1 | The Sunken Kiln | Kiln Heart |
| 2 | The Glass Ossuary | Ossuary Heart |
| 3 | The Crown Vault | The Split Sovereign |
| 4 | The Astral Spire | The Mirror Twins — Solis & Umbra |

Each floor is room 1 combat, room 2 puzzle, room 3 combat (Floor 2 room 3 is the Cinder Warden), then the boss. Between rooms, **each character drafts a boon**. Floor 3's Split Sovereign splits and wants the Tether crossed. Floor 4's twins share a dual boss bar: Solis answers Vex's Mark, Umbra answers Bram's slam, and Phase 2's arena sweep is safe if the pair crosses the Tether or stands together inside Bram's Ward.

## Stakes and systems

### Soul Bleed revive and permadeath

When a hero hits 0 HP they enter a **Soul Bleed** ring. The surviving partner must stand inside that ring to revive, spending a shared **Soul Ember**. If both are down, or the bleed timer expires, the run **permadeaths**.

### Shared Soul Flask

One flask, limited charges, both heroes. A room clear restores at most a single charge.

### Adaptive enemy director

- Ranged spam → **Shielded Rushers**
- Clumping together → **Mortar Splitters**
- Heavy Tether use → **Rift Stalkers**

Floor transitions surface `The Dungeon Adapts: ...`

The **Sanctuary** is the hub: Keeper dialogue, seat select, armory, The Bond Forge, Online Co-op, and the gate down.

## The Bond Forge

Open it from the Sanctuary with the **Bond Forge** button or `U`. The purse of Embers and Crowns persists in `localStorage` (`vex-bram-bond-forge`). A new profile starts with a small Keeper's stipend so the first choice is available before a clear. Data lives in `src/meta.ts`.

The forge is one panel with three sections:

1. **Toggleable Hero Perk Pairs.** Each row is a real build choice, not a flat stat. Spend Embers and Crowns once, then flip sides for free. Vex chooses **Quick-Step** or **Afterimage Dash**. Bram chooses **Bulwark Parry** or **Seismic Guard**. The pair chooses **Relic Favor** or **Hammer Favor**, which leans the next boon draft.
2. **Shared Bond Constellation.** Permanent co-op upgrades: **Soul Flask Surge** (a drink boosts both heroes briefly), **Tether Conduit** (Tether pops restore a sliver of HP), **Twin Momentum** (alternating hits stack a co-op crit bonus), and **Extra Soul Flask** (+1 max charge).
3. **Kiln Trials.** Toggle **Swift Foes**, **Armored Elites**, **Scarce Flask**, **Boss Frenzy**, and the high-risk **Glass Cannon** mutator. Each adds Trial Heat. Heat multiplies Ember and Crown payouts (`1 + Heat × 0.25`). When Heat is above zero, the combat HUD shows a Trial Heat badge.

Floor boons still vanish on permadeath. The forge does not.

## Online co-op

From the Sanctuary, **Online Co-op** opens Host / Join.

- **Host Room** mints a 6-character code (for example `KILN42`), with one-click Copy. Status moves from `Waiting for partner…` to `Partner connected as Bram!`.
- **Join Room** takes that code. The guest plays Bram on their own keyboard, mouse, or gamepad.
- Transport is WebRTC. PeerJS brokers the DataChannel through the public PeerServer and Google STUN (`stun.l.google.com:19302` and `stun1`). The **SDP fallback** tab exchanges a copied offer and answer when a firewall blocks the broker.
- The host simulates the run and streams compact snapshots. The guest streams intents back. If the guest drops mid-run, Bram's inputs fall back to the co-op AI. Local **1P + AI**, **2P on one keyboard**, and **PS5/PC gamepads** stay as they were.

## Feel: audio, juice, and motion

There are still no audio files. `src/audio/sfx.ts` builds a Web Audio graph: gentle attack/decay, a few percent of pitch jitter so repeated hits do not machine-gun, and a master compressor into a limiter so stacked co-op hits stay loud without clipping. The context unlocks on the first click or key. `M` mutes combat cues and the music bed together.

Cues are keyed by family: Ember Twinblades, Sunfire Glaive, Cinder Chakrams, Aegis bash, Frostforged Greathammer, Runic Halberd; Iron Phalanx, Hex-Weaver, Cinder Mortar, Chain-Binder, and imp tells; boss stings for Kiln Heart, the Ossuary Heart, the Split Sovereign, Cinder Warden, and the Mirror Twins; plus dash, parry, combo pops, evolution, detonate, draft, puzzle lock-in, and room changes.

A quiet procedural bed plays the Sanctuary motif in the hub and a different low groove on floors 1–4. Boss rooms push the tempo and the level a little.

Heavy crits, Shatter, and boss phase breaks freeze the sim for 25–45ms. The camera kick is directional and damped, scaled by how hard the hit was.

Vex runs light, leaning into the dash, with a six-segment scarf that follows itself. Bram stays heavy: shorter stride, shoulder sway, and a segmented cape. Weapon swings are readable — alternating twinblade cuts and a cross-rend, glaive arcs and a whirlwind finisher, a chakram throw and recall, an Aegis bash and a hunker while the guard is up, a greathammer windup into a smash, and a halberd thrust or ward sweep. Elites telegraph in the body: the Phalanx lowers its shield before the charge, the Hex-Weaver rises and spins, the Mortar squats and hops, the Chain-Binder swings its lantern forward, and bosses lean into the next phase.

## PC controls

Desktop only. Click the canvas once if a browser swallows the first key.

### Shared

| Key | Action |
| --- | --- |
| H | Toggle on-screen control hints |
| M | Mute / unmute procedural SFX and the floor bed |
| Esc or B | Open / close the Build & Synergy Sheet (pauses combat) |
| U | Sanctuary only: open / close The Bond Forge |
| Tab | Solo only: swap which hero you drive |

### Sanctuary armory

| Input | Action |
| --- | --- |
| Click a weapon | Equip it |
| 1 / 2 / 3 | Vex Twinblades / Glaive / Chakrams |
| 8 / 9 / 0 | Bram Aegis / Greathammer / Halberd |
| Q / E | Cycle the focused hero's weapons |
| Gamepad bumpers | Cycle weapons |

### 1P + smart co-op partner

The AI partner Marks, Shatters, lines up Tether Beams, revives, and solves all three puzzle rooms.

**Playing Vex**

| Input | Action |
| --- | --- |
| WASD | Move |
| Mouse | Aim |
| LMB or J | Attack / Mark combo |
| RMB or K | Blink dash |
| L or Q | Tether Anchor / weapon special |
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

Plug in one or two controllers. DualSense and other PC pads use the same mapping. The game auto-detects them.

| Pad | Action |
| --- | --- |
| Left stick | Move |
| Right stick | Aim |
| A or RT | Attack |
| B | Dash / shield |
| X | Ability (Anchor or Slam) |
| Y | Flask |
| RB | Tether Beam (Bram) |

Pad 1 drives P1 / the solo hero. Pad 2 drives P2 in local co-op. The Build Sheet stays on Esc, B, or the HUD button so pad B can remain dash.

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
    game.ts               Scene flow, HUD, Build Sheet, debug hooks
    content.ts            Floor names, boon pool, Keeper lines
    style.css             HUD, puzzle banner, Build Sheet, menus
    audio/sfx.ts          Procedural Web Audio, compressor, floor bed, mute
    audio/catalog.ts      Distinct weapon, enemy, and system cues
    meta.ts               Bond Forge perks, bonds, Kiln Trials, save data
    juice.ts              Hit-stop windows and directional shake
    net/protocol.ts       Room codes, snapshots, disconnect fallback
    net/session.ts        PeerJS DataChannel plus manual SDP fallback
    input/input.ts        Keyboard, mouse, Gamepad API
    render/
      renderer.ts         Three.js scene, camera, bloom
      heroes.ts           Vex and Bram meshes, capes, and weapon swings
      motion.ts           Damped pose targets for heroes and foes
      foes.ts             Enemy and boss silhouettes and telegraphs
      worldscape.ts       Biomes, floors, vistas, Astral Spire
      fx.ts               Beams, hazards, puzzle props, floaters
      textures.ts         Procedural stone, abyss, runes
      kit.ts              Shared geometry and materials
      coords.ts           View / world helpers
      floater.ts          Callout canvas sizing
    sim/
      types.ts            Shared combat types
      combat.ts           Mark, Shatter, factories, boss burst cap
      weapons.ts          Six fighting styles
      tether.ts           Beam vs segment intersection
      puzzles.ts          Prism, Conduit, and Dual-Sigil state
      build.ts            Build Sheet snapshot
      flask.ts            Shared Soul Flask
      revive.ts           Soul Bleed / revive / permadeath
      director.ts         Adaptive spawn bias + telegraph
      run.ts              Run reset helpers
      sanctuary.ts        Hub spots
      world.ts            Live room simulation
      ai.ts               Solo co-op partner brain, including puzzles
  tests/                  Combat, weapons, synergy, puzzles, Floor 4, Bond Forge, audio, net
```

**Data flow:** `input` / `ai` produce intents → `CombatWorld.step` resolves combat and puzzles → `Game` advances scenes → `Renderer` + HUD draw the frame.

Core rules live in `src/sim/*` so they can be tested without a canvas.

Debug hooks on `window.__ZO_GAME__` include `debugPuzzle`, `debugNewEnemies`, `debugFloor4`, and `debugBuildSheet`.

## Run, test, build

Requires Node 18+.

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://127.0.0.1:5173`).

```bash
npm test          # unit and integration tests
npm run build     # typecheck + production bundle in dist/
npm run preview   # serve the production build
```

## What's next / ideas for Owen

- A relay or account layer if the public PeerJS broker is too unreliable for a long session
- An Unreal Engine 5 port or prototype of the same kits, puzzles, and four-floor run
- Extra biomes and weapons past the Astral Spire
- More heroes, dual-boon synergies, and cursed relics with sharper risk/reward
- Camera experiments: closer Hades follow-cam vs locked arena
- Sanctuary upgrades that persist across deaths without softening permadeath
- Local replay / death recap so the Keeper can quote the exact combo that failed
