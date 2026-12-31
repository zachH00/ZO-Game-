import type { Intent } from "../input/input";
import { attackCue, phaseCue, telegraphCue, weaponCue } from "../audio/catalog";
import { impactJuice, type ImpactKind } from "../juice";
import { BOSS, CHARGE, DAMAGE_NUMBERS, ENCOUNTER, FEATURES, INPUT_BUFFER, MORTAR, ONBOARD, PING } from "../data/tunables";
import { neutralForge, type ForgeMods } from "../meta";
import { applyMark, clamp, createEnemy, createPlayer, dist, norm, shatterSlam, tickMarks } from "./combat";
import { ELITE_LABEL, planEncounter, spawnPoint, type EliteMod } from "./encounters";
import { doorChoices, floorRule, pickTemplate, roomKindFor, type DoorChoice } from "./rooms";
import { COMBO, CRIT, SHOP } from "../data/tunables";
import { reserveSlots, separateEnemies, steerToSlot } from "./spacing";
import { AttackTokens } from "./tokens";
import type { AspectId } from "./aspects";
import { createDuoStats, recordRoomBehavior, type DuoStats, type RoomBehavior } from "./director";
import { createFlask, drinkFlask } from "./flask";
import { createReviveState, downPlayer, tickRevive, type ReviveState } from "./revive";
import { createPuzzle, nearPoint, puzzleKindForFloor, type PuzzleState } from "./puzzles";
import { applyTetherBeam, distToSegment } from "./tether";
import type { CharId, Enemy, EnemyKind, Player, SoulFlask, Vec2 } from "./types";
import { WEAPONS, type WeaponId } from "./weapons";
import {
  addXp,
  applyUpgrade,
  dashCdMul,
  difficultyMul,
  freshProgress,
  gearDamageMul,
  gunGear,
  swordGear,
  xpForKill,
  type ProgressState,
  type UpgradeChoice,
  type XpOrb,
} from "./progress";

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  life: number;
  from: "enemy" | "vex" | "parry";
  hostile: boolean;
  kind?: "bolt" | "chakram" | "spectral" | "mortar" | "bullet";
  returning?: boolean;
  pierce?: boolean;
  hitIds?: number[];
  homing?: boolean;
  bounce?: boolean;
  split?: boolean;
  splitDone?: boolean;
}

export interface WeaponZone {
  x: number;
  y: number;
  r: number;
  life: number;
  kind: "fissure" | "chill" | "vortex" | "dome" | "orbit" | "pillar" | "trail";
}

export interface Pillar {
  x: number;
  y: number;
  r: number;
  h: number;
}

export interface Hazard {
  x: number;
  y: number;
  r: number;
  telegraph: number;
  active: number;
  damage: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  size?: number;
  rise?: boolean;
  mergeKey?: string;
  amount?: number;
  born?: number;
}

export interface Anchor {
  x: number;
  y: number;
  life: number;
}

export interface CombatEvent {
  type: "hit" | "mark" | "shatter" | "dash" | "beam" | "parry" | "flask" | "hurt" | "boom" | "down" | "cue" | "phase" | "xp" | "level";
  cue?: string;
  weight?: number;
  dirX?: number;
  dirY?: number;
}

const ARENA = { minX: 70, maxX: 1210, minY: 90, maxY: 640 };
export const EXIT_PORTAL = { x: 640, y: 600, r: 52 };

export class CombatWorld {
  players: Record<CharId, Player>;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pillars: Pillar[] = [];
  hazards: Hazard[] = [];
  particles: Particle[] = [];
  floaters: Floater[] = [];
  flask: SoulFlask = createFlask(3);
  revive: ReviveState;
  anchor: Anchor | null = null;
  beamTimer = 0;
  beamA: Vec2 = { x: 0, y: 0 };
  beamB: Vec2 = { x: 0, y: 0 };
  shake = 0;
  shakeX = 0;
  shakeY = 0;
  trauma = 0;
  hitstop = 0;
  private lastStrikeAt = -10;
  events: CombatEvent[] = [];
  forge: ForgeMods = neutralForge();
  forgeApplied = false;
  surge = 0;
  momentum = 0;
  lastStriker: CharId | null = null;
  nextId = 1;
  floor = 1;
  room = 1;
  boss = false;
  cleared = false;
  lastKiller: EnemyKind | "hazard" | "bleed" = "ashWretch";
  stats: DuoStats = createDuoStats();
  roomStats: RoomBehavior = { rangedAttacks: 0, meleeAttacks: 0, clumpSeconds: 0, splitSeconds: 0, tetherUses: 0 };
  boons = new Set<string>();
  time = 0;
  sovereignSplit = false;
  puzzle: PuzzleState | null = null;
  chainBind: { enemyId: number; hero: CharId; life: number } | null = null;
  twinSweep = 0;
  twinSweepWindup = 0;
  guestSeq = 0;
  ping: { x: number; y: number; life: number } | null = null;
  chargeMeter = CHARGE.meterMax;
  chargeRegen = 0;
  reducedMotion = false;
  showDamageNumbers = true;
  aspects: Record<CharId, AspectId | null> = { vex: null, bram: null };
  pendingWave: { kind: EnemyKind; x: number; y: number; hp: number; elite: EliteMod | null }[] = [];
  waveTelegraph = 0;
  firstWaveCount = 0;
  kilnGuard = 0;
  kilnShield = false;
  anchors: { id: number; x: number; y: number; hp: number; owner: CharId; brokenAt: number }[] = [];
  hunt: CharId | null = null;
  phaseLock = 0;
  lastBossHit = -10;
  reviveBuff = 0;
  roomSeed = 1;
  sideReward: { x: number; y: number; taken: boolean } | null = null;
  floorRuleName = "magma";
  ruleClock = 0;
  godResist = 0;
  gold = 0;
  shopOpen = false;
  shopBought = false;
  roomPaid = false;
  fountain: { x: number; y: number; hold: number } | null = null;
  coopCombo = 0;
  comboTimer = 0;
  lastComboHero: CharId | null = null;
  bossCoop = 0;
  bossCoopNeed = false;
  bossRitual: "valve" | "bones" | "plates" | "mirror" | null = null;
  shopDraft = false;
  valveHeld = false;
  keepsakes: Record<CharId, string | null> = { vex: null, bram: null };
  mirror = { might: 0, vital: 0, grace: 0 };
  doors: { x: number; y: number; r: number; icon: string; reward: DoorChoice["reward"]; room: number; kind: DoorChoice["kind"] }[] = [];
  chosenDoor: number | null = null;
  onboard: {
    need: "move" | "attack" | "dash" | "revive";
    done: boolean;
    moved: boolean;
    attacked: boolean;
    dashed: boolean;
    revived: boolean;
  } | null = null;
  private tokens = new AttackTokens();
  weapons: Record<CharId, WeaponId> = { vex: "twinblades", bram: "aegis" };
  evolved: Record<CharId, string | null> = { vex: null, bram: null };
  zones: WeaponZone[] = [];
  progress: ProgressState = freshProgress();
  xpOrbs: XpOrb[] = [];
  private xpDropped = new Set<number>();
  private vexDashWeapon: WeaponId | null = null;
  private comboLock = 0;
  private winding = new Set<number>();
  private phaseSeen = new Map<number, number>();
  private fxSeed = 1;

  constructor() {
    this.players = {
      vex: createPlayer("vex", { x: 520, y: 380, hp: 100, maxHp: 100 }),
      bram: createPlayer("bram", { x: 700, y: 400, hp: 130, maxHp: 130 }),
    };
    this.revive = createReviveState({ soulEmbers: 3, bleedDuration: 8 });
    this.syncRevivePlayers();
  }

  private syncRevivePlayers(): void {
    this.revive.players.vex = this.players.vex;
    this.revive.players.bram = this.players.bram;
  }

  setGodResist(value: number): void {
    this.godResist = Math.max(0, Math.min(0.8, value));
  }

  startOnboarding(): void {
    this.startRoom(1, 1, false, ["ashWretch"]);
    this.enemies = [];
    this.pendingWave = [];
    this.puzzle = null;
    this.cleared = false;
    this.doors = [];
    this.chosenDoor = null;
    this.pillars = [];
    this.floaters = [];
    this.players.vex.x = 420;
    this.players.vex.y = 360;
    this.players.bram.x = 500;
    this.players.bram.y = 400;
    this.onboard = { need: "move", done: false, moved: false, attacked: false, dashed: false, revived: false };
    this.zones.push({ x: ONBOARD.movePad.x, y: ONBOARD.movePad.y, r: 36, life: 40, kind: "pillar" });
  }

  startRoom(floor: number, room: number, boss: boolean, bias: EnemyKind[]): void {
    this.floor = floor;
    this.room = room;
    this.boss = boss;
    this.cleared = false;
    this.doors = [];
    this.chosenDoor = null;
    this.onboard = null;
    this.revive.outcome = "ongoing";
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.particles = [];
    this.floaters = [];
    this.anchor = null;
    this.beamTimer = 0;
    this.sovereignSplit = false;
    this.puzzle = null;
    this.chainBind = null;
    this.twinSweep = 0;
    this.twinSweepWindup = 0;
    this.ping = null;
    this.pendingWave = [];
    this.waveTelegraph = 0;
    this.firstWaveCount = 0;
    this.kilnGuard = 0;
    this.kilnShield = false;
    this.anchors = [];
    this.hunt = null;
    this.phaseLock = 0;
    this.tokens.reset();
    this.zones = [];
    this.xpOrbs = [];
    this.xpDropped.clear();
    this.vexDashWeapon = null;
    this.winding.clear();
    this.roomStats = { rangedAttacks: 0, meleeAttacks: 0, clumpSeconds: 0, splitSeconds: 0, tetherUses: 0 };
    this.players.vex.x = 500;
    this.players.vex.y = 390;
    this.players.bram.x = 720;
    this.players.bram.y = 410;
    for (const p of [this.players.vex, this.players.bram]) {
      if (p.state !== "alive") {
        p.state = "alive";
        p.hp = Math.round(p.maxHp * 0.5);
      }
      p.vx = 0;
      p.vy = 0;
    }
    this.layoutPillars(floor);
    this.applyRoomTemplate(floor, room);
    const kind = FEATURES.longFloors ? roomKindFor(room, boss) : !boss && room === 2 ? "puzzle" : boss ? "boss" : "combat";
    this.shopOpen = false;
    this.shopBought = false;
    this.roomPaid = false;
    this.fountain = null;
    this.bossCoop = 0;
    this.bossCoopNeed = boss;
    this.bossRitual = boss ? (floor <= 1 ? "valve" : floor === 2 ? "bones" : floor === 3 ? "plates" : "mirror") : null;
    this.valveHeld = false;
    this.shopDraft = false;
    if (!boss && (kind === "puzzle" || (!FEATURES.longFloors && room === 2))) {
      this.beginPuzzle(floor);
      return;
    }
    if (FEATURES.shop && kind === "shop") {
      this.shopOpen = true;
      this.cleared = true;
      return;
    }
    if (FEATURES.fountain && kind === "fountain") {
      this.fountain = { x: 640, y: 360, hold: 0 };
      return;
    }
    if (kind === "elite") {
      this.spawn("cinderWarden", 640, 230, 140 + floor * 12, 32);
      this.spawn("ironPhalanx", 360, 460, 54 + floor * 6, 20);
      this.spawn("ashWretch", 920, 460, 40 + floor * 4, 16);
      return;
    }
    this.spawnEncounter(floor, room, boss, bias);
  }

  buyShop(item: "heal" | "boon" | "upgrade"): boolean {
    if (!this.shopOpen || this.shopBought) return false;
    const cost = item === "heal" ? SHOP.healCost : item === "boon" ? SHOP.boonCost : SHOP.upgradeCost;
    if (this.gold < cost) return false;
    this.gold -= cost;
    this.shopBought = true;
    if (item === "heal") this.mendPair(36);
    if (item === "upgrade") {
      this.progress.swordTier = Math.min(5, this.progress.swordTier + 1);
      this.progress.gunTier = Math.min(5, this.progress.gunTier + 1);
    }
    if (item === "boon") this.shopDraft = true;
    return true;
  }

  private applyRoomTemplate(floor: number, room: number): void {
    if (!FEATURES.rooms) return;
    const template = pickTemplate(floor, room, this.roomSeed);
    this.pillars = template.pillars.map((p) => ({ ...p, h: 70 }));
    this.sideReward = { x: template.sideReward.x, y: template.sideReward.y, taken: false };
    this.floorRuleName = floorRule(floor);
    this.ruleClock = 1.2;
  }

  private beginPuzzle(floor: number): void {
    this.puzzle = createPuzzle(puzzleKindForFloor(floor));
    this.puzzle.tutorial = floor <= 3;
    this.pillars = [];
    this.players.vex.x = 520;
    this.players.vex.y = 430;
    this.players.bram.x = 760;
    this.players.bram.y = 430;
    if (this.puzzle.kind === "sigil") {
      this.spawn("ashWretch", 560, 300, 34 + floor * 4);
      this.spawn("ashWretch", 720, 300, 34 + floor * 4);
      this.spawn("kilnSpitter", 640, 250, 30 + floor * 4);
    }
  }

  private layoutPillars(floor: number): void {
    const sets: Pillar[][] = [
      [
        { x: 340, y: 240, r: 28, h: 70 },
        { x: 940, y: 250, r: 28, h: 70 },
        { x: 360, y: 520, r: 26, h: 64 },
        { x: 920, y: 510, r: 26, h: 64 },
      ],
      [
        { x: 420, y: 220, r: 24, h: 78 },
        { x: 860, y: 220, r: 24, h: 78 },
        { x: 640, y: 360, r: 30, h: 86 },
        { x: 300, y: 470, r: 22, h: 60 },
        { x: 980, y: 470, r: 22, h: 60 },
      ],
      [
        { x: 300, y: 300, r: 26, h: 80 },
        { x: 980, y: 300, r: 26, h: 80 },
        { x: 640, y: 200, r: 22, h: 70 },
        { x: 500, y: 520, r: 24, h: 66 },
        { x: 800, y: 520, r: 24, h: 66 },
      ],
      [
        { x: 280, y: 210, r: 22, h: 92 },
        { x: 1000, y: 210, r: 22, h: 92 },
        { x: 360, y: 530, r: 20, h: 74 },
        { x: 920, y: 530, r: 20, h: 74 },
      ],
    ];
    this.pillars = sets[Math.min(sets.length - 1, Math.max(0, floor - 1))]!.map((p) => ({ ...p }));
  }

  private spawnEncounter(floor: number, room: number, boss: boolean, bias: EnemyKind[]): void {
    if (boss) {
      if (floor === 1) this.spawn("kilnHeart", 640, 220, 340, 32);
      else if (floor === 2) this.spawn("ossuaryHeart", 640, 210, 360, 30);
      else if (floor >= 4) {
        this.spawn("solis", 520, 230, 400, 28);
        this.spawn("umbra", 760, 230, 400, 28);
      } else this.spawn("sovereign", 640, 230, 620, 34);
      const extras = (floor >= 4 ? 0 : floor >= 3 ? 2 : 3) + difficultyMul(floor, room, this.progress.level).count;
      for (let i = 0; i < extras; i++) this.spawn(bias[i % bias.length] ?? "ashWretch", 280 + i * 280, 500, 36 + floor * 6);
      return;
    }
    if (floor === 2 && room === 3) {
      this.spawn("cinderWarden", 640, 230, 210, 32);
      this.spawn("cinderMortar", 300, 480, 56, 18);
      this.spawn("ironPhalanx", 980, 470, 72, 20);
      return;
    }
    const roster: EnemyKind[] =
      floor >= 4
        ? ["ironPhalanx", "hexWeaver", "cinderMortar", "chainBinder"]
        : floor >= 3
          ? ["ironPhalanx", "hexWeaver", "ashWretch", "chainBinder"]
          : floor >= 2
            ? ["cinderMortar", "ashWretch", "kilnSpitter", bias[0] ?? "ashWretch"]
            : [bias[0] ?? "ashWretch", "ashWretch", bias[1] ?? "kilnSpitter"];
    const scale = difficultyMul(floor, room, this.progress.level);
    const count = 3 + Math.min(6, Math.floor(room / 2)) + floor + scale.count;
    if (FEATURES.encounters) {
      const plan = planEncounter(floor, room, count, bias);
      const live = Math.max(1, count - plan.holdBack);
      for (let i = 0; i < count; i++) {
        const kind = plan.kinds[i] ?? roster[i % roster.length]!;
        const spot = spawnPoint(plan.shape, i, count);
        const hp = (34 + floor * 9 + room * 3) * scale.hp * 1.15;
        const elite = i === plan.eliteIndex ? plan.elite : null;
        if (i >= live) {
          this.pendingWave.push({ kind, x: spot.x, y: spot.y, hp, elite });
          continue;
        }
        const foe = this.spawn(kind, spot.x, spot.y, hp * (elite ? 1.45 : 1));
        if (elite) {
          foe.elite = elite;
          this.float(foe.x, foe.y - 28, ELITE_LABEL[elite], "#ffb15a");
        }
      }
      this.firstWaveCount = this.enemies.length;
      if (room >= 3 && this.pendingWave.length === 0) {
        this.pendingWave.push({ kind: roster[0] ?? "ashWretch", x: 240, y: 200, hp: 28 + floor * 6, elite: null });
        this.pendingWave.push({ kind: roster[1] ?? "kilnSpitter", x: 1040, y: 200, hp: 28 + floor * 6, elite: null });
      }
      return;
    }
    for (let i = 0; i < count; i++) {
      const kind = roster[i % roster.length]!;
      const x = 220 + ((i * 173) % 840);
      const y = 180 + ((i * 97) % 380);
      this.spawn(kind, x, y, (28 + floor * 8 + room * 3) * scale.hp);
    }
  }

  spawn(kind: EnemyKind, x: number, y: number, hp: number, radius?: number): Enemy {
    const bossRadius =
      kind === "sovereign" || kind === "cinderWarden"
        ? 34
        : kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "solis" || kind === "umbra"
          ? 30
          : kind === "ironPhalanx"
            ? 20
            : 16;
    const scaledHp = hp * (this.eliteKind(kind) ? this.forge.eliteHp : 1) * (this.bossKind(kind) ? difficultyMul(this.floor, this.room, this.progress.level).hp : 1);
    const e = createEnemy({ id: this.nextId++, x, y, hp: scaledHp, kind, radius: radius ?? bossRadius });
    if (kind === "shieldedRusher" || kind === "ironPhalanx" || kind === "cinderWarden") e.shielded = true;
    if (kind === "sovereign" || kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "solis" || kind === "umbra" || kind === "cinderWarden") e.phase = 1;
    this.enemies.push(e);
    return e;
  }

  equipWeapon(owner: CharId, weapon: WeaponId): boolean {
    if (WEAPONS[weapon].owner !== owner) return false;
    this.weapons[owner] = weapon;
    return true;
  }

  applyForge(mods: ForgeMods): void {
    this.forge = mods;
    if (this.forgeApplied) return;
    this.forgeApplied = true;
    if (mods.extraFlask) {
      this.flask.maxCharges += 1;
      this.flask.charges += 1;
    }
    if (mods.scarceFlask) {
      this.flask.maxCharges = Math.max(1, this.flask.maxCharges - 1);
      this.flask.charges = Math.min(this.flask.charges, this.flask.maxCharges);
    }
  }

  private punch(kind: ImpactKind, dirX = 1, dirY = 0): void {
    const juice = impactJuice(kind, dirX, dirY);
    if (juice.hitstop > this.hitstop) this.hitstop = Math.min(0.12, juice.hitstop);
    this.trauma = Math.min(1, this.trauma + juice.trauma);
    this.shake = this.trauma * 12;
    this.shakeX = juice.dirX * this.shake;
    this.shakeY = juice.dirY * this.shake;
  }

  private easeShake(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.15);
    this.shake = this.trauma * 12;
    const ease = Math.exp(-dt * 8);
    this.shakeX *= ease;
    this.shakeY *= ease;
  }

  private bossKind(kind: EnemyKind): boolean {
    return kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "sovereign" || kind === "cinderWarden" || kind === "solis" || kind === "umbra";
  }

  private eliteKind(kind: EnemyKind): boolean {
    return kind !== "ashWretch" && kind !== "kilnSpitter";
  }

  private mendPair(amount: number): void {
    if (amount <= 0) return;
    for (const id of ["vex", "bram"] as CharId[]) {
      const p = this.players[id];
      if (p.state !== "alive") continue;
      p.hp = Math.min(p.maxHp, p.hp + amount);
    }
  }

  private noteStrike(from: Player): void {
    if (!this.forge.twinMomentum) return;
    if (this.lastStriker && this.lastStriker !== from.id) this.momentum = Math.min(5, this.momentum + 1);
    else this.momentum = Math.max(0, this.momentum - 1);
    this.lastStriker = from.id;
  }

  private notePhase(e: Enemy): void {
    const prev = this.phaseSeen.get(e.id);
    if (prev !== undefined && e.phase > prev) {
      this.events.push({ type: "phase", cue: phaseCue(e.kind), weight: 1, dirX: Math.cos(e.facing), dirY: Math.sin(e.facing) });
      this.punch("phase", Math.cos(e.facing), Math.sin(e.facing));
    }
    this.phaseSeen.set(e.id, e.phase);
  }

  evolutionReady(owner: CharId): boolean {
    const weapon = this.weapons[owner];
    return this.boons.has(`hammer-${weapon}`) && !this.evolved[owner];
  }

  evolvedName(owner: CharId): string | null {
    return this.evolved[owner];
  }

  addStatus(enemy: Enemy, kind: "burn" | "frost" | "vulnerable", stacks: number): void {
    enemy[kind] += stacks;
    if (kind === "frost") {
      enemy.chilled = Math.max(enemy.chilled, 1.2 + enemy.frost * 0.15);
      if (enemy.frost >= 3) enemy.brittle = Math.max(enemy.brittle, 1.4);
    }
  }

  applyBoon(id: string): void {
    this.boons.add(id);
    if (id.startsWith("evo-")) {
      const owner: CharId = id === "evo-aegis" || id === "evo-greathammer" || id === "evo-halberd" ? "bram" : "vex";
      const names: Record<string, string> = {
        "evo-twinblades": "Hellfire Cyclone",
        "evo-glaive": "Solar Tempest",
        "evo-chakrams": "Astral Orbitals",
        "evo-aegis": "Bastion Sovereign",
        "evo-greathammer": "Glacier Cataclysm",
        "evo-halberd": "Runic Singularity",
      };
      this.evolved[owner] = names[id] ?? id;
      const p = this.players[owner];
      this.float(p.x, p.y - 28, "EVOLVED", "#ffe7a3");
      this.events.push({ type: "cue", cue: "ability.evolution", weight: 0.8 });
    }
    if (id === "vex-heart") {
      this.players.vex.maxHp += 18;
      this.players.vex.hp += 18;
    }
    if (id === "bram-heart") {
      this.players.bram.maxHp += 22;
      this.players.bram.hp += 22;
    }
    if (id === "shared-flask") {
      this.flask.maxCharges += 1;
      this.flask.charges += 1;
    }
  }

  refillFlaskPartial(): void {
    this.flask.charges = Math.min(this.flask.maxCharges, this.flask.charges + 2);
    this.mendPair(42);
  }

  step(dt: number, intents: Record<CharId, Intent>): void {
    this.events = [];
    if (this.hitstop > 0) {
      if (this.hitstop >= dt) {
        this.hitstop -= dt;
        this.decayFx(dt * 0.25);
        this.easeShake(dt);
        return;
      }
      dt -= this.hitstop;
      this.hitstop = 0;
    }
    if (this.surge > 0) this.surge = Math.max(0, this.surge - dt);
    this.time += dt;
    this.trackBehavior(dt);
    this.updatePlayer("bram", intents.bram, dt);
    this.updatePlayer("vex", intents.vex, dt);
    this.separatePlayers();
    this.tickPing(dt);
    this.tickCharge(dt);
    this.tickReinforcements(dt);
    this.tickCoopBoss(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateZones(dt);
    this.tickCombos();
    tickMarks(this.enemies, dt);
    for (const e of this.enemies) {
      if (e.chilled > 0) e.chilled = Math.max(0, e.chilled - dt);
      if (e.brittle > 0) e.brittle = Math.max(0, e.brittle - dt);
      if (e.burn > 0) {
        e.hp -= e.burn * 2.2 * dt;
        if (e.hp < 0) e.hp = 0;
      }
    }
    this.tickModifiers(dt);
    if (this.comboLock > 0) this.comboLock -= dt;
    for (const e of this.enemies) {
      if (e.stunned > 0) e.stunned -= dt;
    }
    if (this.anchor) {
      this.anchor.life -= dt;
      if (this.anchor.life <= 0) this.anchor = null;
    }
    if (this.beamTimer > 0) this.beamTimer -= dt;
    this.syncRevivePlayers();
    const rev = tickRevive(this.revive, dt);
    if (rev.revived) {
      this.burst(this.players[rev.revived].x, this.players[rev.revived].y, "#ffe7a3", 18);
      this.float(this.players[rev.revived].x, this.players[rev.revived].y - 24, "REVIVED", "#ffe7a3");
      if (this.boons.has("duo-ember")) this.reviveBuff = 3;
    }
    if (rev.permadeath) this.lastKiller = this.lastKiller || "bleed";
    this.updatePuzzle(dt);
    this.tickFountain(dt);
    this.tickBossCoop(dt);
    if (this.comboTimer > 0) this.comboTimer -= dt;
    else this.coopCombo = 0;
    this.tickFloorRule(dt);
    this.tickSideReward();
    this.updateTwins(dt);
    if (this.chainBind) {
      this.chainBind.life -= dt;
      const binder = this.enemies.find((e) => e.id === this.chainBind?.enemyId);
      if (!binder || binder.hp <= 0 || this.chainBind.life <= 0) this.chainBind = null;
    }
    this.harvestKills();
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.tickXp(dt);
    if (this.onboard) this.tickOnboard(intents);
    if (this.puzzle) {
      if (this.puzzle.solved && !this.cleared) this.rewardPuzzle();
    } else if (this.enemies.length === 0 && this.pendingWave.length === 0 && !this.cleared && !this.onboard) {
      this.cleared = true;
      this.stats = recordRoomBehavior(this.stats, this.roomStats);
    }
    if (this.cleared && !this.roomPaid) {
      this.roomPaid = true;
      this.gold += this.boss ? 24 : 10;
    }
    if (this.cleared) this.ensureDoors();
    this.tickDoors();
    this.decayFx(dt);
    this.easeShake(dt);
  }

  outcome(): "ongoing" | "permadeath" | "cleared" {
    if (this.revive.outcome === "permadeath") return "permadeath";
    if (this.cleared) return "cleared";
    return "ongoing";
  }

  nearExit(): boolean {
    if (!this.cleared) return false;
    if (this.chosenDoor !== null) return true;
    return (["vex", "bram"] as const).some((id) => {
      const p = this.players[id];
      return p.state === "alive" && Math.hypot(p.x - EXIT_PORTAL.x, p.y - EXIT_PORTAL.y) <= EXIT_PORTAL.r;
    });
  }

  chooseDoor(index: number): void {
    if (!this.cleared || index < 0 || index >= this.doors.length) return;
    this.chosenDoor = index;
  }

  private tickFountain(dt: number): void {
    const spot = this.fountain;
    if (!spot || this.cleared) return;
    const vexNear = Math.hypot(this.players.vex.x - spot.x, this.players.vex.y - spot.y) < 70;
    const bramNear = Math.hypot(this.players.bram.x - spot.x, this.players.bram.y - spot.y) < 70;
    if (vexNear && bramNear) spot.hold += dt;
    else spot.hold = Math.max(0, spot.hold - dt * 0.5);
    if (spot.hold >= 1.1) {
      this.mendPair(28);
      this.cleared = true;
    }
  }

  ritualSpots(): { vex: { x: number; y: number }; bram: { x: number; y: number } } {
    if (this.bossRitual === "valve") return { vex: { x: 300, y: 360 }, bram: { x: 640, y: 280 } };
    if (this.bossRitual === "bones") return { vex: { x: 260, y: 360 }, bram: { x: 1020, y: 360 } };
    if (this.bossRitual === "mirror") return { vex: { x: 880, y: 500 }, bram: { x: 400, y: 500 } };
    return { vex: { x: 400, y: 500 }, bram: { x: 880, y: 500 } };
  }

  private tickBossCoop(dt: number): void {
    if (!this.boss || !this.bossCoopNeed) return;
    const spots = this.ritualSpots();
    const vexNear = this.players.vex.state === "alive" && Math.hypot(this.players.vex.x - spots.vex.x, this.players.vex.y - spots.vex.y) < 64;
    const bramNear = this.players.bram.state === "alive" && Math.hypot(this.players.bram.x - spots.bram.x, this.players.bram.y - spots.bram.y) < 72;
    this.valveHeld = this.bossRitual === "valve" && (vexNear || Math.hypot(this.players.bram.x - spots.vex.x, this.players.bram.y - spots.vex.y) < 64);
    const ready =
      this.bossRitual === "valve"
        ? this.valveHeld && bramNear
        : this.bossRitual === "bones"
          ? vexNear && bramNear && Math.hypot(this.players.vex.x - this.players.bram.x, this.players.vex.y - this.players.bram.y) > 420
          : vexNear && bramNear;
    if (ready) this.bossCoop += dt;
    if (this.bossCoop >= 1.2) this.bossCoopNeed = false;
    const boss = this.enemies.find((e) => this.bossKind(e.kind) && e.phase >= 2);
    if (boss && Math.floor(this.time) !== Math.floor(this.time - dt)) {
      this.hazards.push({ x: 280 + ((Math.floor(this.time) * 90) % 700), y: 180 + ((Math.floor(this.time) * 50) % 360), r: 42, telegraph: 0.7, active: 0, damage: 8 + this.floor });
    }
  }

  private ensureDoors(): void {
    if (!FEATURES.doors || this.doors.length || this.onboard) return;
    const choices = doorChoices(this.roomSeed, this.floor, this.room);
    this.doors = choices.map((choice, index) => ({
      x: index === 0 ? 280 : 1000,
      y: 560,
      r: 46,
      icon: choice.icon,
      reward: choice.reward,
      room: choice.room,
      kind: choice.kind,
    }));
  }

  private tickDoors(): void {
    if (!this.cleared || this.chosenDoor !== null) return;
    for (let i = 0; i < this.doors.length; i++) {
      const door = this.doors[i]!;
      const hit = (["vex", "bram"] as const).some((id) => {
        const p = this.players[id];
        return p.state === "alive" && Math.hypot(p.x - door.x, p.y - door.y) <= door.r;
      });
      if (hit) this.chosenDoor = i;
    }
  }

  private tickOnboard(intents: Record<CharId, Intent>): void {
    const state = this.onboard;
    if (!state || state.done) return;
    const vex = this.players.vex;
    const bram = this.players.bram;
    if (state.need === "move") {
      if (Math.hypot(vex.x - ONBOARD.movePad.x, vex.y - ONBOARD.movePad.y) < 48 || Math.hypot(bram.x - ONBOARD.movePad.x, bram.y - ONBOARD.movePad.y) < 48) {
        state.moved = true;
        state.need = "attack";
        this.spawn("ashWretch", 700, 360, 18, 16);
      }
      return;
    }
    if (state.need === "attack") {
      if (intents.vex.attack || intents.bram.attack || this.enemies.every((e) => e.hp <= 0)) {
        if (this.enemies.some((e) => e.hp <= 0) || this.enemies.length === 0) {
          state.attacked = true;
          state.need = "dash";
          this.enemies = [];
          this.zones.push({ x: ONBOARD.dashRing.x, y: ONBOARD.dashRing.y, r: 40, life: 20, kind: "dome" });
        }
      }
      return;
    }
    if (state.need === "dash") {
      if (vex.dashTimer > 0 || bram.dashTimer > 0 || intents.vex.dash || intents.bram.dash) {
        state.dashed = true;
        state.need = "revive";
        vex.state = "soulBleed";
        vex.hp = 0;
        vex.bleedTimer = 10;
        this.syncRevivePlayers();
        downPlayer(this.revive, "vex");
      }
      return;
    }
    if (state.need === "revive" && vex.state === "alive") {
      state.revived = true;
      state.done = true;
      this.cleared = true;
    }
  }

  private trackBehavior(dt: number): void {
    const d = dist(this.players.vex, this.players.bram);
    if (d < 90) this.roomStats.clumpSeconds += dt;
    else this.roomStats.splitSeconds += dt;
  }

  private updatePlayer(id: CharId, intent: Intent, dt: number): void {
    const p = this.players[id];
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.abilityCd = Math.max(0, p.abilityCd - dt);
    p.pulseCd = Math.max(0, p.pulseCd - dt);
    p.iframe = Math.max(0, p.iframe - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.parryWindow = Math.max(0, p.parryWindow - dt);
    if (p.state !== "alive") {
      p.vx = 0;
      p.vy = 0;
      return;
    }

    if (FEATURES.inputBuffer) {
      if (intent.dash) p.dashBuf = INPUT_BUFFER.dash;
      else p.dashBuf = Math.max(0, p.dashBuf - dt);
      if (intent.ability) p.abilityBuf = INPUT_BUFFER.ability;
      else p.abilityBuf = Math.max(0, p.abilityBuf - dt);
      if (intent.attack && p.attackCd > 0 && p.attackCd <= INPUT_BUFFER.attack) p.attackBuf = INPUT_BUFFER.attack;
      else p.attackBuf = Math.max(0, p.attackBuf - dt);
    }
    const wantDash = intent.dash || (FEATURES.inputBuffer && p.dashBuf > 0);
    const wantAbility = intent.ability || (FEATURES.inputBuffer && p.abilityBuf > 0);
    const wantAttack = intent.attack || (FEATURES.inputBuffer && p.attackBuf > 0);

    const aim = norm(intent.ax, intent.ay);
    if (aim.x || aim.y) p.facing = Math.atan2(aim.y, aim.x);

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
    } else {
      const chained = this.chainBind?.hero === id ? 0.38 : 1;
      const speed = (id === "vex" ? 228 : 168) * (this.boons.has(id === "vex" ? "vex-swift" : "bram-swift") ? 1.12 : 1) * chained;
      const mv = norm(intent.mx, intent.my);
      p.vx = mv.x * speed;
      p.vy = mv.y * speed;
    }

    p.x = clamp(p.x + p.vx * dt, ARENA.minX, ARENA.maxX);
    p.y = clamp(p.y + p.vy * dt, ARENA.minY, ARENA.maxY);
    this.resolvePillars(p);

    if (id === "bram") {
      const wasUp = p.shieldUp;
      p.shieldUp = intent.shield && p.dashTimer <= 0;
      if (p.shieldUp && !wasUp) this.onGuardRaise();
    }

    if (id === "vex" && this.vexDashWeapon && p.dashTimer <= 0) {
      this.finishVexDash();
    }

    if (wantDash && p.dashCd <= 0 && p.dashTimer <= 0) {
      p.dashBuf = 0;
      const dir = intent.mx || intent.my ? norm(intent.mx, intent.my) : { x: Math.cos(p.facing), y: Math.sin(p.facing) };
      const dashSpeed = (id === "vex" ? 620 : 340) * this.forge.dashRangeMul;
      p.vx = dir.x * dashSpeed;
      p.vy = dir.y * dashSpeed;
      p.dashTimer = id === "vex" ? 0.13 : 0.16;
      p.dashCd = (id === "vex" ? (this.boons.has("vex-dash") ? 0.48 : 0.68) : 0.82) * this.forge.dashCdMul * dashCdMul(this.progress);
      p.iframe = id === "vex" ? 0.18 : 0.12;
      if (id === "bram") p.parryWindow = 0.18 + this.forge.parryBonus;
      this.events.push({ type: "dash", cue: "ability.dash" });
      this.burst(p.x, p.y, id === "vex" ? "#6cf0ff" : "#f0b35a", 8);
      if (id === "vex" && this.forge.afterimage) this.zones.push({ x: p.x, y: p.y, r: 34, life: 0.45, kind: "trail" });
      if (id === "vex") this.beginVexDash();
      if (this.boons.has("mod-trail")) this.zones.push({ x: p.x, y: p.y, r: 26, life: 0.9, kind: "trail" });
      if (this.boons.has("duo-tempo")) {
        const partner = this.players[id === "vex" ? "bram" : "vex"];
        if (dist(p, partner) < 90) partner.dashCd = Math.max(0, partner.dashCd - 0.2);
      }
      if (this.boons.has("duo-step") && id === "vex" && this.players.bram.shieldUp && dist(p, this.players.bram) < 70) {
        for (const foe of this.enemies) {
          if (dist(this.players.bram, foe) < 90) this.damageEnemy(foe, 12 * this.hitMul(), p);
        }
        this.float(p.x, p.y - 22, "BULWARK STEP", "#ffe7a3");
      }
    }

    if (FEATURES.charged) this.tickCharged(id, intent, dt, wantAttack);
    else if (wantAttack && p.attackCd <= 0) {
      p.attackBuf = 0;
      this.basicAttack(id);
    }
    if (wantDash || wantAttack) this.trySeverChain(id);
    if (wantAbility && p.abilityCd <= 0) {
      p.abilityBuf = 0;
      this.ability(id);
    }
    if (id === "bram" && intent.pulse && p.pulseCd <= 0) this.linkPulse();
    if (FEATURES.ping && intent.ping && (!this.ping || this.ping.life < PING.life - 0.25)) this.placePing(p);
    if (intent.flask) {
      const drank = drinkFlask(this.flask, p);
      if (drank.ok) {
        this.events.push({ type: "flask", cue: "ability.flask" });
        this.float(p.x, p.y - 20, `+${drank.healed}`, "#9dffb0");
        if (this.forge.flaskSurge) {
          this.surge = 3.2;
          this.float(this.players.vex.x, this.players.vex.y - 36, "SURGE", "#ffe7a3");
          this.float(this.players.bram.x, this.players.bram.y - 36, "SURGE", "#ffe7a3");
        }
      }
    }
  }

  private basicAttack(id: CharId): void {
    const p = this.players[id];
    const weapon = WEAPONS[this.weapons[id]];
    const haste = this.aspects[id] === "sword-haste" ? 0.88 : 1;
    p.attackCd = weapon.attackCd * (id === "vex" && this.boons.has("vex-rapid") ? 0.8 : 1) * haste;
    this.roomStats.meleeAttacks += 1;
    if (id === "vex") p.combo = (p.combo + 1) % 3;

    if (weapon.id === "chakrams") {
      this.roomStats.rangedAttacks += 1;
      for (const spread of [-0.16, 0.16]) this.spawnChakram(p, p.facing + spread, 340, weapon.damage * this.hitMul());
      this.burst(p.x + Math.cos(p.facing) * 24, p.y + Math.sin(p.facing) * 24, "#ff9a4a", 8);
      this.events.push({ type: "hit", cue: weaponCue(weapon.id), weight: 0.45, dirX: Math.cos(p.facing), dirY: Math.sin(p.facing) });
      this.afterAttack(id, weapon.id);
      this.tryBulwark();
      return;
    }

    if (weapon.id === "rifle") {
      this.roomStats.rangedAttacks += 1;
      const gun = gunGear(this.progress.gunTier);
      const pellets = this.progress.gunTier >= 4 ? 3 : 1;
      for (let i = 0; i < pellets; i++) {
        const spread = pellets === 1 ? 0 : (i - 1) * 0.12;
        this.projectiles.push({
          x: p.x + Math.cos(p.facing) * 22,
          y: p.y + Math.sin(p.facing) * 22,
          vx: Math.cos(p.facing + spread) * 520,
          vy: Math.sin(p.facing + spread) * 520,
          r: 5 + this.progress.gunTier,
          damage: WEAPONS.rifle.damage * this.hitMul() * gearDamageMul(this.progress, "bram"),
          life: gun.reach / 520,
          from: "vex",
          hostile: false,
          kind: "bullet",
          pierce: this.progress.gunTier >= 3,
          hitIds: [],
        });
      }
      this.burst(p.x + Math.cos(p.facing) * 26, p.y + Math.sin(p.facing) * 26, "#ffe7a3", 8);
      this.punch("heavy", Math.cos(p.facing), Math.sin(p.facing));
      this.events.push({ type: "hit", cue: "weapon.rifle", weight: 0.9, dirX: Math.cos(p.facing), dirY: Math.sin(p.facing) });
      this.afterAttack(id, weapon.id);
      return;
    }

    const gearReach = weapon.id === "sword" ? swordGear(this.progress.swordTier).reach : weapon.range;
    const reach = gearReach + (weapon.id === "glaive" && this.boons.has("weapon-glaive") ? 14 : 0);
    let hit = false;
    for (const e of this.enemies) {
      if (!this.inArc(p, e, reach, weapon.arc)) continue;
      const geared = weapon.id === "sword" ? swordGear(this.progress.swordTier).damage : weapon.damage;
      const dmg = (id === "vex" && this.boons.has("vex-edge") ? geared + 3 : geared) * this.hitMul() * (weapon.id === "sword" ? 1 + this.progress.powerRank * 0.18 : 1);
      this.damageEnemy(e, dmg, p);
      if (id === "vex") {
        applyMark(e, this.boons.has("vex-mark") ? 5.5 : 3.8);
        this.addStatus(e, "burn", 1);
        this.events.push({ type: "mark" });
      }
      if (weapon.id === "greathammer") this.chill(e, 1.8);
      if (weapon.id === "halberd" && this.boons.has("weapon-halberd")) applyMark(e, 3.4);
      hit = true;
    }
    if (weapon.id === "glaive" && p.combo === 0) {
      for (const e of this.enemies) {
        if (dist(p, e) < 78 + e.radius) this.damageEnemy(e, 12 * this.hitMul(), p);
      }
      this.float(p.x, p.y - 22, "WHIRLWIND", "#ffb15a");
    }
    if (weapon.id === "twinblades" && p.combo === 0) {
      this.roomStats.rangedAttacks += 1;
      for (let i = -1; i <= 1; i++) {
        const a = p.facing + i * 0.22;
        this.projectiles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * 420,
          vy: Math.sin(a) * 420,
          r: 5,
          damage: 8 * this.hitMul(),
          life: 0.55,
          from: "vex",
          hostile: false,
          kind: "bolt",
        });
      }
    }
    if (weapon.id === "greathammer") {
      this.zones.push({ x: p.x + Math.cos(p.facing) * 28, y: p.y + Math.sin(p.facing) * 28, r: 42, life: 1.6, kind: "chill" });
    }
    this.burst(p.x + Math.cos(p.facing) * 28, p.y + Math.sin(p.facing) * 28, id === "vex" ? "#6cf0ff" : "#f0b35a", hit ? 10 : 5);
    const heavy = (weapon.id === "greathammer" || weapon.id === "sword") && hit;
    this.events.push({
      type: "hit",
      cue: weapon.id === "sword" ? "weapon.sword" : weaponCue(weapon.id),
      weight: heavy ? 1 : 0.4,
      dirX: Math.cos(p.facing),
      dirY: Math.sin(p.facing),
    });
    if (heavy) this.punch("heavy", Math.cos(p.facing), Math.sin(p.facing));
    else if (hit) this.punch("light", Math.cos(p.facing), Math.sin(p.facing));
    this.afterAttack(id, weapon.id);
    if (id === "vex") this.tryBulwark();
  }

  private ability(id: CharId): void {
    const p = this.players[id];
    if (id === "vex") {
      p.abilityCd = this.weapons.vex === "sword" ? 2.8 : this.boons.has("vex-anchor") ? 3.2 : 4.4;
      const reach = 150;
      this.anchor = {
        x: clamp(p.x + Math.cos(p.facing) * reach, ARENA.minX, ARENA.maxX),
        y: clamp(p.y + Math.sin(p.facing) * reach, ARENA.minY, ARENA.maxY),
        life: 6.5,
      };
      this.burst(this.anchor.x, this.anchor.y, "#6cf0ff", 14);
      this.vexSpecial(p);
      this.statusPayoff(p);
    } else if (this.weapons.bram === "rifle") {
      this.gunBlast(p);
    } else {
      this.shatter(p);
      this.statusPayoff(p);
    }
  }

  private gunBlast(p: Player): void {
    p.abilityCd = 3.1;
    const gun = gunGear(this.progress.gunTier);
    for (const spread of [-0.42, -0.21, 0, 0.21, 0.42]) {
      this.projectiles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(p.facing + spread) * 460,
        vy: Math.sin(p.facing + spread) * 460,
        r: 7,
        damage: gun.damage * 0.85 * this.hitMul(),
        life: 0.42,
        from: "vex",
        hostile: false,
        kind: "bullet",
        pierce: true,
        hitIds: [],
      });
    }
    for (const e of this.enemies) {
      if (this.inArc(p, e, 92, 0.85)) {
        this.damageEnemy(e, gun.damage * 0.7 * this.hitMul(), p);
        const n = norm(e.x - p.x, e.y - p.y);
        e.x = clamp(e.x + n.x * 46, ARENA.minX, ARENA.maxX);
        e.y = clamp(e.y + n.y * 46, ARENA.minY, ARENA.maxY);
      }
    }
    this.float(p.x, p.y - 24, "BLAST", "#ffe7a3");
    this.burst(p.x + Math.cos(p.facing) * 36, p.y + Math.sin(p.facing) * 36, "#ffb15a", 22);
    this.punch("shatter", Math.cos(p.facing), Math.sin(p.facing));
    this.events.push({ type: "shatter", cue: "ability.blast", weight: 1, dirX: Math.cos(p.facing), dirY: Math.sin(p.facing) });
  }

  private vexSpecial(p: Player): void {
    const weapon = this.weapons.vex;
    if (weapon === "sword") {
      const sword = swordGear(this.progress.swordTier);
      for (const e of this.enemies) {
        if (this.inArc(p, e, sword.reach + 28, 1.55) || dist(p, e) < 70) {
          this.damageEnemy(e, sword.damage * 1.7 * this.hitMul(), p);
          applyMark(e, 3.4);
          const n = norm(e.x - p.x, e.y - p.y);
          e.x = clamp(e.x + n.x * 52, ARENA.minX, ARENA.maxX);
          e.y = clamp(e.y + n.y * 52, ARENA.minY, ARENA.maxY);
        }
      }
      this.float(p.x, p.y - 24, "CLEAVE", "#9af7ff");
      this.burst(p.x + Math.cos(p.facing) * 34, p.y + Math.sin(p.facing) * 34, "#9af7ff", 22);
      this.punch("shatter", Math.cos(p.facing), Math.sin(p.facing));
      this.events.push({ type: "shatter", cue: "ability.cleave", weight: 1 });
    } else if (weapon === "twinblades") {
      for (const e of this.enemies) {
        if (dist(p, e) < 72 + e.radius) {
          this.damageEnemy(e, 16 * this.hitMul(), p);
          applyMark(e, 3.2);
        }
      }
      this.float(p.x, p.y - 24, "CROSS-REND", "#9af7ff");
      this.burst(p.x, p.y, "#6cf0ff", 16);
    } else if (weapon === "glaive") {
      for (const e of this.enemies) {
        if (this.inArc(p, e, 96, 1.6) || dist(p, e) < 70) this.damageEnemy(e, 20 * this.hitMul(), p);
      }
      this.float(p.x, p.y - 24, "SHOCK-ARC", "#ffb15a");
      this.burst(p.x + Math.cos(p.facing) * 40, p.y + Math.sin(p.facing) * 40, "#ff7a3c", 18);
    } else {
      for (const spread of [-0.38, 0, 0.38]) this.spawnChakram(p, p.facing + spread, 380, 11 * this.hitMul());
      this.float(p.x, p.y - 24, "RICOCHET", "#ff9a4a");
    }
    this.tryBulwark();
  }

  private shatter(p: Player): void {
    p.abilityCd = this.boons.has("bram-slam") ? 2.6 : 3.4;
    const radius = this.boons.has("bram-slam") ? 92 : 74;
    const mul = this.hitMul();
    const markedBefore = new Set(this.enemies.filter((e) => e.marked).map((e) => e.id));
    const result = shatterSlam(p, radius, this.enemies, {
      baseDamage: 14 * mul,
      markedBurst: (this.boons.has("bram-burst") ? 48 : 34) * mul,
      stunSeconds: 1.25,
    });
    if (this.anchor && dist(p, this.anchor) < 160) {
      shatterSlam(this.anchor, radius * 0.85, this.enemies, {
        baseDamage: 10 * mul,
        markedBurst: 22 * mul,
        stunSeconds: 0.8,
      });
      this.burst(this.anchor.x, this.anchor.y, "#ffe7a3", 16);
    }
    if (result.detonatedIds.length) {
      this.events.push({ type: "shatter", cue: "ability.shatter", weight: 1, dirX: Math.cos(p.facing), dirY: Math.sin(p.facing) });
      this.punch("shatter", Math.cos(p.facing), Math.sin(p.facing));
      for (const id of result.detonatedIds) {
        const e = this.enemies.find((x) => x.id === id);
        if (e) {
          this.burst(e.x, e.y, "#ffb15a", 20);
          this.float(e.x, e.y - 18, "SHATTER", "#ffb15a");
        }
      }
    } else {
      this.events.push({ type: "hit" });
      this.trauma = Math.max(this.trauma, 0.42);
      this.shake = 5;
    }
    this.burst(p.x, p.y, "#f0b35a", 16);
    if (this.weapons.bram === "aegis") this.float(p.x, p.y - 26, "SHOCKWAVE", "#ffe7a3");
    for (const e of this.enemies) {
      if (dist(p, e) > radius + e.radius) continue;
      if (e.kind === "ironPhalanx" && e.shielded) {
        e.shielded = false;
        this.float(e.x, e.y - 24, "GUARD BREAK", "#ffe7a3");
      }
      if (e.kind === "cinderWarden" && e.shielded && (e.marked || markedBefore.has(e.id))) {
        e.shielded = false;
        e.vulnerable = Math.max(e.vulnerable, 2.4);
        this.float(e.x, e.y - 28, "CORE OPEN", "#ffb15a");
      }
    }
    if (this.boons.has("hammer-greathammer") && this.weapons.bram === "greathammer") {
      for (let i = 1; i <= 3; i++) {
        const reach = i * (this.evolved.bram ? 46 : 36);
        this.zones.push({
          x: clamp(p.x + Math.cos(p.facing) * reach, ARENA.minX, ARENA.maxX),
          y: clamp(p.y + Math.sin(p.facing) * reach, ARENA.minY, ARENA.maxY),
          r: this.evolved.bram ? 34 : 26,
          life: 1.3,
          kind: "pillar",
        });
      }
      for (const e of this.enemies) {
        if (this.inArc(p, e, 140, 0.7)) this.addStatus(e, "frost", 2);
      }
    }
    if (this.weapons.bram === "greathammer") {
      this.zones.push({ x: p.x, y: p.y, r: radius + 8, life: this.boons.has("weapon-frost") ? 3.4 : 2.4, kind: "fissure" });
      for (const e of this.enemies) {
        if (dist(p, e) < radius + e.radius) this.chill(e, this.boons.has("weapon-frost") ? 3.2 : 2.2);
      }
      this.float(p.x, p.y - 26, "FISSURE", "#9ad8ff");
    }
  }

  private linkPulse(): void {
    const vex = this.players.vex;
    const bram = this.players.bram;
    if (vex.state !== "alive" || bram.state !== "alive") return;
    bram.pulseCd = this.puzzle?.kind === "conduit" ? 0.85 : 3.8;
    this.roomStats.tetherUses += 1;
    const width = this.boons.has("bram-beam") ? 16 : 11;
    const dmg = (this.boons.has("bram-beam") ? 26 : 20) * this.hitMul();
    const segments: [Vec2, Vec2][] = this.anchor
      ? [
          [vex, this.anchor],
          [this.anchor, bram],
        ]
      : [[vex, bram]];
    const hit = new Set<number>();
    for (const [a, b] of segments) {
      const res = applyTetherBeam(a, b, this.enemies, dmg, width);
      for (const id of res.hitIds) hit.add(id);
      this.beamA = a;
      this.beamB = b;
    }
    if (this.anchor) {
      this.beamA = vex;
      this.beamB = bram;
    } else {
      this.beamA = { x: vex.x, y: vex.y };
      this.beamB = { x: bram.x, y: bram.y };
    }
    this.beamTimer = 0.22;
    this.events.push({ type: "beam", cue: "ability.beam" });
    if (this.puzzle?.kind !== "conduit") this.hitstop = Math.max(this.hitstop, 0.03);
    this.punch("light", bram.x - vex.x, bram.y - vex.y);
    if (this.forge.tetherHeal > 0) this.mendPair(this.forge.tetherHeal);
    for (const id of hit) {
      const e = this.enemies.find((x) => x.id === id);
      if (e) this.float(e.x, e.y - 16, "TETHER", "#d7b8ff");
    }
    if (this.weapons.bram === "halberd") {
      const lance = (this.boons.has("weapon-halberd") ? 16 : 10) * this.hitMul();
      for (const [a, b] of segments) {
        const res = applyTetherBeam(a, b, this.enemies, lance, width + 6);
        for (const id of res.hitIds) {
          const e = this.enemies.find((x) => x.id === id);
          if (e) applyMark(e, 2.4);
        }
      }
      this.float((vex.x + bram.x) / 2, (vex.y + bram.y) / 2 - 20, "LANCE", "#e8c27a");
    }
  }

  private hitMul(): number {
    let mul = this.boons.has("risk-glass") ? 1.25 : 1;
    mul *= this.forge.damageDealt;
    mul *= 0.84;
    mul *= 1 + this.mirror.might * 0.06;
    if (this.surge > 0) mul *= 1.18;
    if (this.forge.twinMomentum && this.momentum > 0) mul *= 1 + this.momentum * 0.06;
    return mul;
  }

  private capBossBurst(enemy: Enemy, amount: number): number {
    const boss =
      enemy.kind === "kilnHeart" ||
      enemy.kind === "ossuaryHeart" ||
      enemy.kind === "sovereign" ||
      enemy.kind === "cinderWarden" ||
      enemy.kind === "solis" ||
      enemy.kind === "umbra";
    if (!boss) return amount;
    return Math.min(amount, enemy.maxHp * 0.12);
  }

  private damageEnemy(e: Enemy, amount: number, from: Player): void {
    let dmg = amount;
    if (FEATURES.crits && this.fxRand() < CRIT.chance + (this.keepsakes.vex === "vex-ember" && from.id === "vex" ? 0.08 : 0)) {
      dmg *= CRIT.mul;
      this.float(e.x, e.y - 22, "CRIT", "#ffe08a");
      if (this.keepsakes.vex === "vex-ember") e.burn = Math.max(e.burn, 2);
    }
    if (FEATURES.coopCombo) {
      if (this.lastComboHero && this.lastComboHero !== from.id && this.comboTimer > 0) this.coopCombo += 1;
      else if (this.lastComboHero !== from.id) this.coopCombo = Math.max(1, this.coopCombo);
      this.lastComboHero = from.id;
      this.comboTimer = COMBO.window;
      if (this.coopCombo >= 4) dmg *= 1.12;
    }
    if (this.boss && this.bossCoopNeed && this.bossCoop < 1.2 && this.bossKind(e.kind)) dmg *= 0.28;
    if (FEATURES.bossPass && this.bossKind(e.kind) && (e.recover ?? 0) > 0) dmg *= BOSS.recoverBonus;
    if (e.elite === "warded" && Math.sin(this.time * 1.25) > 0.35) dmg *= 0.35;
    if (this.kilnShield && e.kind === "kilnHeart") dmg *= 0.2;
    if (e.shielded) {
      const ang = Math.atan2(from.y - e.y, from.x - e.x);
      let diff = Math.abs(ang - e.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 0.9) dmg *= e.kind === "ironPhalanx" || e.kind === "cinderWarden" ? 0.12 : 0.25;
    }
    if (e.kind === "solis" && from.id === "bram" && !e.marked) dmg *= 0.28;
    if (e.kind === "umbra" && from.id === "vex") dmg *= 0.28;
    if ((e.kind === "solis" || e.kind === "umbra") && e.phase >= 2) {
      const swap = Math.floor(this.time / 4) % 2 === 1;
      if (!swap && e.kind === "solis" && from.id === "bram" && !e.marked) dmg *= 0.7;
      if (swap && e.kind === "umbra" && from.id === "bram") dmg *= 0.55;
    }
    if (e.brittle > 0 || e.frost >= 3) dmg *= 1.2;
    if (e.vulnerable > 0) dmg *= 1.35;
    if (this.reviveBuff > 0) dmg *= 1.2;
    if (this.hunt && from.id !== this.hunt && e.kind === "sovereign") {
      const behind = Math.abs(Math.atan2(from.y - e.y, from.x - e.x) - e.facing) > 1.6;
      if (behind) {
        this.hunt = null;
        this.float(e.x, e.y - 28, "HUNT BROKEN", "#9af7ff");
      }
    }
    e.hp -= dmg;
    this.noteStrike(from);
    this.floatDamage(e.x, e.y - 12, dmg, from.id, e.hp <= 0);
    if (from.id === "vex") {
      applyMark(e, 3.2);
      if (this.boons.has("status-chain")) e.vulnerable = Math.max(e.vulnerable, 1);
    }
    if (e.hp <= 0 && this.boons.has("status-chain")) this.spreadStacks(e);
    if (from.id === "vex" && e.chilled > 0) this.shatterSpark(e);
    this.burst(e.x, e.y, "#ffd7a1", 5);
    if (e.kind === "sovereign") this.updateSovereignPhase(e);
    if (e.kind === "solis" || e.kind === "umbra") this.updateTwinPhase();
    const n = norm(e.x - from.x, e.y - from.y);
    const knock = this.bossKind(e.kind) ? 8 : 22;
    e.x = clamp(e.x + n.x * knock, ARENA.minX, ARENA.maxX);
    e.y = clamp(e.y + n.y * knock, ARENA.minY, ARENA.maxY);
  }

  private updateSovereignPhase(e: Enemy): void {
    const ratio = e.hp / e.maxHp;
    if (ratio < 0.66 && e.phase === 1) {
      e.phase = 2;
      this.sovereignSplit = true;
      this.spawn("sovereign", e.x - 90, e.y + 30, Math.max(80, e.hp * 0.45), 26).phase = 2;
      e.hp = Math.max(80, e.hp * 0.55);
      this.float(e.x, e.y - 30, "THE CROWN SPLITS", "#f0b35a");
    } else     if (ratio < 0.33 && e.phase === 2) {
      e.phase = 3;
      if (FEATURES.bossPass) this.phaseLock = BOSS.phaseLock;
      if (FEATURES.coopBoss) {
        this.hunt = this.players.vex.state === "alive" ? "vex" : "bram";
        this.float(this.players[this.hunt].x, this.players[this.hunt].y - 36, "HUNTED", "#ff8a6a");
      }
    }
  }

  private updateEnemies(dt: number): void {
    const living = (["vex", "bram"] as CharId[]).map((id) => this.players[id]).filter((p) => p.state === "alive");
    if (!living.length) return;
    this.tokens.releaseDead(this.enemies);
    if (FEATURES.enemySpacing) reserveSlots(this.enemies, this.players);
    if (this.phaseLock > 0) this.phaseLock = Math.max(0, this.phaseLock - dt);
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if ((e.recover ?? 0) > 0) {
        e.recover = Math.max(0, (e.recover ?? 0) - dt);
        continue;
      }
      e.attackCd -= dt * (this.bossKind(e.kind) ? this.forge.bossRate : 1);
      if (e.elite === "frenzied") e.attackCd -= dt * 0.2;
      if (e.stunned > 0) {
        this.tokens.release(e);
        continue;
      }
      const target = living.slice().sort((a, b) => dist(e, a) - dist(e, b))[0]!;
      e.facing = Math.atan2(target.y - e.y, target.x - e.x);
      const d = dist(e, target);
      const originX = e.x;
      const originY = e.y;

      if (e.telegraph > 0) {
        if (!this.winding.has(e.id)) {
          this.winding.add(e.id);
          this.events.push({ type: "cue", cue: telegraphCue(e.kind), weight: 0.35 });
        }
        e.telegraph -= dt;
        if (e.telegraph <= 0) {
          if (this.time - this.lastStrikeAt < 0.22) {
            e.telegraph = 0.02;
            continue;
          }
          this.lastStrikeAt = this.time;
          this.winding.delete(e.id);
          this.events.push({ type: "cue", cue: attackCue(e.kind), weight: 0.7, dirX: Math.cos(e.facing), dirY: Math.sin(e.facing) });
          this.punch("light", Math.cos(e.facing), Math.sin(e.facing));
          if (this.bossKind(e.kind) && FEATURES.bossPass && this.time - this.lastBossHit < BOSS.attackGap) {
            e.telegraph = BOSS.attackGap;
            continue;
          }
          this.resolveEnemyAttack(e, target);
          this.tokens.release(e);
          if (this.bossKind(e.kind) && FEATURES.bossPass) {
            e.recover = e.kind === "cinderWarden" ? BOSS.recoverMin : BOSS.recoverMax;
            this.lastBossHit = this.time;
          }
        }
        this.notePhase(e);
        continue;
      }

      if (this.phaseLock > 0 && this.bossKind(e.kind)) continue;

      if (e.kind === "ashWretch" || e.kind === "shieldedRusher") {
        const spd = ((e.kind === "shieldedRusher" ? 128 : 96) * (e.frost > 0 ? 0.62 : 1)) * (e.elite === "frenzied" ? 1.3 : 1);
        if (FEATURES.enemySpacing) steerToSlot(e, target, spd, dt, false);
        else {
          const n = norm(target.x - e.x, target.y - e.y);
          e.x += n.x * spd * dt;
          e.y += n.y * spd * dt;
        }
        if (d < (FEATURES.enemySpacing ? 82 : 34) && e.attackCd <= 0) {
          e.telegraph = e.elite === "frenzied" ? 0.5 : 0.52;
          e.attackCd = 1.15;
        }
      } else if (e.kind === "kilnSpitter") {
        if (d < 210) {
          const n = norm(e.x - target.x, e.y - target.y);
          e.x += n.x * 70 * dt;
          e.y += n.y * 70 * dt;
        } else if (d > 280) {
          const n = norm(target.x - e.x, target.y - e.y);
          e.x += n.x * 70 * dt;
          e.y += n.y * 70 * dt;
        }
        if (e.attackCd <= 0) {
          e.telegraph = 0.55;
          e.attackCd = 1.6;
        }
      } else if (e.kind === "mortarSplitter") {
        const n = norm(target.x - e.x, target.y - e.y);
        e.x += n.x * 60 * dt;
        e.y += n.y * 60 * dt;
        if (e.attackCd <= 0) {
          e.telegraph = MORTAR.splitterTelegraph;
          e.attackCd = MORTAR.splitterCooldown;
        }
      } else if (e.kind === "riftStalker") {
        const mid = {
          x: (this.players.vex.x + this.players.bram.x) / 2,
          y: (this.players.vex.y + this.players.bram.y) / 2,
        };
        const n = norm(mid.x - e.x, mid.y - e.y);
        e.x += n.x * 150 * dt;
        e.y += n.y * 150 * dt;
        if (e.attackCd <= 0 && dist(e, mid) < 70) {
          e.telegraph = 0.52;
          e.attackCd = 1.4;
        }
      } else if (e.kind === "kilnHeart") {
        e.phase = e.hp / e.maxHp < 0.5 ? 2 : 1;
        const n = norm(target.x - e.x, target.y - e.y);
        const spd = e.phase === 2 ? 62 : 42;
        e.x += n.x * spd * dt;
        e.y += n.y * spd * dt;
        if (e.attackCd <= 0) {
          e.pattern = (e.pattern + 1) % 3;
          e.telegraph = e.pattern === 1 ? 0.54 : 0.66;
          e.attackCd = e.phase === 2 ? 1.25 : 1.7;
        }
      } else if (e.kind === "ossuaryHeart") {
        e.phase = e.hp / e.maxHp < 0.5 ? 2 : 1;
        e.shielded = e.phase === 2 && Math.sin(this.time * 2.4) > 0.35;
        if (d < 200) {
          const n = norm(e.x - target.x, e.y - target.y);
          e.x += n.x * 78 * dt;
          e.y += n.y * 78 * dt;
        } else if (d > 300) {
          const n = norm(target.x - e.x, target.y - e.y);
          e.x += n.x * 64 * dt;
          e.y += n.y * 64 * dt;
        }
        if (e.attackCd <= 0) {
          e.pattern = (e.pattern + 1) % 3;
          e.telegraph = e.pattern === 2 ? 0.54 : 0.62;
          e.attackCd = e.phase === 2 ? 1.35 : 1.85;
        }
      } else if (e.kind === "sovereign") {
        const n = norm(target.x - e.x, target.y - e.y);
        e.x += n.x * (e.phase === 3 ? 80 : 50) * dt;
        e.y += n.y * (e.phase === 3 ? 80 : 50) * dt;
        if (e.attackCd <= 0) {
          e.telegraph = e.phase === 2 ? 0.55 : 0.7;
          e.attackCd = e.phase === 3 ? 1.15 : 1.7;
        }
      } else if (e.kind === "ironPhalanx") {
        if (FEATURES.enemySpacing) steerToSlot(e, target, 78, dt, false);
        else {
          const n = norm(target.x - e.x, target.y - e.y);
          e.x += n.x * 78 * dt;
          e.y += n.y * 78 * dt;
        }
        if (d < (FEATURES.enemySpacing ? 84 : 42) && e.attackCd <= 0) {
          e.telegraph = 0.54;
          e.attackCd = 1.35;
        }
      } else if (e.kind === "hexWeaver") {
        if (d < 96 && e.attackCd <= 0) {
          const away = norm(e.x - target.x, e.y - target.y);
          e.x = clamp(e.x + away.x * 170, ARENA.minX, ARENA.maxX);
          e.y = clamp(e.y + away.y * 170, ARENA.minY, ARENA.maxY);
          e.attackCd = 1.5;
          e.telegraph = 0.55;
          this.burst(e.x, e.y, "#c9a0ff", 12);
          this.float(e.x, e.y - 20, "BLINK", "#d7b8ff");
        } else if (d > 240) {
          const n = norm(target.x - e.x, target.y - e.y);
          e.x += n.x * 64 * dt;
          e.y += n.y * 64 * dt;
        }
        if (e.attackCd <= 0.2 && e.telegraph <= 0) {
          e.telegraph = 0.7;
          e.attackCd = 2.1;
        }
      } else if (e.kind === "cinderMortar") {
        if (d < 180) {
          const n = norm(e.x - target.x, e.y - target.y);
          e.x += n.x * 28 * dt;
          e.y += n.y * 28 * dt;
        }
        if (e.attackCd <= 0) {
          e.telegraph = Math.max(0.55, MORTAR.groundTelegraph);
          e.attackCd = MORTAR.cinderCooldown;
        }
      } else if (e.kind === "chainBinder") {
        const n = norm(target.x - e.x, target.y - e.y);
        if (d > 150) {
          e.x += n.x * 70 * dt;
          e.y += n.y * 70 * dt;
        }
        if (e.attackCd <= 0 && !this.chainBind) {
          e.telegraph = 0.5;
          e.attackCd = 2.4;
        }
      } else if (e.kind === "cinderWarden") {
        const n = norm(target.x - e.x, target.y - e.y);
        e.x += n.x * 46 * dt;
        e.y += n.y * 46 * dt;
        if (e.attackCd <= 0) {
          e.pattern = (e.pattern + 1) % 2;
          e.telegraph = 0.58;
          e.attackCd = 1.55;
        }
      } else if (e.kind === "solis" || e.kind === "umbra") {
        const n = norm(target.x - e.x, target.y - e.y);
        const spd = e.kind === "solis" ? 92 : 58;
        e.x += n.x * spd * dt;
        e.y += n.y * spd * dt;
        if (e.attackCd <= 0) {
          e.telegraph = e.kind === "solis" ? 0.52 : 0.58;
          e.attackCd = e.phase >= 2 ? 1.2 : 1.65;
        }
      }

      if (e.telegraph > 0 && FEATURES.attackTokens && !this.bossKind(e.kind)) {
        const behind = Math.abs(Math.atan2(e.y - target.y, e.x - target.x) - target.facing) > 1.8;
        const mortarBusy = (e.kind === "mortarSplitter" || e.kind === "cinderMortar")
          && this.enemies.some((other) => other.id !== e.id && (other.kind === "mortarSplitter" || other.kind === "cinderMortar") && other.telegraph > 0);
        if (mortarBusy || !this.tokens.claim(this.floor, target.id, e, behind)) {
          e.telegraph = 0;
          e.attackCd = 0.22;
        }
      }
      if (FEATURES.enemySpacing && !this.bossKind(e.kind) && e.kind !== "ashWretch" && e.kind !== "shieldedRusher" && e.attackCd > 0) {
        const ranged = e.kind === "kilnSpitter" || e.kind === "cinderMortar" || e.kind === "mortarSplitter" || e.kind === "hexWeaver";
        steerToSlot(e, target, 36, dt, ranged);
      }
      if (e.elite === "molten") this.zones.push({ x: e.x, y: e.y, r: 18, life: 0.35, kind: "trail" });

      const pace = this.forge.foeSpeed * difficultyMul(this.floor, this.room, this.progress.level).speed;
      if (pace !== 1) {
        e.x = originX + (e.x - originX) * pace;
        e.y = originY + (e.y - originY) * pace;
      }
      e.x = clamp(e.x, ARENA.minX, ARENA.maxX);
      e.y = clamp(e.y, ARENA.minY, ARENA.maxY);
      this.resolvePillars(e);
      this.notePhase(e);

      if (d < e.radius + target.radius + 2 && e.kind !== "kilnSpitter" && e.kind !== "ossuaryHeart" && e.kind !== "hexWeaver" && e.kind !== "cinderMortar" && e.kind !== "chainBinder") {
        this.hurtPlayer(target, ((e.kind === "kilnHeart" ? 12 : 6) + this.floor) * difficultyMul(this.floor, this.room, this.progress.level).damage, e.kind);
        if (e.elite === "vampiric") e.hp = Math.min(e.maxHp, e.hp + 6);
      }
    }
    if (FEATURES.enemySpacing) separateEnemies(this.enemies);
  }

  private fireBolt(x: number, y: number, angle: number, speed: number, damage: number, radius = 7): void {
    this.projectiles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: radius,
      damage,
      life: 2.2,
      from: "enemy",
      hostile: true,
    });
  }

  private resolveEnemyAttack(e: Enemy, target: Player): void {
    if (e.kind === "kilnHeart") {
      if (e.pattern === 0) {
        const spots = [
          { x: target.x, y: target.y },
          { x: target.x + 70, y: target.y - 40 },
          { x: target.x - 64, y: target.y + 48 },
        ];
        for (const s of spots) {
          this.hazards.push({
            x: clamp(s.x, ARENA.minX, ARENA.maxX),
            y: clamp(s.y, ARENA.minY, ARENA.maxY),
            r: e.phase === 2 ? 62 : 50,
            telegraph: 0.72,
            active: 0,
            damage: 15 + this.floor * 2,
          });
        }
        if (e.phase === 2) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            this.hazards.push({
              x: clamp(e.x + Math.cos(a) * 110, ARENA.minX, ARENA.maxX),
              y: clamp(e.y + Math.sin(a) * 110, ARENA.minY, ARENA.maxY),
              r: 36,
              telegraph: 0.9,
              active: 0,
              damage: 12 + this.floor,
            });
          }
        }
      } else if (e.pattern === 1) {
        const n = norm(target.x - e.x, target.y - e.y);
        e.x = clamp(e.x + n.x * 150, ARENA.minX, ARENA.maxX);
        e.y = clamp(e.y + n.y * 150, ARENA.minY, ARENA.maxY);
        this.burst(e.x, e.y, "#ff7a3c", 16);
        this.trauma = Math.max(this.trauma, 0.58);
        this.shake = Math.max(this.shake, 7);
        if (dist(e, target) < e.radius + target.radius + 18) this.hurtPlayer(target, 16 + this.floor, e.kind);
      } else {
        const base = Math.atan2(target.y - e.y, target.x - e.x);
        const count = e.phase === 2 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const a = base + (i - (count - 1) / 2) * 0.18;
          this.fireBolt(e.x, e.y, a, 250, 11 + this.floor, 8);
        }
      }
      return;
    }
    if (e.kind === "ossuaryHeart") {
      if (e.pattern === 0) {
        const base = Math.atan2(target.y - e.y, target.x - e.x);
        const count = e.phase === 2 ? 9 : 7;
        for (let i = 0; i < count; i++) {
          const a = base + (i - (count - 1) / 2) * 0.16;
          this.fireBolt(e.x, e.y, a, 230, 10 + this.floor, 6);
        }
      } else if (e.pattern === 1) {
        const cx = (this.players.vex.x + this.players.bram.x) / 2;
        const cy = (this.players.vex.y + this.players.bram.y) / 2;
        for (let i = 0; i < 3; i++) {
          const a = this.time * 0.7 + (i / 3) * Math.PI * 2;
          this.hazards.push({
            x: clamp(cx + Math.cos(a) * 78, ARENA.minX, ARENA.maxX),
            y: clamp(cy + Math.sin(a) * 78, ARENA.minY, ARENA.maxY),
            r: 46,
            telegraph: 0.95,
            active: 0,
            damage: 14 + this.floor * 2,
          });
        }
      } else {
        const corners = [
          { x: 280, y: 200 },
          { x: 1000, y: 200 },
          { x: 300, y: 520 },
          { x: 980, y: 520 },
        ];
        const dest = corners[Math.floor(this.time * 3) % corners.length]!;
        this.burst(e.x, e.y, "#7ad7ff", 14);
        e.x = dest.x;
        e.y = dest.y;
        this.burst(e.x, e.y, "#e8fbff", 18);
        const base = Math.atan2(target.y - e.y, target.x - e.x);
        for (const spread of [-0.28, 0, 0.28]) this.fireBolt(e.x, e.y, base + spread, 270, 12 + this.floor, 6);
      }
      return;
    }
    if (e.kind === "kilnSpitter" || (e.kind === "sovereign" && e.phase !== 2)) {
      const n = norm(target.x - e.x, target.y - e.y);
      this.projectiles.push({
        x: e.x,
        y: e.y,
        vx: n.x * 260,
        vy: n.y * 260,
        r: 7,
        damage: 7 + this.floor,
        life: 2.2,
        from: "enemy",
        hostile: true,
      });
      if (e.kind === "sovereign") {
        for (const spread of [-0.35, 0.35]) {
          const a = Math.atan2(n.y, n.x) + spread;
          this.projectiles.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 240,
            vy: Math.sin(a) * 240,
            r: 7,
            damage: 10 + this.floor,
            life: 2.2,
            from: "enemy",
            hostile: true,
          });
        }
      }
    } else if (e.kind === "mortarSplitter" || (e.kind === "sovereign" && e.phase === 2)) {
      const cx = (this.players.vex.x + this.players.bram.x) / 2;
      const cy = (this.players.vex.y + this.players.bram.y) / 2;
      this.hazards.push({
        x: cx,
        y: cy,
        r: 58,
        telegraph: Math.max(MORTAR.groundTelegraph, 0.85),
        active: 0,
        damage: (MORTAR.splitterDamage + this.floor) * difficultyMul(this.floor, this.room, this.progress.level).damage,
      });
    } else if (e.kind === "riftStalker") {
      this.beamTimer = 0;
      this.anchor = null;
      for (const p of [this.players.vex, this.players.bram]) {
        if (p.state === "alive" && dist(e, p) < 80) this.hurtPlayer(p, 12, e.kind);
      }
      this.burst(e.x, e.y, "#c9a0ff", 12);
    } else if (e.kind === "hexWeaver") {
      this.hazards.push({
        x: clamp(target.x, ARENA.minX, ARENA.maxX),
        y: clamp(target.y, ARENA.minY, ARENA.maxY),
        r: 54,
        telegraph: 0.95,
        active: 0,
        damage: 13 + this.floor,
      });
      this.float(target.x, target.y - 18, "HEX", "#d7b8ff");
    } else if (e.kind === "cinderMortar") {
      const n = norm(target.x - e.x, target.y - e.y);
      this.projectiles.push({
        x: e.x,
        y: e.y,
        vx: n.x * 210,
        vy: n.y * 210,
        r: 9,
        damage: (MORTAR.cinderDamage + this.floor) * difficultyMul(this.floor, this.room, this.progress.level).damage,
        life: 1.05,
        from: "enemy",
        hostile: true,
        kind: "mortar",
      });
      this.hazards.push({
        x: clamp(target.x, ARENA.minX, ARENA.maxX),
        y: clamp(target.y, ARENA.minY, ARENA.maxY),
        r: 48,
        telegraph: Math.max(1.0, MORTAR.groundTelegraph),
        active: 0,
        damage: (MORTAR.cinderDamage + this.floor) * difficultyMul(this.floor, this.room, this.progress.level).damage,
      });
    } else if (e.kind === "chainBinder") {
      this.chainBind = { enemyId: e.id, hero: target.id, life: 3.6 };
      this.float(target.x, target.y - 22, "CHAINED", "#c9a0ff");
      this.burst(target.x, target.y, "#b48cff", 10);
    } else if (e.kind === "cinderWarden") {
      if (e.pattern === 0) {
        const base = Math.atan2(target.y - e.y, target.x - e.x);
        for (const spread of [-0.7, 0, 0.7]) {
          this.hazards.push({
            x: clamp(e.x + Math.cos(base + spread) * 90, ARENA.minX, ARENA.maxX),
            y: clamp(e.y + Math.sin(base + spread) * 90, ARENA.minY, ARENA.maxY),
            r: 46,
            telegraph: 0.55,
            active: 0,
            damage: 15 + this.floor,
          });
        }
      } else {
        this.hazards.push({
          x: clamp(target.x, ARENA.minX, ARENA.maxX),
          y: clamp(target.y, ARENA.minY, ARENA.maxY),
          r: 58,
          telegraph: 0.8,
          active: 0,
          damage: 14 + this.floor,
        });
      }
    } else if (e.kind === "solis") {
      const n = norm(target.x - e.x, target.y - e.y);
      e.x = clamp(e.x + n.x * 120, ARENA.minX, ARENA.maxX);
      e.y = clamp(e.y + n.y * 120, ARENA.minY, ARENA.maxY);
      if (dist(e, target) < 48) this.hurtPlayer(target, 13 + this.floor, e.kind);
      this.burst(e.x, e.y, "#ffb15a", 12);
    } else if (e.kind === "umbra") {
      this.hazards.push({
        x: clamp(target.x, ARENA.minX, ARENA.maxX),
        y: clamp(target.y, ARENA.minY, ARENA.maxY),
        r: 50,
        telegraph: 0.7,
        active: 0,
        damage: 14 + this.floor,
      });
    } else if (e.kind === "ironPhalanx") {
      if (dist(e, target) < 50) this.hurtPlayer(target, 13 + this.floor, e.kind);
    } else {
      if (dist(e, target) < 46) this.hurtPlayer(target, 12 + this.floor, e.kind);
    }
  }

  private updateProjectiles(dt: number): void {
    const vex = this.players.vex;
    for (const pr of this.projectiles) {
      if (pr.kind === "chakram" && pr.returning) {
        const n = norm(vex.x - pr.x, vex.y - pr.y);
        pr.vx = n.x * 420;
        pr.vy = n.y * 420;
        if (dist(pr, vex) < 22) pr.life = 0;
      } else if (pr.kind === "chakram" && pr.life < 1.02) {
        if (!pr.returning && this.boons.has("hammer-chakrams") && !pr.splitDone) {
          pr.splitDone = true;
          const base = Math.atan2(pr.vy, pr.vx);
          for (const spread of [-0.45, 0.45]) {
            this.projectiles.push({
              ...pr,
              vx: Math.cos(base + spread) * 300,
              vy: Math.sin(base + spread) * 300,
              life: 0.9,
              returning: true,
              splitDone: true,
              hitIds: [],
            });
          }
        }
        pr.returning = true;
        pr.hitIds = [];
      }
      if (pr.homing && !pr.hostile) {
        const target = this.enemies.filter((e) => e.hp > 0).sort((a, b) => dist(pr, a) - dist(pr, b))[0];
        if (target) {
          const n = norm(target.x - pr.x, target.y - pr.y);
          pr.vx = pr.vx * 0.82 + n.x * 420 * 0.18;
          pr.vy = pr.vy * 0.82 + n.y * 420 * 0.18;
        }
      }
      if (pr.bounce && !pr.hostile) {
        if (pr.x < 80) {
          pr.x = 80;
          pr.vx = Math.abs(pr.vx);
        } else if (pr.x > 1200) {
          pr.x = 1200;
          pr.vx = -Math.abs(pr.vx);
        }
        if (pr.y < 100) {
          pr.y = 100;
          pr.vy = Math.abs(pr.vy);
        } else if (pr.y > 630) {
          pr.y = 630;
          pr.vy = -Math.abs(pr.vy);
        }
        for (const pil of this.pillars) {
          if (dist(pr, pil) < pil.r + pr.r) {
            const n = norm(pr.x - pil.x, pr.y - pil.y);
            pr.x = pil.x + n.x * (pil.r + pr.r + 1);
            pr.y = pil.y + n.y * (pil.r + pr.r + 1);
            const dot = pr.vx * n.x + pr.vy * n.y;
            pr.vx -= 2 * dot * n.x;
            pr.vy -= 2 * dot * n.y;
          }
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.hostile) {
        const bram = this.players.bram;
        if (bram.state === "alive" && bram.shieldUp && this.weapons.bram === "aegis" && dist(pr, bram) < (pr.kind === "mortar" ? 92 : 78)) {
          pr.hostile = false;
          pr.from = "parry";
          const n = norm(pr.x - bram.x, pr.y - bram.y);
          pr.vx = n.x * 280;
          pr.vy = n.y * 280;
          pr.damage = 16 * this.hitMul();
          this.events.push({ type: "parry" });
          this.float(bram.x, bram.y - 22, "WARD DOME", "#ffe7a3");
          continue;
        }
        for (const id of ["vex", "bram"] as CharId[]) {
          const p = this.players[id];
          if (p.state !== "alive") continue;
          if (dist(pr, p) < pr.r + p.radius) {
            if (id === "bram" && p.shieldUp) {
              const ang = Math.atan2(pr.y - p.y, pr.x - p.x);
              let diff = Math.abs(ang - p.facing);
              if (diff > Math.PI) diff = Math.PI * 2 - diff;
              if (diff < 1.15 || this.weapons.bram !== "aegis") {
                if (p.parryWindow > 0 || this.boons.has("bram-parry")) {
                  pr.hostile = false;
                  pr.from = "parry";
                  pr.vx *= -1.15;
                  pr.vy *= -1.15;
                  pr.damage = 18 * this.hitMul();
                  this.events.push({ type: "parry" });
                  this.float(p.x, p.y - 22, "PARRY", "#ffe7a3");
                } else {
                  pr.life = 0;
                  this.burst(pr.x, pr.y, "#f0b35a", 6);
                }
                continue;
              }
            }
            this.hurtPlayer(p, pr.damage, "kilnSpitter");
            pr.life = 0;
          }
        }
      } else {
        for (const e of this.enemies) {
          if (pr.hitIds?.includes(e.id)) continue;
          if (dist(pr, e) < pr.r + e.radius) {
            this.damageEnemy(e, pr.damage, pr.kind === "bullet" ? this.players.bram : this.players.vex);
            if (pr.from === "vex") applyMark(e, 3.2);
            if (pr.split && !pr.splitDone) {
              pr.splitDone = true;
              const base = Math.atan2(pr.vy, pr.vx);
              const speed = Math.hypot(pr.vx, pr.vy) || 360;
              for (const spread of [-0.42, 0.42]) {
                this.projectiles.push({
                  ...pr,
                  vx: Math.cos(base + spread) * speed,
                  vy: Math.sin(base + spread) * speed,
                  life: Math.max(0.35, pr.life),
                  splitDone: true,
                  hitIds: [e.id],
                });
              }
            }
            if (pr.pierce || pr.kind === "chakram") {
              pr.hitIds = [...(pr.hitIds ?? []), e.id];
            } else pr.life = 0;
          }
        }
      }
    }
    for (const p of this.projectiles) {
      if (p.kind === "mortar" && p.life <= 0 && p.hostile) {
        this.hazards.push({ x: p.x, y: p.y, r: 46, telegraph: MORTAR.landTelegraph, active: 0, damage: p.damage });
      }
    }
    this.projectiles = this.projectiles.filter(
      (p) => p.life > 0 && (p.bounce || p.kind === "chakram" || (p.x > 20 && p.x < 1260 && p.y > 40 && p.y < 700)),
    );
  }

  private updateHazards(dt: number): void {
    for (const h of this.hazards) {
      if (h.telegraph > 0) {
        h.telegraph -= dt;
        if (h.telegraph <= 0) {
          h.active = 0.28;
          this.events.push({ type: "boom" });
          this.trauma = Math.max(this.trauma, 0.66);
          this.shake = 8;
          for (const p of [this.players.vex, this.players.bram]) {
            if (p.state === "alive" && dist(p, h) < h.r + p.radius) this.hurtPlayer(p, h.damage, "hazard");
          }
        }
      } else if (h.active > 0) h.active -= dt;
    }
    this.hazards = this.hazards.filter((h) => h.telegraph > 0 || h.active > 0);
  }

  hurtPlayer(p: Player, amount: number, killer: EnemyKind | "hazard" | "bleed"): void {
    if (p.state !== "alive" || p.iframe > 0) return;
    if (p.id === "bram" && p.shieldUp && this.weapons.bram === "greathammer") {
      amount *= 0.45;
      this.frostNova(p);
    }
    const taken = amount * this.forge.damageTaken * (1 - this.godResist) * 0.92;
    p.hp -= taken;
    if (this.showDamageNumbers) this.float(p.x, p.y - 16, `${Math.round(taken)}`, "#ff6b6b");
    p.hurtFlash = 0.18;
    p.iframe = 0.35;
    this.events.push({ type: "hurt", cue: "ability.hurt" });
    this.punch("light", p.x - 640, p.y - 360);
    this.lastKiller = killer;
    if (p.hp <= 0) {
      p.hp = 0;
      this.syncRevivePlayers();
      downPlayer(this.revive, p.id);
      this.events.push({ type: "down" });
      this.float(p.x, p.y - 24, "SOUL BLEED", "#ff6b8a");
    }
  }

  private resolvePillars(body: { x: number; y: number; radius?: number; r?: number }): void {
    const radius = body.radius ?? body.r ?? 16;
    for (const pil of this.pillars) {
      const dx = body.x - pil.x;
      const dy = body.y - pil.y;
      const d = Math.hypot(dx, dy);
      const min = radius + pil.r;
      if (d > 0 && d < min) {
        body.x = pil.x + (dx / d) * min;
        body.y = pil.y + (dy / d) * min;
      }
    }
  }

  private separatePlayers(): void {
    const a = this.players.vex;
    const b = this.players.bram;
    if (a.state !== "alive" || b.state !== "alive") return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.radius + b.radius - 4;
    if (d > 0 && d < min) {
      const push = (min - d) / 2;
      a.x -= (dx / d) * push;
      a.y -= (dy / d) * push;
      b.x += (dx / d) * push;
      b.y += (dy / d) * push;
    }
  }

  private inArc(p: Player, e: Enemy, range: number, arc: number): boolean {
    const d = dist(p, e);
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = Math.abs(ang - p.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    return d < range + e.radius && diff < arc;
  }

  private spawnChakram(p: Player, angle: number, speed: number, damage: number): void {
    this.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 8,
      damage,
      life: this.evolved.vex ? 1.8 : 1.35,
      from: "vex",
      hostile: false,
      kind: "chakram",
      returning: false,
      pierce: true,
      hitIds: [],
      homing: this.boons.has("mod-homing"),
      bounce: this.boons.has("mod-bounce"),
      split: this.boons.has("mod-split"),
    });
  }

  private afterAttack(id: CharId, weapon: WeaponId): void {
    const p = this.players[id];
    const evo = this.evolved[id] ? 1.28 : 1;
    if (evo > 1) {
      for (const e of this.enemies) {
        if (dist(p, e) < 70 + e.radius) e.hp -= 4 * evo;
      }
    }
    if (weapon === "twinblades" && this.evolved.vex) {
      this.zones.push({ x: p.x, y: p.y, r: 64, life: 0.7, kind: "orbit" });
      for (const e of this.enemies) {
        if (dist(p, e) < 64 + e.radius) this.damageEnemy(e, 6 * this.hitMul(), p);
      }
    }
    if (weapon === "twinblades" && p.combo === 0 && this.boons.has("hammer-twinblades")) {
      for (const spread of [-0.12, 0.12]) this.spawnShot(p, p.facing + spread, 460, 9, "spectral");
      for (const e of this.enemies) {
        if (this.inArc(p, e, 130, 0.5)) this.damageEnemy(e, 8 * this.hitMul(), p);
      }
      this.float(p.x, p.y - 20, "PHANTOM", "#d7b8ff");
    }
    if (weapon === "glaive" && (this.boons.has("hammer-glaive") || this.evolved.vex)) {
      const r = this.evolved.vex ? 78 : 58;
      this.zones.push({ x: p.x, y: p.y, r, life: 1.1, kind: "orbit" });
      for (const e of this.enemies) {
        if (dist(p, e) < r + e.radius) this.damageEnemy(e, (this.evolved.vex ? 8 : 5) * this.hitMul(), p);
      }
    }
    if (weapon === "aegis" && this.boons.has("hammer-aegis")) {
      const chain = this.enemies.filter((e) => e.hp > 0).sort((a, b) => dist(p, a) - dist(p, b)).slice(0, this.evolved.bram ? 4 : 3);
      for (const e of chain) this.damageEnemy(e, (this.evolved.bram ? 14 : 10) * this.hitMul(), p);
      this.float(p.x, p.y - 20, "RICOCHET", "#ffe7a3");
    }
    if (weapon === "halberd" && this.boons.has("hammer-halberd")) {
      const reach = this.evolved.bram ? 150 : 120;
      for (const e of this.enemies) {
        if (!this.inArc(p, e, reach, 0.38)) continue;
        this.damageEnemy(e, 8 * this.hitMul(), p);
        const n = norm(p.x - e.x, p.y - e.y);
        e.x = clamp(e.x + n.x * 28, ARENA.minX, ARENA.maxX);
        e.y = clamp(e.y + n.y * 28, ARENA.minY, ARENA.maxY);
      }
      this.float(p.x, p.y - 20, "SKEWER", "#e8c27a");
    }
    if (this.boons.has("mod-split") && id === "vex") {
      for (const spread of [-0.34, 0.34]) this.spawnShot(p, p.facing + spread, 400, 7, "bolt");
    }
    for (const pr of this.projectiles) {
      if (pr.from !== "vex" && pr.from !== "parry") continue;
      pr.homing = pr.homing || this.boons.has("mod-homing");
      pr.bounce = pr.bounce || this.boons.has("mod-bounce");
      pr.split = pr.split || this.boons.has("mod-split");
    }
    if (this.boons.has("mod-trail")) {
      this.zones.push({ x: p.x, y: p.y, r: 28, life: 0.8, kind: "trail" });
    }
  }

  private spawnShot(p: Player, angle: number, speed: number, damage: number, kind: "bolt" | "spectral"): void {
    this.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 5,
      damage: damage * this.hitMul(),
      life: 1.15,
      from: "vex",
      hostile: false,
      kind,
      homing: this.boons.has("mod-homing"),
      bounce: this.boons.has("mod-bounce"),
      split: this.boons.has("mod-split"),
    });
  }

  private statusPayoff(p: Player): void {
    let popped = false;
    for (const e of this.enemies) {
      if (dist(p, e) > 110 + e.radius) continue;
      if (this.boons.has("status-catalyst")) {
        e.burn *= 2;
        e.frost *= 2;
      }
      if (this.boons.has("status-detonate") && (e.burn > 0 || e.frost > 0)) {
        const burst = this.capBossBurst(e, (e.burn + e.frost) * 8 * this.hitMul());
        e.hp -= burst;
        e.burn = 0;
        e.frost = 0;
        popped = true;
        this.burst(e.x, e.y, "#ffb15a", 22);
        this.zones.push({ x: e.x, y: e.y, r: 54, life: 0.55, kind: "vortex" });
      }
    }
    if (popped) {
      this.float(p.x - 70, p.y - 86, "DETONATE", "#ffb15a");
      this.events.push({ type: "shatter", cue: "ability.detonate", weight: 1 });
      this.punch("shatter", Math.cos(p.facing), Math.sin(p.facing));
    }
  }

  private spreadStacks(dead: Enemy): void {
    for (const e of this.enemies) {
      if (e === dead || e.hp <= 0) continue;
      if (dist(dead, e) < 90) {
        this.addStatus(e, "burn", 2);
        applyMark(e, 2.2);
      }
    }
  }

  private tickModifiers(dt: number): void {
    if (this.boons.has("mod-orbit")) {
      for (const id of ["vex", "bram"] as CharId[]) {
        const p = this.players[id];
        if (p.state !== "alive") continue;
        for (const e of this.enemies) {
          if (dist(p, e) < 36 + e.radius) e.hp -= 18 * dt;
        }
      }
    }
    for (const z of this.zones) {
      if (z.kind !== "trail" && z.kind !== "orbit" && z.kind !== "pillar") continue;
      for (const e of this.enemies) {
        if (dist(z, e) < z.r + e.radius) {
          e.hp -= (z.kind === "pillar" ? 16 : 10) * dt;
          if (z.kind === "pillar") this.addStatus(e, "frost", 1);
        }
      }
    }
  }

  private beginVexDash(): void {
    this.vexDashWeapon = this.weapons.vex;
    const p = this.players.vex;
    if (this.weapons.vex === "twinblades") {
      for (const e of this.enemies) {
        if (dist(p, e) < 78 + e.radius) {
          this.damageEnemy(e, 12 * this.hitMul(), p);
          applyMark(e, 2.4);
        }
      }
      this.float(p.x, p.y - 20, "DASH-CUT", "#9af7ff");
    } else if (this.weapons.vex === "chakrams") {
      let any = false;
      for (const pr of this.projectiles) {
        if (pr.kind === "chakram") {
          pr.returning = true;
          any = true;
        }
      }
      if (any) {
        for (const e of this.enemies) {
          if (dist(p, e) < 64 + e.radius) this.damageEnemy(e, 14 * this.hitMul(), p);
        }
      }
      this.float(p.x, p.y - 20, "RECALL", "#ff9a4a");
    }
  }

  private finishVexDash(): void {
    const weapon = this.vexDashWeapon;
    this.vexDashWeapon = null;
    if (weapon !== "glaive") return;
    const p = this.players.vex;
    for (const e of this.enemies) {
      if (dist(p, e) < 86 + e.radius) this.damageEnemy(e, 16 * this.hitMul(), p);
    }
    this.float(p.x, p.y - 22, "FIRE RING", "#ffb15a");
    this.burst(p.x, p.y, "#ff7a3c", 16);
  }

  private onGuardRaise(): void {
    const p = this.players.bram;
    this.events.push({ type: "cue", cue: "ability.guard" });
    if (this.forge.seismicGuard) {
      for (const e of this.enemies) {
        if (dist(p, e) < 78 + e.radius) this.damageEnemy(e, 9 * this.hitMul(), p);
      }
      this.events.push({ type: "cue", cue: "ability.seismic", weight: 0.9 });
      this.punch("heavy", 0, 1);
      this.float(p.x, p.y - 26, "SEISMIC", "#f0b35a");
    }
    if (this.weapons.bram !== "halberd") return;
    for (const e of this.enemies) {
      if (!this.inArc(p, e, 78, 1.3) && dist(p, e) > 70) continue;
      const n = norm(e.x - p.x, e.y - p.y);
      e.x = clamp(e.x + n.x * 36, ARENA.minX, ARENA.maxX);
      e.y = clamp(e.y + n.y * 36, ARENA.minY, ARENA.maxY);
      applyMark(e, 3.6);
      this.damageEnemy(e, 8 * this.hitMul(), p);
    }
    this.float(p.x, p.y - 22, "WARD SWEEP", "#e8c27a");
  }

  private frostNova(p: Player): void {
    for (const e of this.enemies) {
      if (dist(p, e) < 90 + e.radius) this.chill(e, 1.8);
    }
    this.float(p.x, p.y - 22, "FROST NOVA", "#9ad8ff");
  }

  private chill(e: Enemy, seconds: number): void {
    e.chilled = Math.max(e.chilled, seconds);
    e.brittle = Math.max(e.brittle, seconds);
  }

  private shatterSpark(e: Enemy): void {
    if (this.weapons.bram !== "greathammer" && e.chilled <= 0) return;
    if (e.chilled <= 0) return;
    const bonus = (this.boons.has("duo-spark") ? 28 : 18) * this.hitMul();
    e.hp -= bonus;
    e.chilled = 0;
    this.float(e.x, e.y - 28, "SHATTER-SPARK", "#ffd27a");
    this.burst(e.x, e.y, "#ffb15a", 18);
    this.events.push({ type: "shatter", cue: "ability.shatterSpark", weight: 1 });
    this.punch("shatter", e.x - this.players.vex.x, e.y - this.players.vex.y);
  }

  private tryBulwark(): void {
    const vex = this.players.vex;
    const bram = this.players.bram;
    if (this.weapons.bram !== "aegis" || !bram.shieldUp) return;
    if (dist(vex, bram) > 84) return;
    const radius = this.boons.has("duo-bulwark") ? 110 : 88;
    for (const e of this.enemies) {
      if (dist(bram, e) < radius + e.radius) this.damageEnemy(e, 14 * this.hitMul(), vex);
    }
    this.zones.push({ x: bram.x, y: bram.y, r: radius, life: 0.45, kind: "vortex" });
    this.float(bram.x, bram.y - 30, "SUNFIRE BULWARK", "#ffb15a");
    this.events.push({ type: "cue", cue: "ability.bulwark", weight: 0.7 });
  }

  private tickCombos(): void {
    if (this.beamTimer <= 0 || this.comboLock > 0) return;
    const vex = this.players.vex;
    const crossing =
      this.projectiles.some((pr) => pr.kind === "chakram" && this.nearBeam(pr)) ||
      (vex.dashTimer > 0 && this.weapons.vex !== "aegis" && this.nearBeam(vex));
    if (!crossing) return;
    if (this.weapons.vex !== "chakrams" && vex.dashTimer <= 0) return;
    this.comboLock = 0.35;
    const reach = this.boons.has("duo-ricochet") ? 150 : 110;
    for (const e of this.enemies) {
      if (this.nearBeam(e) || dist(e, vex) < reach) {
        this.damageEnemy(e, 16 * this.hitMul(), vex);
        this.burst(e.x, e.y, "#d7b8ff", 10);
      }
    }
    this.float((this.beamA.x + this.beamB.x) / 2, (this.beamA.y + this.beamB.y) / 2 - 18, "TETHER RICOCHET", "#d7b8ff");
    this.events.push({ type: "cue", cue: "ability.tetherRicochet", weight: 0.75 });
    if (this.forge.tetherHeal > 0) this.mendPair(this.forge.tetherHeal);
  }

  private nearBeam(p: Vec2): boolean {
    const ax = this.beamA.x;
    const ay = this.beamA.y;
    const bx = this.beamB.x;
    const by = this.beamB.y;
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / len));
    return Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t)) < 48;
  }

  private updateZones(dt: number): void {
    for (const z of this.zones) {
      z.life -= dt;
      if (z.kind !== "fissure" && z.kind !== "chill") continue;
      for (const e of this.enemies) {
        if (dist(z, e) < z.r + e.radius) this.chill(e, 0.4);
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);
  }

  private trySeverChain(id: CharId): void {
    if (!this.chainBind || this.chainBind.hero === id) return;
    const binder = this.enemies.find((e) => e.id === this.chainBind?.enemyId);
    const bound = this.players[this.chainBind.hero];
    if (!binder || bound.state !== "alive") return;
    const cutter = this.players[id];
    if (distToSegment(cutter, bound, binder) > 46 && dist(cutter, binder) > 54) return;
    this.chainBind = null;
    binder.stunned = Math.max(binder.stunned, 1.35);
    this.float(binder.x, binder.y - 22, "CHAIN SEVERED", "#ffe7a3");
    this.burst(binder.x, binder.y, "#d7b8ff", 14);
  }

  private updatePuzzle(dt: number): void {
    const puzzle = this.puzzle;
    if (!puzzle || puzzle.solved) return;
    const vex = this.players.vex;
    const bram = this.players.bram;

    if (puzzle.kind === "prism") {
      const reflecting = bram.state === "alive" && nearPoint(bram, puzzle.reflector, 46) && (bram.shieldUp || nearPoint(bram, puzzle.reflector, 28));
      puzzle.beamLinked = reflecting;
      if (reflecting) puzzle.charge = 1;
      else puzzle.charge = Math.max(0, puzzle.charge - dt * 0.55);
      if (puzzle.beamLinked && puzzle.charge > 0 && vex.state === "alive" && nearPoint(vex, puzzle.vault, 52) && vex.attackCd > 0.12) {
        puzzle.solved = true;
        this.float(puzzle.vault.x, puzzle.vault.y - 24, "VAULT OPEN", "#ffe7a3");
      }
    } else if (puzzle.kind === "conduit") {
      puzzle.hazardClock -= dt;
      if (puzzle.hazardClock <= 0) {
        puzzle.hazardClock = 2.1;
        const y = 180 + ((this.time * 70) % 360);
        this.hazards.push({ x: 640, y, r: 42, telegraph: 0.55, active: 0, damage: 10 + this.floor });
      }
      const next = puzzle.relays[puzzle.relayIndex];
      if (next && this.beamTimer > 0 && distToSegment(next, vex, bram) < 58) {
        next.lit = true;
        puzzle.relayIndex += 1;
        this.float(next.x, next.y - 18, "RELAY LIT", "#9af7ff");
        if (puzzle.relayIndex >= puzzle.relays.length) {
          puzzle.solved = true;
          this.float(640, 360, "CIRCUIT CLOSED", "#ffe7a3");
        }
      }
    } else if (puzzle.kind === "dualLane") {
      const leftGate = puzzle.tutorial ? 500 : 420;
      const rightGate = puzzle.tutorial ? 780 : 860;
      const left = vex.state === "alive" && vex.x < leftGate;
      const right = bram.state === "alive" && bram.x > rightGate;
      if (left && right) puzzle.hold += dt;
      else puzzle.hold = 0;
      if (puzzle.hold >= (puzzle.tutorial ? 0.25 : 0.4)) {
        puzzle.solved = true;
        this.float(640, 360, "◆◆", "#ffe7a3");
      }
    } else if (puzzle.kind === "gapChain") {
      const hold = bram.state === "alive" && bram.shieldUp && nearPoint(bram, { x: 640, y: 360 }, puzzle.tutorial ? 96 : 70);
      const cross = vex.state === "alive" && vex.x > (puzzle.tutorial ? 820 : 900);
      if (hold && cross) {
        puzzle.solved = true;
        this.float(640, 360, "◆◆", "#ffe7a3");
      }
    } else if (puzzle.kind === "abilityGate") {
      if (vex.attackCd > 0.1) puzzle.step = Math.max(puzzle.step, 1);
      if (puzzle.step >= 1 && this.beamTimer > 0) {
        puzzle.solved = true;
        this.float(640, 360, "◆◆", "#ffe7a3");
      }
    } else if (puzzle.kind === "chainLink") {
      if (puzzle.step === 0 && nearPoint(vex, { x: 320, y: 360 }, 40)) puzzle.step = 1;
      if (puzzle.step === 1 && nearPoint(bram, { x: 640, y: 280 }, 40)) puzzle.step = 2;
      if (puzzle.step === 2 && nearPoint(vex, { x: 960, y: 360 }, 40)) {
        puzzle.solved = true;
        this.float(640, 360, "CHAIN DONE", "#ffe7a3");
      }
    } else if (puzzle.kind === "coopBoost") {
      const boost = bram.state === "alive" && bram.shieldUp && nearPoint(bram, vex, 50);
      if (boost && vex.y < 260) {
        puzzle.solved = true;
        this.float(640, 240, "LEDGE REACHED", "#ffe7a3");
      }
    } else if (puzzle.kind === "rotateArena") {
      puzzle.spin += dt;
      const safe = Math.floor(puzzle.spin) % 2 === 0;
      const vexSafe = safe ? vex.x < 640 : vex.x >= 640;
      const bramSafe = safe ? bram.x >= 640 : bram.x < 640;
      if (vexSafe && bramSafe) puzzle.hold += dt;
      else puzzle.hold = 0;
      if (puzzle.hold >= 1.2) {
        puzzle.solved = true;
        this.float(640, 360, "WEDGE HELD", "#ffe7a3");
      }
    } else if (puzzle.kind === "sigil") {
      puzzle.vexOn = vex.state === "alive" && nearPoint(vex, puzzle.plates.vex, 36);
      puzzle.bramOn = bram.state === "alive" && nearPoint(bram, puzzle.plates.bram, 36);
      puzzle.bramBarrier = !puzzle.vexOn;
      puzzle.vexBarrier = !puzzle.bramOn;
      const guardiansDown = this.enemies.every((e) => e.hp <= 0);
      if (puzzle.vexOn && puzzle.bramOn && guardiansDown) {
        puzzle.hold += dt;
        if (puzzle.hold >= 0.15) {
          puzzle.solved = true;
          this.float(640, 360, "SIGILS ALIGNED", "#ffe7a3");
        }
      } else puzzle.hold = 0;
    }
  }

  private rewardPuzzle(): void {
    if (!this.puzzle || this.puzzle.rewarded) return;
    this.puzzle.rewarded = true;
    this.cleared = true;
    this.stats = recordRoomBehavior(this.stats, this.roomStats);
    for (const p of [this.players.vex, this.players.bram]) {
      if (p.state === "alive") p.hp = Math.min(p.maxHp, p.hp + 16);
    }
    this.flask.charges = Math.min(this.flask.maxCharges, this.flask.charges + 1);
    this.float(640, 300, "RELIQUARY", "#ffe7a3");
    this.events.push({ type: "cue", cue: "ui.puzzle" });
  }

  private updateTwinPhase(): void {
    const twins = this.enemies.filter((e) => (e.kind === "solis" || e.kind === "umbra") && e.hp > 0);
    if (!twins.length) return;
    const ratio = twins.reduce((sum, e) => sum + e.hp, 0) / twins.reduce((sum, e) => sum + e.maxHp, 0);
    if (ratio <= 0.5) {
      const entering = twins.some((twin) => twin.phase < 2);
      for (const twin of twins) twin.phase = 2;
      if (this.twinSweep <= 0) this.twinSweep = 3.2;
      if (FEATURES.bossPass && entering) this.phaseLock = BOSS.phaseLock;
    }
  }

  private updateTwins(dt: number): void {
    const twins = this.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    if (!twins.length) return;
    this.updateTwinPhase();
    if (!twins.some((e) => e.phase >= 2 && e.hp > 0)) return;
    const vex = this.players.vex;
    const bram = this.players.bram;
    const tethered = this.beamTimer > 0;
    const warded = bram.state === "alive" && bram.shieldUp && dist(vex, bram) < BOSS.twinSweepSafeRadius;
    if (FEATURES.bossPass && this.twinSweepWindup > 0) {
      this.twinSweepWindup -= dt;
      if (this.twinSweepWindup > 0) return;
      this.twinSweep = 3.4;
      this.float(640, 200, tethered || warded ? "HELD FAST" : "TWIN SWEEP", tethered || warded ? "#9af7ff" : "#f0c56a");
      if (tethered || warded) return;
      for (const p of [vex, bram]) {
        if (p.state === "alive") this.hurtPlayer(p, 16, "solis");
      }
      for (const twin of twins) twin.recover = BOSS.recoverMin;
      return;
    }
    this.twinSweep -= dt;
    if (this.twinSweep > 0) return;
    if (FEATURES.bossPass) {
      this.twinSweepWindup = BOSS.twinSweepWindup;
      this.float(640, 200, tethered || warded ? "SWEEP · SAFE" : "TWIN SWEEP", "#f0c56a");
      return;
    }
    this.twinSweep = 3.4;
    this.float(640, 200, "TWIN SWEEP", "#f0c56a");
    if (tethered || warded) {
      this.float(640, 240, "HELD FAST", "#9af7ff");
      return;
    }
    for (const p of [vex, bram]) {
      if (p.state === "alive") this.hurtPlayer(p, 16, "solis");
    }
  }

  chooseUpgrade(id: UpgradeChoice["id"]): void {
    if (this.progress.pending <= 0) return;
    this.progress = applyUpgrade(this.progress, id);
    if (id === "vitality") {
      for (const hero of [this.players.vex, this.players.bram]) {
        hero.maxHp += 24;
        hero.hp = Math.min(hero.maxHp, hero.hp + 24);
      }
    }
    if (id === "sword") this.weapons.vex = "sword";
    if (id === "gun") this.weapons.bram = "rifle";
    this.events.push({ type: "level", cue: "ui.levelup" });
    this.float(this.players.vex.x, this.players.vex.y - 30, "LEVEL UP", "#ffe7a3");
  }

  grantRoomXp(amount: number): void {
    const before = this.progress.level;
    this.progress = addXp(this.progress, amount);
    if (this.progress.level > before) this.events.push({ type: "level", cue: "ui.levelup" });
  }

  private harvestKills(): void {
    for (const e of this.enemies) {
      if (e.hp > 0 || this.xpDropped.has(e.id)) continue;
      this.xpDropped.add(e.id);
      const value = xpForKill(e.kind, this.bossKind(e.kind));
      this.xpOrbs.push({ x: e.x, y: e.y, vx: (this.fxRand() - 0.5) * 40, vy: (this.fxRand() - 0.5) * 40, value, life: 8 });
      this.burst(e.x, e.y, "#7dffb0", 10);
      if (e.elite === "splitting") {
        this.spawn(e.kind, e.x - 18, e.y, Math.max(12, e.maxHp * 0.35), Math.max(10, e.radius * 0.7));
        this.spawn(e.kind, e.x + 18, e.y, Math.max(12, e.maxHp * 0.35), Math.max(10, e.radius * 0.7));
      }
      if (e.elite) this.grantRoomXp(6);
    }
  }

  private tickXp(dt: number): void {
    for (const orb of this.xpOrbs) {
      orb.life -= dt;
      const target = [this.players.vex, this.players.bram]
        .filter((p) => p.state === "alive")
        .sort((a, b) => dist(orb, a) - dist(orb, b))[0];
      if (target) {
        const d = dist(orb, target);
        if (d < 120) {
          const n = norm(target.x - orb.x, target.y - orb.y);
          orb.vx += n.x * 420 * dt;
          orb.vy += n.y * 420 * dt;
        }
        if (d < 22) {
          const before = this.progress.level;
          this.progress = addXp(this.progress, orb.value);
          orb.life = 0;
          this.events.push({ type: "xp", cue: "ui.xp" });
          this.float(target.x, target.y - 18, `+${orb.value} XP`, "#7dffb0");
          if (this.progress.level > before) {
            this.events.push({ type: "level", cue: "ui.levelup" });
            this.float(target.x, target.y - 36, `LV ${this.progress.level}`, "#ffe7a3");
          }
        }
      }
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.vx *= 0.92;
      orb.vy *= 0.92;
    }
    this.xpOrbs = this.xpOrbs.filter((orb) => orb.life > 0);
  }

  private placePing(p: Player): void {
    const reach = 160;
    this.ping = {
      x: clamp(p.x + Math.cos(p.facing) * reach, ARENA.minX, ARENA.maxX),
      y: clamp(p.y + Math.sin(p.facing) * reach, ARENA.minY, ARENA.maxY),
      life: PING.life,
    };
    this.float(this.ping.x, this.ping.y - 12, "PING", "#ffe7a3");
  }

  private tickPing(dt: number): void {
    if (!this.ping) return;
    this.ping.life -= dt;
    if (this.ping.life <= 0) this.ping = null;
  }

  private tickCharge(dt: number): void {
    if (this.reviveBuff > 0) this.reviveBuff = Math.max(0, this.reviveBuff - dt);
    this.chargeRegen += dt;
    if (this.chargeRegen >= CHARGE.refill && this.chargeMeter < CHARGE.meterMax) {
      this.chargeRegen = 0;
      this.chargeMeter += 1;
    }
  }

  private tickCharged(id: CharId, intent: Intent, dt: number, wantAttack: boolean): void {
    const p = this.players[id];
    if (intent.attack) {
      p.chargeHold += dt;
      if (p.chargeHold < CHARGE.hold && (wantAttack || p.attackCd <= 0) && p.attackCd <= 0) {
        p.attackBuf = 0;
        this.basicAttack(id);
      }
      p.attackHeld = true;
      return;
    }
    if (p.attackHeld && p.chargeHold >= CHARGE.hold && this.chargeMeter > 0) {
      this.chargeMeter -= 1;
      this.chargedAttack(id);
    } else if (wantAttack && p.attackCd <= 0) {
      p.attackBuf = 0;
      this.basicAttack(id);
    }
    p.attackHeld = false;
    p.chargeHold = 0;
  }

  private chargedAttack(id: CharId): void {
    const p = this.players[id];
    this.float(p.x, p.y - 26, "CHARGED", id === "vex" ? "#6cf0ff" : "#f0b35a");
    if (id === "bram" && (this.weapons.bram === "rifle" || this.aspects.bram === "rifle-pierce")) {
      this.projectiles.push({
        x: p.x + Math.cos(p.facing) * 22,
        y: p.y + Math.sin(p.facing) * 22,
        vx: Math.cos(p.facing) * 640,
        vy: Math.sin(p.facing) * 640,
        r: 8,
        damage: 22 * this.hitMul(),
        life: 1.6,
        from: "vex",
        hostile: false,
        kind: "bullet",
        pierce: true,
        hitIds: [],
      });
    } else {
      for (const e of this.enemies) {
        if (this.inArc(p, e, 92, 1.5) || dist(p, e) < 70) this.damageEnemy(e, 24 * this.hitMul(), p);
      }
    }
    p.attackCd = 0.4;
    this.events.push({ type: "hit", cue: "ability.shatter", weight: 0.8 });
  }

  private tickReinforcements(dt: number): void {
    if (!this.pendingWave.length || this.waveTelegraph > 0) {
      if (this.waveTelegraph > 0) {
        this.waveTelegraph -= dt;
        if (this.waveTelegraph <= 0) {
          for (const unit of this.pendingWave) {
            const foe = this.spawn(unit.kind, unit.x, unit.y, unit.hp * (unit.elite ? 1.45 : 1));
            if (unit.elite) foe.elite = unit.elite;
          }
          this.pendingWave = [];
          this.float(640, 160, "REINFORCEMENTS", "#ffb15a");
        }
      }
      return;
    }
    const alive = this.enemies.filter((e) => e.hp > 0).length;
    if (this.firstWaveCount > 0 && alive <= Math.ceil(this.firstWaveCount / 2)) {
      this.waveTelegraph = ENCOUNTER.reinforceTelegraph;
      this.float(640, 150, "GATES OPEN", "#f0c56a");
    }
  }

  private tickCoopBoss(dt: number): void {
    if (!FEATURES.coopBoss) return;
    const kiln = this.enemies.find((e) => e.kind === "kilnHeart" && e.hp > 0);
    if (kiln && kiln.phase >= 2) {
      this.kilnShield = true;
      const bram = this.players.bram;
      const ang = Math.atan2(bram.y - kiln.y, bram.x - kiln.x);
      let diff = Math.abs(ang - kiln.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (bram.state === "alive" && bram.shieldUp && dist(bram, kiln) < 120 && diff < 0.9) this.kilnGuard += dt;
      else this.kilnGuard = Math.max(0, this.kilnGuard - dt * 0.5);
      if (this.kilnGuard >= BOSS.kilnGuardNeed) {
        this.kilnShield = false;
        kiln.recover = Math.max(kiln.recover ?? 0, 0.4);
      }
    } else {
      this.kilnShield = false;
      this.kilnGuard = 0;
    }

    const ossuary = this.enemies.find((e) => e.kind === "ossuaryHeart" && e.hp > 0);
    if (ossuary && this.anchors.length === 0 && ossuary.phase >= 1 && Math.floor(this.time) % 11 === 0 && this.time > 2) {
      this.anchors = [
        { id: 1, x: ossuary.x - 140, y: ossuary.y + 80, hp: 40, owner: "vex", brokenAt: -10 },
        { id: 2, x: ossuary.x + 140, y: ossuary.y + 80, hp: 40, owner: "bram", brokenAt: -10 },
      ];
      this.float(ossuary.x, ossuary.y - 40, "BREAK ANCHORS", "#d7b8ff");
    }
    for (const anchor of this.anchors) {
      if (anchor.hp <= 0) continue;
      for (const id of ["vex", "bram"] as CharId[]) {
        const hero = this.players[id];
        if (hero.state !== "alive") continue;
        if (id === anchor.owner && dist(hero, anchor) < 46 && hero.attackCd > 0.05) {
          anchor.hp = 0;
          anchor.brokenAt = this.time;
          this.float(anchor.x, anchor.y - 16, "ANCHOR DOWN", "#ffe7a3");
        }
      }
    }
    if (this.anchors.length === 2 && this.anchors.every((a) => a.hp <= 0)) {
      const gap = Math.abs(this.anchors[0]!.brokenAt - this.anchors[1]!.brokenAt);
      if (gap > BOSS.anchorWindow && ossuary) {
        ossuary.hp = Math.min(ossuary.maxHp, ossuary.hp + 28);
        this.float(ossuary.x, ossuary.y - 24, "REKNIT", "#ff8a6a");
      } else if (ossuary) {
        ossuary.recover = BOSS.recoverMax;
        this.float(ossuary.x, ossuary.y - 24, "ANCHORS BROKEN", "#9af7ff");
      }
      this.anchors = [];
    } else if (this.anchors.some((a) => a.hp <= 0) && this.anchors.some((a) => a.hp > 0)) {
      const broken = this.anchors.find((a) => a.hp <= 0)!;
      if (this.time - broken.brokenAt > BOSS.anchorWindow && ossuary) {
        ossuary.hp = Math.min(ossuary.maxHp, ossuary.hp + 28);
        this.float(ossuary.x, ossuary.y - 24, "REKNIT", "#ff8a6a");
        this.anchors = [];
      }
    }
  }

  private tickFloorRule(dt: number): void {
    if (!FEATURES.rooms || this.puzzle) return;
    this.ruleClock -= dt;
    if (this.ruleClock > 0) return;
    this.ruleClock = 5.2;
    const rule = this.floorRuleName;
    if (rule === "magma") {
      this.hazards.push({ x: 180, y: 160 + ((this.time * 40) % 360), r: 28, telegraph: 0.85, active: 0, damage: 3 + this.floor });
    } else if (rule === "collapse") {
      this.hazards.push({ x: 400 + ((Math.floor(this.time) * 80) % 480), y: 360, r: 48, telegraph: 0.9, active: 0, damage: 4 + this.floor });
    } else if (rule === "plates") {
      const both = nearPoint(this.players.vex, { x: 360, y: 500 }, 40) && nearPoint(this.players.bram, { x: 920, y: 500 }, 40);
      if (!both) this.hazards.push({ x: 640, y: 300, r: 40, telegraph: 0.55, active: 0, damage: 7 + this.floor });
    } else if (rule === "gust") {
      const dir = Math.sin(this.time) > 0 ? 1 : -1;
      for (const p of [this.players.vex, this.players.bram]) {
        if (p.state === "alive") p.x = clamp(p.x + dir * 18, ARENA.minX, ARENA.maxX);
      }
    }
  }

  private tickSideReward(): void {
    const spot = this.sideReward;
    if (!spot || spot.taken) return;
    const vexNear = nearPoint(this.players.vex, spot, 36);
    const bramNear = nearPoint(this.players.bram, spot, 36);
    if (vexNear && bramNear) {
      spot.taken = true;
      this.flask.charges = Math.min(this.flask.maxCharges, this.flask.charges + 1);
      this.float(spot.x, spot.y - 16, "SIDE CACHE", "#ffe7a3");
    }
  }

  private fxRand(): number {
    this.fxSeed = (this.fxSeed * 1664525 + 1013904223) >>> 0;
    return this.fxSeed / 0xffffffff;
  }

  burst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = this.fxRand() * Math.PI * 2;
      const s = 40 + this.fxRand() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.28 + this.fxRand() * 0.3,
        max: 0.5,
        color,
        size: 2 + this.fxRand() * 3,
      });
    }
  }

  float(x: number, y: number, text: string, color: string): void {
    let yy = y;
    for (let i = 0; i < 8; i++) {
      const clash = this.floaters.some((f) => Math.abs(f.x - x) < 78 && Math.abs(f.y - yy) < 16);
      if (!clash) break;
      yy -= 18;
    }
    this.floaters.push({ x, y: yy, text, life: text.length >= 7 ? 1.6 : 0.9, color, rise: !this.reducedMotion, born: this.time });
  }

  private floatDamage(x: number, y: number, dmg: number, from: CharId, killing: boolean): void {
    if (!this.showDamageNumbers) return;
    const amount = Math.round(dmg);
    const color = FEATURES.damageNumbers ? (from === "vex" ? "#6cf0ff" : "#f0b35a") : "#fff4d8";
    const key = `${from}:${Math.round(x / 12)}:${Math.round(y / 12)}`;
    if (FEATURES.damageNumbers) {
      const prev = this.floaters.find((f) => f.mergeKey === key && this.time - (f.born ?? 0) <= DAMAGE_NUMBERS.mergeWindow);
      if (prev) {
        prev.amount = (prev.amount ?? 0) + amount;
        prev.text = `${prev.amount}`;
        prev.life = 0.9;
        prev.size = prev.amount >= DAMAGE_NUMBERS.bigHit || killing ? 1.25 : 1;
        return;
      }
    }
    this.float(x, y, `${amount}`, color);
    const last = this.floaters[this.floaters.length - 1];
    if (last) {
      last.mergeKey = key;
      last.amount = amount;
      last.size = amount >= DAMAGE_NUMBERS.bigHit || killing ? 1.25 : 1;
    }
  }

  private decayFx(dt: number): void {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      if (f.rise !== false && !this.reducedMotion) f.y -= 22 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }
}

export const ARENA_BOUNDS = ARENA;
