import { Sfx } from "./audio/sfx";
import { boonKind, draftChoices, FLOOR_NAMES, keeperLine, type Boon } from "./content";
import { buildSheet } from "./sim/build";
import { puzzleObjective } from "./sim/puzzles";
import { Input, emptyIntent, type Intent } from "./input/input";
import { Renderer } from "./render/renderer";
import { thinkPartner } from "./sim/ai";
import { adaptFloor, createDuoStats, type FloorAdapt } from "./sim/director";
import { CombatWorld } from "./sim/world";
import type { CharId } from "./sim/types";
import { WEAPONS, weaponsFor, type WeaponId } from "./sim/weapons";

type Scene = "title" | "select" | "sanctuary" | "combat" | "draft" | "adapt" | "story" | "victory";
type Mode = "solo" | "coop";

const VEX_EMBLEM = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4 L34 16 L32 28 L24 44 L16 28 L14 16 Z" fill="#12343c" stroke="#6cf0ff" stroke-width="2"/><path d="M18 20 H22 M26 20 H30" stroke="#9af7ff" stroke-width="2.4" stroke-linecap="round"/><path d="M10 30 C16 22 20 34 24 26 C28 34 32 22 38 30" fill="none" stroke="#b48cff" stroke-width="2"/></svg>`;
const BRAM_EMBLEM = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 L40 14 L37 32 L24 43 L11 32 L8 14 Z" fill="#3a2a18" stroke="#f0b35a" stroke-width="2"/><path d="M24 12 L33 18 L31 30 L24 36 L17 30 L15 18 Z" fill="none" stroke="#ffe7a3" stroke-width="1.6"/><circle cx="24" cy="24" r="3.2" fill="#f0b35a"/></svg>`;

function boonIcon(id: string): string {
  const kind = boonKind(id);
  if (kind === "hammer") return `<svg viewBox="0 0 48 48"><path d="M10 30 H38 V38 H10 Z" fill="#5a3a18" stroke="#f0b35a" stroke-width="2"/><path d="M18 28 L30 8 L38 14 L26 32 Z" fill="#c9842a" stroke="#ffe7a3" stroke-width="1.6"/></svg>`;
  if (kind === "evolution") return `<svg viewBox="0 0 48 48"><path d="M24 4 L28 18 L42 18 L31 27 L35 42 L24 33 L13 42 L17 27 L6 18 L20 18 Z" fill="#3a2a10" stroke="#ffe7a3" stroke-width="2"/></svg>`;
  if (kind === "duo") return `<svg viewBox="0 0 48 48"><circle cx="18" cy="24" r="10" fill="none" stroke="#ff8a6a" stroke-width="3"/><circle cx="30" cy="24" r="10" fill="none" stroke="#f0b35a" stroke-width="3"/></svg>`;
  if (kind === "modifier") return `<svg viewBox="0 0 48 48"><path d="M24 6 L40 24 L24 42 L8 24 Z" fill="none" stroke="#6cf0ff" stroke-width="2.4"/><circle cx="24" cy="24" r="4" fill="#9af7ff"/><circle cx="24" cy="8" r="2.4" fill="#6cf0ff"/></svg>`;
  if (kind === "status") return `<svg viewBox="0 0 48 48"><path d="M24 6 C30 16 36 18 36 28 A12 12 0 1 1 12 28 C12 18 18 16 24 6 Z" fill="none" stroke="#ff6b8a" stroke-width="2.4"/><path d="M24 16 V32 M16 24 H32" stroke="#d7b8ff" stroke-width="2"/></svg>`;
  if (kind === "relic") return `<svg viewBox="0 0 48 48"><path d="M14 12 H34 L30 28 H18 Z" fill="#3a2a10" stroke="#e8c27a" stroke-width="2"/><path d="M18 28 H30 L28 36 H20 Z" fill="#e8c27a"/><circle cx="24" cy="18" r="3" fill="#ffe7a3"/></svg>`;
  if (id.startsWith("vex")) return `<svg viewBox="0 0 48 48"><path d="M8 30 C16 14 22 34 28 18 C32 28 36 16 42 28" fill="none" stroke="#6cf0ff" stroke-width="3"/></svg>`;
  if (id.startsWith("bram")) return `<svg viewBox="0 0 48 48"><path d="M24 6 L40 16 L36 34 L24 42 L12 34 L8 16 Z" fill="none" stroke="#f0b35a" stroke-width="3"/></svg>`;
  return `<svg viewBox="0 0 48 48"><path d="M24 8 C30 18 38 20 38 30 A14 14 0 1 1 10 30 C10 20 18 18 24 8 Z" fill="none" stroke="#e8c27a" stroke-width="3"/></svg>`;
}

function boonRarity(id: string): string {
  const kind = boonKind(id);
  if (kind === "relic" || kind === "duo" || kind === "evolution") return "relic";
  if (kind === "hammer" || kind === "modifier" || kind === "status" || id.startsWith("weapon")) return "rare";
  if (id.includes("heart") || id.includes("burst") || id.includes("parry") || id.includes("beam")) return "rare";
  return "common";
}

export class Game {
  private renderer: Renderer;
  private input: Input;
  private sfx = new Sfx();
  private world = new CombatWorld();
  private scene: Scene = "title";
  private mode: Mode = "solo";
  private p1Char: CharId = "vex";
  private controlled: CharId = "vex";
  private floor = 1;
  private room = 1;
  private roomsPerFloor = 3;
  private deaths = 0;
  private wins = 0;
  private lastKiller: string | null = null;
  private showHints = true;
  private adapt: FloorAdapt | null = null;
  private draftOwner: CharId = "vex";
  private draftPicks: Boon[] = [];
  private taken = new Set<string>();
  private last = performance.now();
  private prev: Record<CharId, Intent> = { vex: emptyIntent(), bram: emptyIntent() };
  private fps = 60;
  private frames = 0;
  private fpsClock = 0;
  overlay: HTMLElement;
  hud: HTMLElement;
  private loadout: Record<CharId, WeaponId> = { vex: "twinblades", bram: "aegis" };
  private padArmory = false;
  private buildOpen = false;
  private puzzleChimed = false;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, hud: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.overlay = overlay;
    this.hud = hud;
    this.renderer.resize(canvas);
    window.addEventListener("resize", () => this.renderer.resize(canvas));
    canvas.addEventListener("mousemove", (e) => {
      const v = this.renderer.toView(e.clientX, e.clientY, canvas);
      this.input.mouse.x = v.x;
      this.input.mouse.y = v.y;
    });
    this.renderMenus();
    requestAnimationFrame((t) => this.frame(t));
    (window as unknown as { __ZO_GAME__: Game }).__ZO_GAME__ = this;
  }

  getDebug() {
    return { scene: this.scene, fps: this.fps, floor: this.floor, room: this.room, enemies: this.world.enemies.length };
  }

  debugEnter(floor: number, boss = false): void {
    this.floor = floor;
    this.room = boss ? this.roomsPerFloor + 1 : 1;
    this.startRoom();
  }

  debugSanctuary(): void {
    this.startSolo("vex");
  }

  debugDraft(): void {
    this.mode = "solo";
    this.controlled = "vex";
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.openDraft("vex");
  }

  debugBeam(): void {
    this.world.beamTimer = 2.4;
  }

  debugSlam(): void {
    this.world.players.bram.abilityCd = 3.28;
  }

  debugArmory(): void {
    this.startSolo("vex");
    this.chooseWeapon("vex", "glaive");
    this.chooseWeapon("bram", "greathammer");
  }

  debugWeaponCombat(): void {
    this.mode = "coop";
    this.loadout = { vex: "glaive", bram: "greathammer" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.players.vex.x = 520;
    this.world.players.bram.x = 700;
    this.world.step(0.016, {
      vex: { ...emptyIntent(), attack: true, ax: 1, ay: 0 },
      bram: { ...emptyIntent(), ability: true, shield: true },
    });
  }

  debugCombo(): void {
    this.mode = "coop";
    this.loadout = { vex: "twinblades", bram: "aegis" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.enemies = [];
    this.world.players.vex.x = 620;
    this.world.players.vex.y = 360;
    this.world.players.vex.facing = 0;
    this.world.players.bram.x = 660;
    this.world.players.bram.y = 360;
    this.world.spawn("ashWretch", 690, 360, 400);
    this.world.players.bram.shieldUp = true;
    this.world.step(0.016, {
      vex: { ...emptyIntent(), attack: true, ax: 1, ay: 0 },
      bram: { ...emptyIntent(), shield: true, ax: 1, ay: 0 },
    });
  }

  debugPass5Draft(): void {
    this.mode = "solo";
    this.loadout = { vex: "glaive", bram: "greathammer" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.applyBoon("hammer-glaive");
    this.draftOwner = "vex";
    this.draftPicks = [
      { id: "hammer-glaive", owner: "vex", name: "Blazing Orbit", desc: "Hammer: Glaive swings leave a spinning solar ring.", tag: "hammer", weapon: "glaive" },
      { id: "evo-glaive", owner: "vex", name: "Solar Tempest", desc: "Evolution: the Glaive's solar ring widens and sears harder.", tag: "evolution", weapon: "glaive", requires: "hammer-glaive" },
      { id: "mod-split", owner: "shared", name: "Split", desc: "Modifier: attacks throw extra angled arcs.", tag: "modifier" },
    ];
    this.scene = "draft";
    this.renderMenus();
  }

  debugEvolvedCombat(): void {
    this.world = new CombatWorld();
    this.mode = "coop";
    this.loadout = { vex: "glaive", bram: "aegis" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.applyBoon("hammer-glaive");
    this.world.applyBoon("evo-glaive");
    this.world.applyBoon("mod-split");
    this.world.applyBoon("mod-homing");
    this.world.applyBoon("mod-bounce");
    this.world.applyBoon("mod-orbit");
    this.world.enemies = [];
    const foe = this.world.spawn("ashWretch", 640, 360, 400);
    this.world.addStatus(foe, "burn", 4);
    this.world.addStatus(foe, "frost", 3);
    foe.vulnerable = 1;
    foe.stunned = 4;
    this.world.players.vex.x = 560;
    this.world.players.vex.y = 360;
    this.world.players.bram.x = 600;
    this.world.players.bram.y = 360;
    this.world.players.vex.facing = 0;
    this.world.players.bram.shieldUp = true;
    this.world.step(0.016, {
      vex: { ...emptyIntent(), attack: true, ax: 1, ay: 0 },
      bram: { ...emptyIntent(), shield: true, ax: 1, ay: 0 },
    });
  }

  debugPuzzle(): void {
    this.mode = "coop";
    this.floor = 1;
    this.room = 2;
    this.startRoom();
    const puzzle = this.world.puzzle;
    if (!puzzle) return;
    this.world.players.bram.x = puzzle.reflector.x;
    this.world.players.bram.y = puzzle.reflector.y;
    this.world.players.bram.shieldUp = true;
    this.world.players.vex.x = puzzle.vault.x + 42;
    this.world.players.vex.y = puzzle.vault.y - 8;
    this.world.players.vex.facing = Math.PI;
    this.world.step(0.05, {
      vex: emptyIntent(),
      bram: { ...emptyIntent(), shield: true },
    });
  }

  debugNewEnemies(): void {
    this.mode = "coop";
    this.floor = 4;
    this.room = 1;
    this.startRoom();
    this.world.enemies = [];
    this.world.spawn("ironPhalanx", 430, 300, 160, 20);
    this.world.spawn("hexWeaver", 620, 250, 140, 16);
    this.world.spawn("cinderMortar", 820, 280, 140, 18);
    this.world.spawn("chainBinder", 700, 430, 150, 18);
    this.world.players.vex.x = 500;
    this.world.players.vex.y = 400;
    this.world.players.bram.x = 640;
    this.world.players.bram.y = 430;
    const binder = this.world.enemies.find((e) => e.kind === "chainBinder");
    if (binder) {
      binder.telegraph = 0.01;
      binder.attackCd = 0;
    }
    this.world.step(0.05, { vex: emptyIntent(), bram: emptyIntent() });
  }

  debugBuildSheet(): void {
    this.mode = "coop";
    this.loadout = { vex: "glaive", bram: "greathammer" };
    this.floor = 2;
    this.room = 1;
    this.startRoom();
    this.world.equipWeapon("vex", "glaive");
    this.world.equipWeapon("bram", "greathammer");
    this.world.applyBoon("hammer-glaive");
    this.world.applyBoon("evo-glaive");
    this.world.applyBoon("hammer-greathammer");
    this.world.applyBoon("mod-split");
    this.world.applyBoon("mod-orbit");
    this.world.applyBoon("status-detonate");
    this.world.applyBoon("status-catalyst");
    this.world.applyBoon("vex-mark");
    this.world.applyBoon("duo-spark");
    this.buildOpen = true;
    this.paintHud();
  }

  debugFloor4(): void {
    this.mode = "coop";
    this.loadout = { vex: "twinblades", bram: "aegis" };
    this.world = new CombatWorld();
    this.floor = 4;
    this.room = this.roomsPerFloor + 1;
    this.startRoom();
    this.world.enemies = this.world.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    this.world.players.vex.x = 500;
    this.world.players.vex.y = 390;
    this.world.players.bram.x = 780;
    this.world.players.bram.y = 400;
    this.world.players.bram.pulseCd = 0;
    this.world.step(0.05, {
      vex: { ...emptyIntent(), attack: true, ax: 0, ay: -1 },
      bram: { ...emptyIntent(), pulse: true, shield: true },
    });
  }

  debugDetonate(): void {
    this.world = new CombatWorld();
    this.mode = "coop";
    this.loadout = { vex: "twinblades", bram: "greathammer" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.applyBoon("status-catalyst");
    this.world.applyBoon("status-detonate");
    this.world.enemies = [];
    const foe = this.world.spawn("ashWretch", 560, 360, 500);
    const stacked = this.world.spawn("ashWretch", 820, 300, 500);
    this.world.addStatus(foe, "burn", 4);
    this.world.addStatus(foe, "frost", 3);
    this.world.addStatus(stacked, "burn", 5);
    this.world.addStatus(stacked, "frost", 3);
    stacked.vulnerable = 1;
    foe.stunned = 4;
    stacked.stunned = 4;
    this.world.players.vex.x = 500;
    this.world.players.vex.y = 360;
    this.world.players.vex.facing = 0;
    this.world.players.bram.x = 700;
    this.world.players.bram.y = 430;
    this.world.step(0.016, {
      vex: { ...emptyIntent(), ability: true, ax: 1, ay: 0 },
      bram: emptyIntent(),
    });
  }

  debugDraftDuo(): void {
    this.mode = "solo";
    this.loadout = { vex: "glaive", bram: "greathammer" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.taken.clear();
    this.draftOwner = "vex";
    this.draftPicks = [
      { id: "duo-spark", owner: "shared", name: "Shatter-Spark", desc: "Duo: Vex striking a Greathammer-chilled foe detonates a thermal burst.", tag: "duo" },
      { id: "weapon-glaive", owner: "vex", name: "Long Sunfire", desc: "Weapon: Sunfire Glaive arcs reach farther.", tag: "weapon", weapon: "glaive" },
      { id: "duo-bulwark", owner: "shared", name: "Solar Vow", desc: "Duo: Sunfire Bulwark grows when Vex strikes inside the Aegis dome.", tag: "duo" },
    ];
    this.scene = "draft";
    this.renderMenus();
  }

  private chooseWeapon(owner: CharId, weapon: WeaponId): void {
    if (!this.world.equipWeapon(owner, weapon) && WEAPONS[weapon].owner !== owner) return;
    this.loadout[owner] = weapon;
    this.world.equipWeapon(owner, weapon);
    this.renderer.hubWeapons = { ...this.loadout };
    this.sfx.ui();
    if (this.scene === "sanctuary") this.renderMenus();
  }

  private stepArmory(): void {
    const cycle = (owner: CharId, dir: number) => {
      const list = weaponsFor(owner);
      const i = list.indexOf(this.loadout[owner]);
      this.chooseWeapon(owner, list[(i + dir + list.length) % list.length]!);
    };
    if (this.input.consume("Digit1")) this.chooseWeapon("vex", "twinblades");
    if (this.input.consume("Digit2")) this.chooseWeapon("vex", "glaive");
    if (this.input.consume("Digit3")) this.chooseWeapon("vex", "chakrams");
    if (this.input.consume("Digit8")) this.chooseWeapon("bram", "aegis");
    if (this.input.consume("Digit9")) this.chooseWeapon("bram", "greathammer");
    if (this.input.consume("Digit0")) this.chooseWeapon("bram", "halberd");
    if (this.input.consume("KeyQ")) cycle("vex", 1);
    if (this.input.consume("KeyE")) cycle("bram", 1);
    const pad = this.input.pollPads()[0];
    if (pad?.buttons[4]?.pressed && !this.padArmory) cycle("vex", 1);
    if (pad?.buttons[5]?.pressed && !this.padArmory) cycle("bram", 1);
    this.padArmory = !!(pad?.buttons[4]?.pressed || pad?.buttons[5]?.pressed);
  }

  private armoryPanel(owner: CharId): string {
    const weapon = WEAPONS[this.loadout[owner]];
    return `<div class="armory-card ${owner}">
      <p class="kicker">${owner === "vex" ? "Vex Armory" : "Bram Armory"}</p>
      <strong>${weapon.name}</strong>
      <span>${weapon.style}</span>
      <em>${weapon.dash}</em>
      <em>${owner === "bram" ? weapon.guard : weapon.special}</em>
      <div class="row">${weaponsFor(owner)
        .map((id) => `<button class="choice ${this.loadout[owner] === id ? "selected" : ""}" data-weapon="${id}">${WEAPONS[id].name}</button>`)
        .join("")}</div>
    </div>`;
  }

  startSolo(as: CharId): void {
    this.mode = "solo";
    this.p1Char = as;
    this.controlled = as;
    this.enterSanctuary();
  }

  startCoop(): void {
    this.mode = "coop";
    this.p1Char = "vex";
    this.controlled = "vex";
    this.enterSanctuary();
  }

  private enterSanctuary(): void {
    this.scene = "sanctuary";
    this.world = new CombatWorld();
    this.taken.clear();
    this.floor = 1;
    this.room = 1;
    this.renderMenus();
  }

  private beginRun(): void {
    this.floor = 1;
    this.room = 1;
    this.world.flask.charges = this.world.flask.maxCharges;
    this.world.revive.soulEmbers = 3;
    this.world.stats = createDuoStats();
    this.startRoom();
  }

  private startRoom(): void {
    const boss = this.room > this.roomsPerFloor;
    const bias = this.adapt?.spawnBias ?? ["ashWretch", "kilnSpitter"];
    this.world.startRoom(this.floor, this.room, boss, bias);
    this.puzzleChimed = false;
    this.buildOpen = false;
    this.world.equipWeapon("vex", this.loadout.vex);
    this.world.equipWeapon("bram", this.loadout.bram);
    this.scene = "combat";
    this.renderMenus();
  }

  private frame(now: number): void {
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    this.frames += 1;
    this.fpsClock += dt;
    if (this.fpsClock >= 0.5) {
      this.fps = this.frames / this.fpsClock;
      this.frames = 0;
      this.fpsClock = 0;
    }

    if (this.input.consume("KeyM")) this.sfx.toggle();
    if (this.input.consume("KeyH")) this.showHints = !this.showHints;
    if (this.scene === "combat" && (this.input.consume("Escape") || this.input.consume("KeyB"))) {
      this.buildOpen = !this.buildOpen;
      this.sfx.ui();
    }
    if (this.scene === "combat" && this.mode === "solo" && this.input.consume("Tab")) {
      this.controlled = this.controlled === "vex" ? "bram" : "vex";
      this.sfx.ui();
    }

    if (this.scene === "sanctuary") this.stepArmory();
    if (this.scene === "combat" && !this.buildOpen) this.stepCombat(dt);
    if (this.scene !== "combat") this.buildOpen = false;

    if (this.scene === "combat") this.renderer.drawWorld(this.world, this.world.shake);
    else this.renderer.drawSanctuaryBackdrop(this.scene === "sanctuary" ? 1 : 0.82);
    this.paintHud();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  private stepCombat(dt: number): void {
    const p1 = this.input.p1(this.world.players[this.mode === "coop" ? "vex" : this.controlled], (x, y) => ({ x, y }));
    let intents: Record<CharId, Intent>;
    if (this.mode === "coop") {
      const p2 = this.input.p2();
      if (this.p1Char === "bram") {
        intents = { vex: p2, bram: p1 };
      } else {
        intents = { vex: p1, bram: p2 };
      }
    } else {
      const human = p1;
      if (this.controlled === "bram") {
        human.shield = this.input.keys.has("KeyK") || this.input.mouse.right;
        human.ability = this.input.keys.has("KeyL");
        human.pulse = this.input.keys.has("KeyR");
        human.attack = this.input.mouse.down || this.input.keys.has("KeyJ");
        human.dash = this.input.keys.has("KeyK") || this.input.mouse.right;
      }
      intents = {
        vex: this.controlled === "vex" ? human : thinkPartner(this.world, "vex"),
        bram: this.controlled === "bram" ? human : thinkPartner(this.world, "bram"),
      };
    }

    const raw = { vex: { ...intents.vex }, bram: { ...intents.bram } };
    intents = {
      vex: this.edge(raw.vex, this.prev.vex),
      bram: this.edge(raw.bram, this.prev.bram),
    };
    this.prev = raw;

    this.world.step(dt, intents);
    if (this.world.puzzle?.rewarded && !this.puzzleChimed) {
      this.puzzleChimed = true;
      this.sfx.chime();
    }
    for (const ev of this.world.events) {
      if (ev.type === "hit") this.sfx.hit();
      if (ev.type === "mark") this.sfx.mark();
      if (ev.type === "shatter") this.sfx.shatter();
      if (ev.type === "dash") this.sfx.dash();
      if (ev.type === "beam") this.sfx.beam();
      if (ev.type === "parry") this.sfx.parry();
      if (ev.type === "flask") this.sfx.flask();
      if (ev.type === "hurt") this.sfx.hurt();
      if (ev.type === "boom") this.sfx.boom();
    }

    const outcome = this.world.outcome();
    if (outcome === "permadeath") {
      this.deaths += 1;
      this.lastKiller = this.world.lastKiller;
      this.scene = "story";
      this.sfx.boom();
      this.renderMenus();
    } else if (outcome === "cleared") {
      this.world.refillFlaskPartial();
      if (this.room > this.roomsPerFloor) {
        if (this.floor >= 4) {
          this.wins += 1;
          this.scene = "victory";
          this.renderMenus();
        } else {
          this.adapt = adaptFloor(this.world.stats);
          this.scene = "adapt";
          this.renderMenus();
        }
      } else {
        this.openDraft("vex");
      }
    }
  }

  private openDraft(owner: CharId): void {
    this.draftOwner = owner;
    this.draftPicks = draftChoices(owner, this.taken, this.world.weapons, this.world.boons);
    this.scene = "draft";
    this.renderMenus();
  }

  pickBoon(id: string): void {
    this.taken.add(id);
    this.world.applyBoon(id);
    if (id === "risk-glass") {
      this.world.players.vex.maxHp -= 8;
      this.world.players.bram.maxHp -= 8;
      this.world.flask.charges = Math.max(0, this.world.flask.charges - 1);
    }
    this.sfx.ui();
    if (this.draftOwner === "vex") this.openDraft("bram");
    else {
      this.room += 1;
      this.startRoom();
    }
  }

  continueAdapt(): void {
    this.floor += 1;
    this.room = 1;
    this.startRoom();
  }

  continueStory(): void {
    this.enterSanctuary();
  }

  private abilitySlot(label: string, key: string, cd: number, max: number): string {
    const ready = cd <= 0.02;
    const remain = ready ? 0 : Math.min(1, cd / Math.max(0.01, max));
    const pct = ready ? 100 : Math.max(0, 100 - remain * 100);
    return `<div class="slot ${ready ? "ready" : ""}"><em class="sweep" style="--cd:${remain}"></em><b>${label}</b><span>${key}</span><i style="width:${pct}%"></i></div>`;
  }

  private edge(now: Intent, prev: Intent): Intent {
    return {
      ...now,
      dash: now.dash && !prev.dash,
      ability: now.ability && !prev.ability,
      flask: now.flask && !prev.flask,
      pulse: now.pulse && !prev.pulse,
    };
  }

  private paintHud(): void {
    if (this.scene !== "combat") {
      this.hud.innerHTML = "";
      return;
    }
    const v = this.world.players.vex;
    const b = this.world.players.bram;
    const pads = this.input.padsConnected;
    const twins = this.world.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    const boss = this.world.enemies.find((e) => e.kind === "kilnHeart" || e.kind === "ossuaryHeart" || e.kind === "sovereign" || e.kind === "cinderWarden");
    const bossName = boss?.kind === "ossuaryHeart" ? "Ossuary Heart" : boss?.kind === "sovereign" ? "The Split Sovereign" : boss?.kind === "cinderWarden" ? "The Cinder Warden" : "Kiln Heart";
    const bossSub = boss?.kind === "ossuaryHeart" ? "Crystal reliquary of the Glass Ossuary" : boss?.kind === "sovereign" ? "Split-crown monarch of the Vault" : boss?.kind === "cinderWarden" ? "Furnace colossus — Mark the core, then Shatter" : "Armored forge-heart of the Sunken Kiln";
    this.hud.innerHTML = `
      <div class="hud-top">
        <div class="portrait vex">
          <div class="badge">${VEX_EMBLEM}</div>
          <div>
            <div class="name">Vex · ${this.world.evolvedName("vex") ?? WEAPONS[this.world.weapons.vex].name}${this.world.evolvedName("vex") ? " ★" : ""} ${v.state !== "alive" ? "· BLEEDING" : ""}</div>
            <div class="bar"><i style="width:${(v.hp / v.maxHp) * 100}%"></i></div>
            <div class="hpnum">${Math.max(0, Math.ceil(v.hp))}/${v.maxHp}</div>
          </div>
        </div>
        <div class="mid-hud">
          <div>${FLOOR_NAMES[this.floor]} · ${this.world.puzzle ? "Co-op Puzzle" : this.room > this.roomsPerFloor ? "Boss" : this.world.enemies.some((e) => e.kind === "cinderWarden") ? "Mini-Boss" : `Room ${this.room}`}</div>
          ${this.world.puzzle ? `<div class="puzzle-banner ${this.world.puzzle.rewarded ? "open" : ""}">${puzzleObjective(this.world.puzzle)}</div>` : ""}
          <div class="flask">Soul Flask ${"◆".repeat(this.world.flask.charges)}${"◇".repeat(Math.max(0, this.world.flask.maxCharges - this.world.flask.charges))}</div>
          <div>Embers ${this.world.revive.soulEmbers} · Tether ${this.world.players.bram.pulseCd <= 0 ? "READY" : "charging"}</div>
        </div>
        <div class="portrait bram">
          <div class="badge">${BRAM_EMBLEM}</div>
          <div>
            <div class="name">Bram · ${this.world.evolvedName("bram") ?? WEAPONS[this.world.weapons.bram].name}${this.world.evolvedName("bram") ? " ★" : ""} ${b.state !== "alive" ? "· BLEEDING" : ""}</div>
            <div class="bar"><i style="width:${(b.hp / b.maxHp) * 100}%"></i></div>
            <div class="hpnum">${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}</div>
          </div>
        </div>
      </div>
      ${
        twins.length
          ? `<div class="boss-bar twins">
              <div class="boss-name">The Mirror Twins</div>
              <div class="boss-sub">Solis answers Vex · Umbra answers Bram · cross the Tether on the sweep</div>
              <div class="twin-tracks">
                ${twins
                  .map(
                    (twin) => `<div class="twin-track ${twin.kind}"><span>${twin.kind === "solis" ? "Solis" : "Umbra"}</span><div class="boss-track"><i style="width:${Math.max(0, (twin.hp / twin.maxHp) * 100)}%"></i></div></div>`,
                  )
                  .join("")}
              </div>
            </div>`
          : boss
            ? `<div class="boss-bar">
              <div class="boss-name">${bossName}</div>
              <div class="boss-sub">${bossSub}</div>
              <div class="boss-track"><i style="width:${Math.max(0, (boss.hp / boss.maxHp) * 100)}%"></i><b class="phase" style="left:66%"></b><b class="phase" style="left:33%"></b></div>
            </div>`
            : ""
      }
      <div class="ability-bar">
        ${this.abilitySlot("Attack", "LMB / J", v.attackCd, this.controlled === "vex" || this.mode === "coop" ? 0.2 : 0.42)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Shield" : "Dash", "RMB / K", (this.mode === "solo" && this.controlled === "bram" ? b : v).dashCd, 0.7)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Slam" : "Anchor", "L", (this.mode === "solo" && this.controlled === "bram" ? b : v).abilityCd, 3.4)}
        ${this.abilitySlot("Tether", "R", b.pulseCd, 3.8)}
        ${this.abilitySlot("Flask", "Space", this.world.flask.charges > 0 ? 0 : 1, 1)}
      </div>
      ${
        this.showHints
          ? `<div class="controls">
              ${
                this.mode === "solo"
                  ? `Solo: WASD move · Mouse aim · Tab swap (${this.controlled}) · H hints · M mute`
                  : `P1 WASD+Mouse · P2 Arrows / U P I O · Pads: ${pads} · H hints · M mute`
              }
            </div>`
          : ""
      }
      <button class="ghost build-btn" id="buildBtn">Build · B</button>
      <button class="ghost mute" id="muteBtn">${this.sfx.muted ? "Unmute" : "Mute"}</button>
      ${this.buildOpen ? this.buildSheetHtml() : ""}
    `;
    this.hud.querySelector("#muteBtn")?.addEventListener("click", () => this.sfx.toggle());
    this.hud.querySelector("#buildBtn")?.addEventListener("click", () => {
      this.buildOpen = !this.buildOpen;
      this.sfx.ui();
      this.paintHud();
    });
  }

  private buildSheetHtml(): string {
    const sheet = buildSheet(this.world);
    const list = (items: string[]) => (items.length ? items.map((item) => `<li>${item}</li>`).join("") : "<li>None yet</li>");
    return `<div class="build-sheet">
      <div class="build-card">
        <p class="kicker">Build & Synergy · Esc or B to close</p>
        <div class="build-heroes">
          <div><strong>Vex</strong><span>${sheet.vex.weapon}${sheet.vex.evolution ? ` · ${sheet.vex.evolution} ★` : ""}</span></div>
          <div><strong>Bram</strong><span>${sheet.bram.weapon}${sheet.bram.evolution ? ` · ${sheet.bram.evolution} ★` : ""}</span></div>
        </div>
        <div class="build-cols">
          <section><h3>Forge Hammers</h3><ul>${list(sheet.hammers)}</ul></section>
          <section><h3>Evolutions</h3><ul>${list(sheet.evolutions)}</ul></section>
          <section><h3>Modifiers</h3><ul>${list(sheet.modifiers)}</ul></section>
          <section><h3>Status Synergies</h3><ul>${list(sheet.statuses)}</ul></section>
          <section><h3>Boons</h3><ul>${list(sheet.boons)}</ul></section>
        </div>
      </div>
    </div>`;
  }

  private renderMenus(): void {
    if (this.scene === "combat") {
      this.overlay.innerHTML = "";
      return;
    }
    if (this.scene === "title") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Two-player co-op roguelike</p>
          <h1>Vex & Bram</h1>
          <p class="lede">Mark. Shatter. Cross the Tether. A punishing Sanctuary descent for Zach and Owen — playable tonight on a desktop PC.</p>
          <div class="row">
            <button class="primary" id="toSelect">Enter the Sanctuary</button>
          </div>
          <p class="hintline">Desktop keyboard, shared 2P keys, and Gamepad API. H toggles hints in combat.</p>
        </div></div>`;
      this.overlay.querySelector("#toSelect")?.addEventListener("click", () => {
        this.scene = "select";
        this.sfx.ui();
        this.renderMenus();
      });
      return;
    }
    if (this.scene === "select") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Choose your descent</p>
          <h2>Who walks with whom?</h2>
          <p class="lede">Vex Marks and Anchors. Bram Shields, Shatters, and fires the Tether Beam. In solo, Tab swaps who you drive.</p>
          <div class="row">
            <button class="choice selected" id="soloVex">Solo + AI · Play Vex</button>
            <button class="choice ward" id="soloBram">Solo + AI · Play Bram</button>
            <button class="choice" id="coop">Local 2P Co-op</button>
          </div>
          <p class="hintline">P2: Arrow keys · U shield · P / Numpad5 attack · I slam · O pulse · Right Shift flask. Plug in 1–2 controllers anytime.</p>
        </div></div>`;
      this.overlay.querySelector("#soloVex")?.addEventListener("click", () => this.startSolo("vex"));
      this.overlay.querySelector("#soloBram")?.addEventListener("click", () => this.startSolo("bram"));
      this.overlay.querySelector("#coop")?.addEventListener("click", () => this.startCoop());
      return;
    }
    if (this.scene === "sanctuary") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Sanctuary Hub</p>
          <h2>The Keeper waits</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <div class="row">
            <button class="primary" id="descend">Descend — Floor 1: The Sunken Kiln</button>
            <button class="ghost" id="rechoose">Change seats</button>
          </div>
          <p class="hintline">Deaths ${this.deaths} · Crowns broken ${this.wins}. Floor boons are lost on permadeath.</p>
        </div></div>
        <div class="armory">
          ${this.armoryPanel("vex")}
          ${this.armoryPanel("bram")}
        </div>`;
      this.overlay.querySelector("#descend")?.addEventListener("click", () => this.beginRun());
      this.overlay.querySelector("#rechoose")?.addEventListener("click", () => {
        this.scene = "select";
        this.renderMenus();
      });
      this.overlay.querySelectorAll("[data-weapon]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = (el as HTMLElement).dataset.weapon as WeaponId;
          this.chooseWeapon(WEAPONS[id].owner, id);
        });
      });
      this.renderer.hubWeapons = { ...this.loadout };
      return;
    }
    if (this.scene === "draft") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Boon draft · ${this.draftOwner === "vex" ? "Vex" : "Bram"}</p>
          <h2>Take a gift. Leave a debt.</h2>
          <div class="cards">
            ${this.draftPicks
              .map((b) => {
                const rarity = boonRarity(b.id);
                return `<button class="card ${rarity} ${boonKind(b.id)}" data-boon="${b.id}"><i class="boon-icon">${boonIcon(b.id)}</i><em>${boonKind(b.id) === "common" ? rarity : boonKind(b.id)}</em><strong>${b.name}</strong><span>${b.desc}</span></button>`;
              })
              .join("")}
          </div>
        </div></div>`;
      this.overlay.querySelectorAll("[data-boon]").forEach((el) => {
        el.addEventListener("click", () => this.pickBoon((el as HTMLElement).dataset.boon!));
      });
      return;
    }
    if (this.scene === "adapt") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Floor ${this.floor} cleared</p>
          <h2>${this.adapt?.telegraph ?? "The Dungeon Adapts."}</h2>
          <p class="lede">The next floor has been listening. ${FLOOR_NAMES[this.floor + 1] ?? ""} waits below.</p>
          <button class="primary" id="nextFloor">Open the next gate</button>
        </div></div>`;
      this.overlay.querySelector("#nextFloor")?.addEventListener("click", () => this.continueAdapt());
      return;
    }
    if (this.scene === "story") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">Permadeath</p>
          <h2>The run goes cold</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <button class="primary" id="backHub">Return to the Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#backHub")?.addEventListener("click", () => this.continueStory());
      return;
    }
    if (this.scene === "victory") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <p class="kicker">The Astral Spire opens</p>
          <h2>The Mirror Twins fall</h2>
          <p class="lede">${keeperLine(this.deaths, this.lastKiller, this.wins)}</p>
          <button class="primary" id="again">Return to the Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#again")?.addEventListener("click", () => this.enterSanctuary());
    }
  }
}

