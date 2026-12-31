import { Sfx } from "./audio/sfx";
import { boonKind, draftChoices, duoNeedLine, type Boon } from "./content";
import { Input, emptyIntent, type Intent } from "./input/input";
import { rumbleHurt, rumbleParry, rumblePhase } from "./input/haptics";
import { MenuNav } from "./input/menuNav";
import { FEATURES, NET } from "./data/tunables";
import { SnapshotBuffer } from "./net/interp";
import { GuestPressLog, HostPressBuffer } from "./net/pressQueue";
import { loadSettings, saveSettings, type GameSettings } from "./settings";
import { inviteUrl, joinCodeFromSearch } from "./net/invite";
import { predictStep, reconcile, type PendingInput } from "./net/predict";
import { createVoiceHook } from "./audio/voice";
import { freshBanter, pickBanter, type BanterState } from "./sim/banter";
import { godResist } from "./settings";
import { Telemetry } from "./telemetry";
import { aspectsFor, type AspectId } from "./sim/aspects";
import { BOND_NODES, PERK_PAIRS, TRIALS, buyBond, choosePerk, favorDraft, forgeMods, freshMeta, grantPayout, loadMeta, saveMeta, toggleTrial, trialHeat, type MetaState } from "./meta";
import { escapeHtml } from "./escape";
import { acceptDraftPick, applySnapshot, buildSnapshot, makeRoomCode, normalizeRoomCode, partnerDriver, type NetMessage } from "./net/protocol";
import { NetSession } from "./net/session";
import { Renderer } from "./render/renderer";
import { DebugPanel } from "./render/debugPanel";
import { DEFAULT_TUNE, loadShakeScale, saveShakeScale } from "./render/look";
import {
  freshAutoScale,
  graphicsLabel,
  loadGraphicsMode,
  nextGraphicsMode,
  saveGraphicsMode,
  settingsFor,
  stepAutoQuality,
  tierForMode,
  tierFromBenchmark,
  type AutoScaleState,
  type GraphicsMode,
} from "./render/quality";
import { thinkPartner } from "./sim/ai";
import { adaptFloor, createDuoStats, type FloorAdapt } from "./sim/director";
import { puzzleObjective } from "./sim/puzzles";
import { guideTarget, keycapLabels, liveObjective, SANCTUARY_BUTTONS, TITLE_BUTTONS, titleClick } from "./ux";
import type { CharId } from "./sim/types";
import { gunGear, levelChoices, swordGear, xpToNext, type UpgradeChoice } from "./sim/progress";
import { WEAPONS, type WeaponId } from "./sim/weapons";
import { CombatWorld } from "./sim/world";

type Scene = "title" | "select" | "sanctuary" | "combat" | "draft" | "level" | "adapt" | "story" | "victory";
type Mode = "solo" | "coop" | "online";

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
  private canvas: HTMLCanvasElement;
  private loadout: Record<CharId, WeaponId> = { vex: "sword", bram: "rifle" };
  private upgradePicks: UpgradeChoice[] = [];
  private buildOpen = false;
  private puzzleChimed = false;
  private meta: MetaState = loadMeta(localStorage);
  private forgeOpen = false;
  private gearOpen = false;
  private onlineOpen = false;
  private roomSettled = false;
  private portalWait = 0;
  private onlineTab: "room" | "sdp" = "room";
  private net = new NetSession();
  private onlineRole: "off" | "host" | "guest" = "off";
  private guestIntent: Intent = emptyIntent();
  private inputSeq = 0;
  private snapAcc = 0;
  private guestPress = new GuestPressLog();
  private hostPress = new HostPressBuffer();
  private snapBuf = new SnapshotBuffer();
  private menuNav = new MenuNav();
  private settings: GameSettings = loadSettings(typeof localStorage === "undefined" ? null : localStorage);
  private settingsOpen = false;
  private guestOffer: { owner: "vex" | "bram"; kind: "boon" | "level"; picks: { id: string; name: string; desc: string }[] } | null = null;
  private draftWait = 0;
  private aspects: Record<CharId, AspectId | null> = { vex: null, bram: null };
  private banter: BanterState = freshBanter();
  private banterText = "";
  private voice = createVoiceHook();
  private onboardDone = typeof localStorage !== "undefined" && localStorage.getItem("vex-bram-onboard") === "1";
  private pendingInputs: PendingInput[] = [];
  private telemetry = new Telemetry();
  private remapWait: string | null = null;
  private previewCode = "";
  private previewStatus = "";
  private sdpOffer = "";
  private sdpAnswer = "";
  private forgeNote = "";
  private graphicsMode: GraphicsMode = loadGraphicsMode(localStorage);
  private autoScale: AutoScaleState = freshAutoScale("medium");
  private autoBenchUntil = 0;
  private autoBenchSamples: number[] = [];
  private autoBenchDone = false;
  private hudKey = "";
  private gfxBtn: HTMLButtonElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private shakeSlider: HTMLInputElement | null = null;
  private debugPanel: DebugPanel | null = null;
  private lookTune = { ...DEFAULT_TUNE, shake: loadShakeScale(typeof localStorage === "undefined" ? null : localStorage) };

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, hud: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.canvas = canvas;
    this.overlay = overlay;
    this.hud = hud;
    this.mountChrome();
    if (!this.settings.screenShake) this.lookTune.shake = 0;
    this.renderer.setTune(this.lookTune);
    this.applyGraphics();
    if (this.graphicsMode === "auto") this.autoBenchUntil = performance.now() + 1000;
    else this.autoBenchDone = true;
    this.renderer.resize(canvas);
    window.addEventListener("resize", () => this.renderer.resize(canvas));
    canvas.addEventListener("mousemove", (e) => {
      const v = this.renderer.toView(e.clientX, e.clientY, canvas);
      this.input.mouse.x = v.x;
      this.input.mouse.y = v.y;
    });
    this.net.setHandlers(
      (msg) => this.onNet(msg),
      () => this.onNetStatus(),
    );
    const unlock = () => this.sfx.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("mousedown", unlock);
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);
    this.input.keysFor = { ...this.settings.keys };
    this.telemetry.track("session_start", { mode: this.mode });
    this.renderMenus();
    requestAnimationFrame((t) => this.frame(t));
    (window as unknown as { __ZO_GAME__: Game }).__ZO_GAME__ = this;
    const join = joinCodeFromSearch(location.search);
    if (join && FEATURES.invite) void this.joinRoom(join);
  }

  getDebug() {
    return {
      scene: this.scene,
      fps: this.fps,
      floor: this.floor,
      room: this.room,
      enemies: this.world.enemies.length,
      lastKiller: this.lastKiller,
      graphics: this.graphicsMode,
      quality: this.renderer.getQuality().tier,
      perf: this.renderer.perfInfo(),
    };
  }

  cycleGraphics(): void {
    this.graphicsMode = nextGraphicsMode(this.graphicsMode);
    saveGraphicsMode(this.graphicsMode, localStorage);
    if (this.graphicsMode === "auto") {
      this.autoScale = freshAutoScale(this.autoScale.tier);
      this.autoBenchDone = true;
    }
    this.applyGraphics();
  }

  setGraphics(mode: GraphicsMode): void {
    this.graphicsMode = mode;
    saveGraphicsMode(mode, localStorage);
    if (mode !== "auto") this.autoBenchDone = true;
    this.applyGraphics();
  }

  private applyGraphics(): void {
    const tier = tierForMode(this.graphicsMode, this.autoScale.tier);
    this.renderer.applyQuality(settingsFor(tier));
    if (this.gfxBtn) this.gfxBtn.textContent = graphicsLabel(this.graphicsMode);
  }

  private mountChrome(): void {
    const app = this.canvas.parentElement;
    if (!app) return;
    const mute = document.createElement("button");
    mute.id = "muteBtn";
    mute.className = "ghost mute sound-pill on";
    mute.addEventListener("click", () => {
      this.sfx.unlock();
      this.sfx.toggle();
      this.syncChrome();
    });
    const gfx = document.createElement("button");
    gfx.id = "gfxBtn";
    gfx.className = "ghost gfx-pill";
    gfx.addEventListener("click", () => this.cycleGraphics());
    const shakeWrap = document.createElement("label");
    shakeWrap.id = "shakeWrap";
    shakeWrap.className = "shake-pill";
    shakeWrap.innerHTML = `Shake<input id="shakeSlider" type="range" min="0" max="1.5" step="0.05" value="${this.lookTune.shake}">`;
    const shakeSlider = shakeWrap.querySelector("input");
    shakeSlider?.addEventListener("input", () => {
      const value = Number(shakeSlider.value);
      this.settings.screenShake = value > 0;
      saveSettings(this.settings, localStorage);
      this.setShakeScale(value);
    });
    app.append(mute, gfx, shakeWrap);
    this.muteBtn = mute;
    this.gfxBtn = gfx;
    this.shakeSlider = shakeSlider;
    this.debugPanel = new DebugPanel(app);
    this.debugPanel.tune = { ...this.lookTune };
    this.debugPanel.syncSliders();
    this.debugPanel.onChange = (tune) => this.applyLookTune(tune);
    this.syncChrome();
  }

  private setShakeScale(value: number): void {
    this.applyLookTune({ ...this.lookTune, shake: value });
  }

  private applyLookTune(tune: typeof this.lookTune): void {
    this.lookTune = { ...tune };
    this.renderer.setTune(this.lookTune);
    saveShakeScale(this.lookTune.shake, localStorage);
    if (this.shakeSlider) this.shakeSlider.value = String(this.lookTune.shake);
    if (this.debugPanel) {
      this.debugPanel.tune = { ...this.lookTune };
      this.debugPanel.syncSliders();
    }
  }

  private syncChrome(): void {
    if (this.muteBtn) {
      const label = this.sfx.muted ? "MUTED" : this.sfx.unlocked ? "SOUND ON" : "CLICK FOR SOUND";
      this.muteBtn.textContent = label;
      this.muteBtn.classList.toggle("off", this.sfx.muted);
      this.muteBtn.classList.toggle("on", !this.sfx.muted);
    }
    if (this.gfxBtn) this.gfxBtn.textContent = graphicsLabel(this.graphicsMode);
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
      { id: "hammer-glaive", owner: "vex", name: "Blazing Orbit", desc: "Swings leave fire ring", tag: "hammer", weapon: "glaive" },
      { id: "evo-glaive", owner: "vex", name: "Solar Tempest", desc: "Wider searing ring", tag: "evolution", weapon: "glaive", requires: "hammer-glaive" },
      { id: "mod-split", owner: "shared", name: "Split", desc: "Extra angled arcs", tag: "modifier" },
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
      binder.telegraph = 0.56;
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
      { id: "duo-spark", owner: "shared", name: "Shatter-Spark", desc: "Chilled hits explode", tag: "duo" },
      { id: "weapon-glaive", owner: "vex", name: "Long Sunfire", desc: "Glaive reaches farther", tag: "weapon", weapon: "glaive" },
      { id: "duo-bulwark", owner: "shared", name: "Solar Vow", desc: "Dome strikes shockwave", tag: "duo" },
    ];
    this.scene = "draft";
    this.renderMenus();
  }

  debugBondForge(): void {
    this.startSolo("vex");
    let state = { ...freshMeta(), embers: 260, crowns: 4, unlocked: [] as string[], choice: {}, bonds: [] as string[], trials: [] as string[] };
    state = choosePerk(state, "vex-dash", "b").state;
    state = choosePerk(state, "bram-guard", "a").state;
    state = choosePerk(state, "shared-favor", "a").state;
    state = buyBond(state, "soulFlaskSurge").state;
    state = buyBond(state, "tetherConduit").state;
    state = buyBond(state, "twinMomentum").state;
    state = toggleTrial(state, "swiftFoes");
    state = toggleTrial(state, "glassCannon");
    this.meta = state;
    saveMeta(this.meta, localStorage);
    this.forgeOpen = true;
    this.onlineOpen = false;
    this.forgeNote = "";
    this.renderMenus();
  }

  debugOnlineRoom(): void {
    this.startSolo("vex");
    this.forgeOpen = false;
    this.onlineOpen = true;
    this.onlineTab = "room";
    this.previewCode = "KILN42";
    this.previewStatus = "Waiting for partner…";
    this.onlineRole = "host";
    this.renderMenus();
  }

  debugShowcase(): void {
    this.mode = "coop";
    this.onlineRole = "off";
    this.meta = toggleTrial(toggleTrial({ ...freshMeta(), trials: [] }, "swiftFoes"), "bossFrenzy");
    this.floor = 1;
    this.room = 1;
    this.world = new CombatWorld();
    this.world.applyForge(forgeMods(this.meta));
    this.loadout = { vex: "twinblades", bram: "aegis" };
    this.world.startRoom(1, 1, false, ["ashWretch"]);
    this.world.enemies = [];
    this.world.equipWeapon("vex", "twinblades");
    this.world.equipWeapon("bram", "aegis");
    const phalanx = this.world.spawn("ironPhalanx", 900, 280, 140);
    phalanx.telegraph = 0.54;
    const hex = this.world.spawn("hexWeaver", 1040, 430, 90);
    hex.telegraph = 0.62;
    const mortar = this.world.spawn("cinderMortar", 760, 540, 90);
    mortar.telegraph = 0.5;
    const binder = this.world.spawn("chainBinder", 390, 250, 90);
    binder.telegraph = 0.54;
    this.world.spawn("ashWretch", 730, 360, 48);
    this.world.players.vex.x = 540;
    this.world.players.vex.y = 390;
    this.world.players.vex.facing = 0.35;
    this.world.players.vex.vx = 40;
    this.world.players.vex.attackCd = 0.2;
    this.world.players.vex.combo = 1;
    this.world.players.bram.x = 690;
    this.world.players.bram.y = 450;
    this.world.players.bram.facing = -0.4;
    this.world.players.bram.shieldUp = true;
    this.scene = "combat";
    this.buildOpen = false;
    this.overlay.innerHTML = "";
  }

  private chooseWeapon(owner: CharId, weapon: WeaponId): void {
    if (!this.world.equipWeapon(owner, weapon) && WEAPONS[weapon].owner !== owner) return;
    this.loadout[owner] = weapon;
    this.world.equipWeapon(owner, weapon);
    this.renderer.hubWeapons = { ...this.loadout };
    this.sfx.ui();
    if (this.scene === "sanctuary") this.renderMenus();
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
    this.forgeOpen = false;
    this.gearOpen = false;
    this.sayBanter({ sanctuary: true });
    this.renderMenus();
  }

  private sayBanter(extra: { sanctuary?: boolean; revive?: boolean; duo?: boolean; bossIntro?: string; combat?: boolean } = {}): void {
    if (!FEATURES.banter) return;
    const low = this.world.players.vex.hp < this.world.players.vex.maxHp * 0.35 || this.world.players.bram.hp < this.world.players.bram.maxHp * 0.35;
    const line = pickBanter(this.banter, {
      now: performance.now() / 1000,
      sanctuary: extra.sanctuary ?? this.scene === "sanctuary",
      deaths: this.deaths,
      wins: this.wins,
      diedTo: this.lastKiller ?? undefined,
      revive: extra.revive,
      duo: extra.duo,
      bossIntro: extra.bossIntro,
      floor: this.floor,
      combat: extra.combat ?? this.scene === "combat",
      lowHp: low,
      hazard: this.world.hazards.some((h) => h.telegraph > 0),
      firstRun: this.deaths + this.wins === 0,
    });
    if (!line) return;
    this.banterText = `${line.speaker === "vex" ? "Vex" : "Bram"}: ${line.text}`;
    if (FEATURES.voiceHook) this.voice.play(line);
  }

  private beginRun(): void {
    this.banterText = "";
    this.floor = 1;
    this.room = 1;
    this.world = new CombatWorld();
    this.world.applyForge(forgeMods(this.meta));
    this.world.flask.charges = this.world.flask.maxCharges;
    this.world.revive.soulEmbers = 3;
    this.world.stats = createDuoStats();
    if (FEATURES.godMode) this.world.setGodResist(godResist(this.settings.godMode, this.settings.godFails));
    if (FEATURES.onboard && !this.onboardDone) {
      this.world.startOnboarding();
      this.scene = "combat";
      this.roomSettled = false;
      this.renderMenus();
      return;
    }
    this.startRoom();
  }

  private startRoom(): void {
    const boss = this.room > this.roomsPerFloor;
    const bias = this.adapt?.spawnBias ?? ["ashWretch", "kilnSpitter"];
    this.world.roomSeed = this.floor * 31 + this.room * 7 + this.deaths;
    this.world.startRoom(this.floor, this.room, boss, bias);
    if (FEATURES.godMode) this.world.setGodResist(godResist(this.settings.godMode, this.settings.godFails));
    this.puzzleChimed = false;
    this.buildOpen = false;
    if (boss) this.sayBanter({ sanctuary: false, bossIntro: this.floor >= 4 ? "solis" : this.floor === 3 ? "sovereign" : this.floor === 2 ? "ossuaryHeart" : "kilnHeart" });
    this.world.equipWeapon("vex", this.loadout.vex);
    this.world.equipWeapon("bram", this.loadout.bram);
    this.world.aspects = { ...this.aspects };
    this.renderer.hubWeapons = { ...this.loadout };
    this.renderer.hubTiers = { vex: this.world.progress.swordTier, bram: this.world.progress.gunTier };
    this.roomSettled = false;
    this.portalWait = 0;
    this.scene = "combat";
    this.sfx.play("ui.room");
    this.renderMenus();
  }

  private frame(now: number): void {
    const elapsed = Math.max(0.0001, (now - this.last) / 1000);
    const dt = Math.min(0.033, elapsed);
    this.last = now;
    this.frames += 1;
    this.fpsClock += elapsed;
    if (this.fpsClock >= 0.5) {
      this.fps = this.frames / this.fpsClock;
      this.frames = 0;
      this.fpsClock = 0;
    }
    if (this.graphicsMode === "auto") {
      if (!this.autoBenchDone) {
        this.autoBenchSamples.push(elapsed * 1000);
        if (now >= this.autoBenchUntil && this.autoBenchSamples.length >= 2) {
          const avg = this.autoBenchSamples.reduce((sum, ms) => sum + ms, 0) / this.autoBenchSamples.length;
          this.autoScale = freshAutoScale(tierFromBenchmark(avg));
          this.autoBenchDone = true;
          this.applyGraphics();
        }
      } else {
        const prev = this.autoScale.tier;
        this.autoScale = stepAutoQuality(this.autoScale, elapsed * 1000, elapsed * 1000);
        if (this.autoScale.tier !== prev) this.applyGraphics();
      }
    }

    if (this.remapWait) {
      const pressed = [...this.input.just][0];
      if (pressed) {
        this.settings.keys[this.remapWait] = pressed;
        this.input.keysFor = { ...this.settings.keys };
        saveSettings(this.settings, localStorage);
        this.remapWait = null;
        this.renderMenus();
      }
    }
    this.sfx.resumeIfNeeded();
    if (this.input.consume("KeyM")) {
      this.sfx.toggle();
      this.syncChrome();
    }
    this.sfx.applySettings(this.settings);
    this.world.reducedMotion = this.settings.reducedMotion;
    this.world.showDamageNumbers = this.settings.damageNumbers;
    if (FEATURES.menuNav && this.scene !== "combat") {
      const pad = this.input.pollPads()[0] ?? null;
      const nav = this.menuNav.tick(this.overlay, dt, this.input.keys, pad);
      if (nav.back || this.input.consume("Escape")) {
        this.settingsOpen = false;
        this.forgeOpen = false;
        this.onlineOpen = false;
        this.gearOpen = false;
        this.renderMenus();
      }
    }
    if (this.input.consume("KeyH")) this.showHints = !this.showHints;
    if (this.input.consume("F9")) this.debugPanel?.toggle();
    this.sfx.setBed(this.scene, this.floor, this.world.boss);
    if (this.scene === "combat" && this.world.progress.pending > 0) this.openLevelUp();
    if (this.scene === "sanctuary" && this.input.consume("KeyU")) {
      this.forgeOpen = !this.forgeOpen;
      this.onlineOpen = false;
      this.gearOpen = false;
      this.renderMenus();
    }
    if ((this.scene === "sanctuary" || this.scene === "title") && (this.forgeOpen || this.onlineOpen || this.gearOpen) && this.input.consume("Escape")) {
      this.forgeOpen = false;
      this.onlineOpen = false;
      this.gearOpen = false;
      this.renderMenus();
    }
    if (this.scene === "combat" && (this.input.consume("Escape") || this.input.consume("KeyB"))) {
      this.buildOpen = false;
    }
    if (this.scene === "combat" && this.mode === "solo" && this.input.consume("Tab")) {
      this.controlled = this.controlled === "vex" ? "bram" : "vex";
      this.sfx.ui();
    }

    if (this.scene === "combat" && !this.buildOpen && this.world.progress.pending <= 0) {
      if (this.onlineRole === "guest") this.sendGuestInput();
      else this.stepCombat(dt);
    }
    if (this.banterText && (this.input.consume("Enter") || this.input.consume("Space"))) this.banterText = "";
    if (this.onlineRole === "guest" && FEATURES.interpolation) {
      const sampled = this.snapBuf.sample(now);
      if (sampled) applySnapshot(this.world, sampled);
    }
    if (this.onlineRole === "host" && this.net.connected) {
      this.snapAcc += dt;
      if (this.snapAcc >= NET.snapInterval) {
        this.snapAcc = 0;
        this.world.guestSeq = this.hostPress.lastSeq;
        this.net.send({ t: "snap", snap: buildSnapshot(this.world, this.scene) });
      }
      if (this.guestOffer && this.draftWait > 0) {
        this.draftWait -= dt;
        if (this.draftWait <= 0 && this.guestOffer.picks[0]) {
          const offer = this.guestOffer;
          this.guestOffer = null;
          if (offer.kind === "level") this.pickUpgrade(offer.picks[0]!.id as "sword" | "gun" | "vitality" | "dash" | "power");
          else this.pickBoon(offer.picks[0]!.id);
        }
      }
    }
    if (this.scene !== "combat") this.buildOpen = false;

    if (this.scene === "combat") this.renderer.drawWorld(this.world, this.world.trauma);
    else this.renderer.drawSanctuaryBackdrop(this.scene === "sanctuary" ? 1 : 0.82);
    this.paintHud();
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  private stepCombat(dt: number): void {
    const p1 = this.input.p1(this.world.players[this.mode === "coop" || this.onlineRole === "host" ? "vex" : this.controlled], (x, y) => ({ x, y }));
    let intents: Record<CharId, Intent>;
    if (this.mode === "online" && this.onlineRole === "host") {
      const driver = partnerDriver({ mode: "online", connected: this.net.connected });
      intents = { vex: p1, bram: driver === "remote" ? (FEATURES.pressQueue ? this.hostPress.take() : this.guestIntent) : thinkPartner(this.world, "bram") };
    } else if (this.mode === "coop") {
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
      bram: this.mode === "online" && this.onlineRole === "host" && FEATURES.pressQueue ? raw.bram : this.edge(raw.bram, this.prev.bram),
    };
    this.prev = raw;

    this.world.step(dt, intents);
    if (this.world.puzzle?.rewarded && !this.puzzleChimed) {
      this.puzzleChimed = true;
      this.sfx.play("ui.puzzle");
    }
    for (const ev of this.world.events) {
      this.sfx.playEvent(ev, this.world.players.vex.x);
      if (this.settings.haptics && ev.type === "hurt") rumbleHurt(this.input.pollPads()[0] ?? null);
      if (this.settings.haptics && ev.type === "parry") rumbleParry(this.input.pollPads()[0] ?? null);
      if (this.settings.haptics && ev.type === "phase") rumblePhase(this.input.pollPads()[0] ?? null);
      if (ev.type === "down") this.sayBanter({ revive: true, sanctuary: false });
    }

    const outcome = this.world.outcome();
    if (outcome === "permadeath") {
      this.deaths += 1;
      this.lastKiller = this.world.lastKiller;
      if (this.settings.godMode) {
        this.settings.godFails += 1;
        saveSettings(this.settings, localStorage);
      }
      this.meta = grantPayout(this.meta, "death");
      saveMeta(this.meta, localStorage);
      this.scene = "story";
      this.sfx.play("ui.boom");
      this.renderMenus();
    } else if (outcome === "cleared") {
      if (!this.roomSettled) {
        this.meta = grantPayout(this.meta, this.room > this.roomsPerFloor ? "boss" : "room");
        saveMeta(this.meta, localStorage);
        this.world.refillFlaskPartial();
        this.world.grantRoomXp(this.room > this.roomsPerFloor ? 24 : 12);
        this.roomSettled = true;
      }
      if (this.world.progress.pending > 0) {
        this.openLevelUp();
        return;
      }
      this.portalWait += dt;
      if (this.world.onboard?.done) {
        this.onboardDone = true;
        localStorage.setItem("vex-bram-onboard", "1");
        this.startRoom();
        return;
      }
      if (this.world.chosenDoor !== null || this.world.nearExit() || this.portalWait >= 7) this.advanceAfterClear();
    }
  }

  private advanceAfterClear(): void {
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
      const door = this.world.chosenDoor !== null ? this.world.doors[this.world.chosenDoor] : null;
      this.room = door?.room && door.room > this.room ? door.room : this.room + 1;
      if (this.room > this.roomsPerFloor) this.room = this.roomsPerFloor + 1;
      this.startRoom();
    }
  }

  private openLevelUp(): void {
    this.upgradePicks = levelChoices(this.world.progress);
    this.scene = "level";
    this.sfx.play("ui.levelup");
    if (FEATURES.guestDraft && this.onlineRole === "host" && this.net.connected && this.world.progress.level % 2 === 0) {
      this.guestOffer = {
        owner: "bram",
        kind: "level",
        picks: this.upgradePicks.map((pick) => ({ id: pick.id, name: pick.name, desc: pick.stat })),
      };
      this.draftWait = NET.draftTimeout;
      this.net.send({ t: "draftOffer", owner: "bram", kind: "level", picks: this.guestOffer.picks });
    }
    this.renderMenus();
  }

  pickUpgrade(id: UpgradeChoice["id"]): void {
    if (this.onlineRole === "guest") {
      this.net.send({ t: "draftPick", owner: "bram", id });
      return;
    }
    if (this.onlineRole === "host" && this.guestOffer?.kind === "level" && this.net.connected) return;
    this.world.chooseUpgrade(id);
    this.loadout.vex = this.world.weapons.vex;
    this.loadout.bram = this.world.weapons.bram;
    this.renderer.hubTiers = { vex: this.world.progress.swordTier, bram: this.world.progress.gunTier };
    this.sfx.play("ui.draftPick");
    if (this.world.progress.pending > 0) {
      this.openLevelUp();
      return;
    }
    this.scene = "combat";
    this.renderMenus();
  }

  debugLevelUp(): void {
    this.mode = "solo";
    this.loadout = { vex: "sword", bram: "rifle" };
    this.floor = 1;
    this.room = 1;
    this.startRoom();
    this.world.progress = { ...this.world.progress, pending: 1, level: 2 };
    this.openLevelUp();
  }

  private openDraft(owner: CharId): void {
    this.draftOwner = owner;
    const mods = forgeMods(this.meta);
    const favor = mods.relicFavor ? "relic" : mods.hammerFavor ? "hammer" : null;
    const weapon = owner === "vex" ? this.world.weapons.vex : this.world.weapons.bram;
    this.draftPicks = favorDraft(draftChoices(owner, this.taken, this.world.weapons, this.world.boons), favor, weapon, this.world.boons);
    this.scene = "draft";
    this.sfx.play("ui.draftOpen");
    if (FEATURES.guestDraft && this.onlineRole === "host" && owner === "bram" && this.net.connected) {
      this.guestOffer = { owner: "bram", kind: "boon", picks: this.draftPicks.map((b) => ({ id: b.id, name: b.name, desc: b.desc })) };
      this.draftWait = NET.draftTimeout;
      this.net.send({ t: "draftOffer", owner: "bram", kind: "boon", picks: this.guestOffer.picks });
    }
    this.renderMenus();
  }

  pickBoon(id: string): void {
    if (this.onlineRole === "guest") {
      this.net.send({ t: "draftPick", owner: "bram", id });
      return;
    }
    if (this.onlineRole === "host" && this.draftOwner === "bram" && this.guestOffer && this.net.connected) {
      return;
    }
    this.taken.add(id);
    this.world.applyBoon(id);
    if (id === "risk-glass") {
      this.world.players.vex.maxHp -= 8;
      this.world.players.bram.maxHp -= 8;
      this.world.flask.charges = Math.max(0, this.world.flask.charges - 1);
    }
    this.sfx.play("ui.draftPick");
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
      ping: now.ping && !prev.ping,
    };
  }

  private paintHud(): void {
    this.syncChrome();
    if (this.scene !== "combat") {
      if (this.hudKey !== `menu|${this.banterText}`) {
        this.hud.innerHTML = this.banterText ? `<div class="banter-line">${escapeHtml(this.banterText)}</div>` : "";
        this.hudKey = `menu|${this.banterText}`;
      }
      return;
    }
    const v = this.world.players.vex;
    const b = this.world.players.bram;
    const twins = this.world.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    const boss = this.world.enemies.find((e) => e.kind === "kilnHeart" || e.kind === "ossuaryHeart" || e.kind === "sovereign" || e.kind === "cinderWarden");
    const bossName = boss?.kind === "ossuaryHeart" ? "Ossuary Heart" : boss?.kind === "sovereign" ? "Split King" : boss?.kind === "cinderWarden" ? "Cinder Warden" : "Kiln Heart";
    const xpNeed = xpToNext(this.world.progress.level);
    const swordName = this.world.weapons.vex === "sword" ? swordGear(this.world.progress.swordTier).name : WEAPONS[this.world.weapons.vex].name;
    const gunName = this.world.weapons.bram === "rifle" ? gunGear(this.world.progress.gunTier).name : WEAPONS[this.world.weapons.bram].name;
    const hero = this.mode === "solo" && this.controlled === "bram" ? b : v;
    const objective = liveObjective(this.world);
    const puzzleLine = this.world.puzzle ? puzzleObjective(this.world.puzzle) : "";
    const guide = guideTarget(this.world);
    const raw = guide ? this.renderer.projectToScreen(guide.x, guide.y, this.canvas.clientWidth, this.canvas.clientHeight) : null;
    const screen = raw
      ? {
          x: Math.max(36, Math.min(this.canvas.clientWidth - 36, raw.x)),
          y: Math.max(88, Math.min(this.canvas.clientHeight - 96, raw.y)),
          onScreen: raw.onScreen,
        }
      : null;
    const caps = keycapLabels({
      mode: this.mode,
      hero: this.mode === "solo" ? this.controlled : this.onlineRole === "guest" ? "bram" : "vex",
      guest: this.onlineRole === "guest",
    });
    const key = [
      "combat",
      this.showHints ? 1 : 0,
      this.mode,
      this.controlled,
      this.onlineRole,
      this.net.connected ? 1 : 0,
      swordName,
      gunName,
      twins.length ? "twins" : boss ? boss.kind : "none",
      puzzleLine && puzzleLine !== objective ? puzzleLine : "",
      this.world.puzzle?.rewarded ? 1 : 0,
      this.world.enemies.filter((e) => e.hp > 0).length,
      this.world.doors.map((door) => door.icon).join(""),
      this.world.chosenDoor ?? -1,
      Math.ceil(this.world.players.vex.hp),
      Math.ceil(this.world.players.bram.hp),
      this.world.ping ? 1 : 0,
      this.banterText,
    ].join("|");
    if (this.hudKey !== key) {
      this.hudKey = key;
      this.hud.innerHTML = `
      <div class="hud-top">
        <div class="portrait vex">
          <div class="badge">${VEX_EMBLEM}</div>
          <div>
            <div class="name" id="vexName">Vex · ${swordName}${v.state !== "alive" ? " · DOWN" : ""}</div>
            <div class="bar"><i id="vexHp" style="width:${(v.hp / v.maxHp) * 100}%"></i></div>
            <div class="hpnum" id="vexHpNum">${Math.max(0, Math.ceil(v.hp))}/${v.maxHp}</div>
          </div>
        </div>
        <div class="mid-hud">
          <div id="lvFloor">LV ${this.world.progress.level} · F${this.floor}</div>
          <div class="xp-bar"><i id="xpFill" style="width:${(this.world.progress.xp / xpNeed) * 100}%"></i></div>
          <div class="flask" id="flaskHud">Flask ${this.world.flask.charges}/${this.world.flask.maxCharges}</div>
        </div>
        <div class="portrait bram">
          <div class="badge">${BRAM_EMBLEM}</div>
          <div>
            <div class="name" id="bramName">Bram · ${gunName}${b.state !== "alive" ? " · DOWN" : ""}</div>
            <div class="bar"><i id="bramHp" style="width:${(b.hp / b.maxHp) * 100}%"></i></div>
            <div class="hpnum" id="bramHpNum">${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}</div>
          </div>
        </div>
      </div>
      <div class="objective-pill" id="objectiveHud">${objective}</div>
      ${
        this.world.cleared && this.world.doors.length
          ? `<div class="door-choice">${this.world.doors
              .map((door, index) => `<button class="choice door-pick" data-door="${index}">${door.icon}</button>`)
              .join("")}</div>`
          : ""
      }
      ${puzzleLine && puzzleLine !== objective ? `<div class="puzzle-banner ${this.world.puzzle?.rewarded ? "open" : ""}">${puzzleLine}</div>` : ""}
      ${
        twins.length
          ? `<div class="boss-bar twins">
              <div class="boss-name">The Mirror Twins</div>
              <div class="twin-tracks">
                ${twins
                  .map(
                    (twin) => `<div class="twin-track ${twin.kind}"><span>${twin.kind === "solis" ? "Solis" : "Umbra"}</span><div class="boss-track"><i data-twin="${twin.kind}" style="width:${Math.max(0, (twin.hp / twin.maxHp) * 100)}%"></i></div></div>`,
                  )
                  .join("")}
              </div>
            </div>`
          : boss
            ? `<div class="boss-bar">
              <div class="boss-name">${bossName}</div>
              <div class="boss-track"><i id="bossHp" style="width:${Math.max(0, (boss.hp / boss.maxHp) * 100)}%"></i></div>
            </div>`
            : ""
      }
      ${
        guide && screen
          ? `<div class="guide-arrow ${guide.kind}" id="guideHud" style="left:${screen.x}px;top:${screen.y}px">${screen.onScreen ? "▼" : "➤"}</div>`
          : ""
      }
      <div class="ability-bar" id="abilityHud">
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Gun" : "Sword", "LMB", hero.attackCd, 0.38)}
        ${this.abilitySlot("Dash", "Shift", hero.dashCd, 0.7)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Blast" : "Cleave", "L", hero.abilityCd, 3.1)}
        ${this.abilitySlot("Flask", "Space", this.world.flask.charges > 0 ? 0 : 1, 1)}
      </div>
      ${
        this.showHints
          ? `<div class="keycaps">${caps.map((cap) => `<span><kbd>${cap.key}</kbd>${cap.label}</span>`).join("")}</div>`
          : ""
      }
      ${this.mode === "online" && !this.net.connected ? `<div class="link-lost">Link lost · AI partner</div>` : ""}
      ${this.banterText ? `<div class="banter-line">${escapeHtml(this.banterText)}</div>` : ""}
    `;
      this.hud.querySelectorAll("[data-door]").forEach((el) => {
        el.addEventListener("click", () => {
          const index = Number((el as HTMLElement).dataset.door);
          this.world.chooseDoor(index);
        });
      });
    }
    const setText = (id: string, text: string) => {
      const el = this.hud.querySelector(`#${id}`);
      if (el && el.textContent !== text) el.textContent = text;
    };
    const setWidth = (id: string, pct: number) => {
      const el = this.hud.querySelector<HTMLElement>(`#${id}`);
      if (el) el.style.width = `${pct}%`;
    };
    setText("vexName", `Vex · ${swordName}${v.state !== "alive" ? " · DOWN" : ""}`);
    setText("bramName", `Bram · ${gunName}${b.state !== "alive" ? " · DOWN" : ""}`);
    setText("vexHpNum", `${Math.max(0, Math.ceil(v.hp))}/${v.maxHp}`);
    setText("bramHpNum", `${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}`);
    setText("lvFloor", `LV ${this.world.progress.level} · F${this.floor}`);
    setText("flaskHud", `Flask ${this.world.flask.charges}/${this.world.flask.maxCharges}`);
    setText("objectiveHud", objective);
    setWidth("vexHp", (v.hp / v.maxHp) * 100);
    setWidth("bramHp", (b.hp / b.maxHp) * 100);
    setWidth("xpFill", (this.world.progress.xp / xpNeed) * 100);
    if (boss) setWidth("bossHp", Math.max(0, (boss.hp / boss.maxHp) * 100));
    for (const twin of twins) {
      const el = this.hud.querySelector<HTMLElement>(`[data-twin="${twin.kind}"]`);
      if (el) el.style.width = `${Math.max(0, (twin.hp / twin.maxHp) * 100)}%`;
    }
    const guideEl = this.hud.querySelector<HTMLElement>("#guideHud");
    if (guide && screen) {
      if (!guideEl) this.hudKey = "";
      else {
        guideEl.className = `guide-arrow ${guide.kind}`;
        guideEl.style.left = `${screen.x}px`;
        guideEl.style.top = `${screen.y}px`;
        guideEl.textContent = screen.onScreen ? "▼" : "➤";
      }
    } else if (guideEl) this.hudKey = "";
    const ability = this.hud.querySelector("#abilityHud");
    if (ability) {
      ability.innerHTML = `
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Gun" : "Sword", "LMB", hero.attackCd, 0.38)}
        ${this.abilitySlot("Dash", "Shift", hero.dashCd, 0.7)}
        ${this.abilitySlot(this.controlled === "bram" && this.mode === "solo" ? "Blast" : "Cleave", "L", hero.abilityCd, 3.1)}
        ${this.abilitySlot("Flask", "Space", this.world.flask.charges > 0 ? 0 : 1, 1)}
      `;
    }
  }

  private renderMenus(): void {
    if (this.scene === "combat") {
      this.overlay.innerHTML = "";
      return;
    }
    if (this.scene === "title") {
      const code = this.previewCode || this.net.code;
      const status = this.previewStatus || this.net.detail || (this.onlineRole === "host" ? "Waiting for partner…" : "");
      this.overlay.innerHTML = this.settingsOpen
        ? this.settingsPanel()
        : `
        <div class="menu title-menu"><div class="panel title-panel">
          <h1>Vex & Bram</h1>
          <div class="title-actions">
            <button class="primary jumbo" id="playSolo">${TITLE_BUTTONS[0].label}</button>
            <button class="primary jumbo local" id="playLocal">${TITLE_BUTTONS[1].label}</button>
            <button class="primary jumbo online" id="playOnline">${TITLE_BUTTONS[2].label}</button>
            <button class="ghost jumbo" id="playSettings">Settings</button>
          </div>
          <p class="pad-hint">${this.menuNav.usingPad ? "A confirm · B back" : "Press any button · arrows move"}</p>
          <p class="version-tag">v0.2 gameplay</p>
        </div></div>
        ${this.onlineOpen ? this.onlinePanel(code, status) : ""}`;
      this.overlay.querySelector("#playSolo")?.addEventListener("click", () => {
        titleClick("playSolo");
        this.sfx.ui();
        this.startSolo("vex");
      });
      this.overlay.querySelector("#playLocal")?.addEventListener("click", () => {
        titleClick("playLocal");
        this.sfx.ui();
        this.startCoop();
      });
      this.overlay.querySelector("#playOnline")?.addEventListener("click", () => {
        titleClick("playOnline");
        this.onlineOpen = true;
        this.sfx.ui();
        this.renderMenus();
      });
      this.overlay.querySelector("#playSettings")?.addEventListener("click", () => {
        this.settingsOpen = true;
        this.sfx.ui();
        this.renderMenus();
      });
      this.bindSettings();
      this.bindOnline();
      this.menuNav.focusDefault(this.overlay);
      return;
    }
    if (this.scene === "select") {
      this.scene = "title";
      this.renderMenus();
      return;
    }
    if (this.scene === "sanctuary") {
      const code = this.previewCode || this.net.code;
      const status = this.previewStatus || this.net.detail || (this.onlineRole === "host" ? "Waiting for partner…" : "");
      const hub = this.forgeOpen || this.onlineOpen || this.gearOpen
        ? ""
        : `<div class="menu"><div class="panel hub-panel">
          <h2>Sanctuary</h2>
          <div class="hub-actions">
            <button class="primary jumbo" id="descend">${SANCTUARY_BUTTONS[0]}</button>
            <button class="ghost jumbo" id="forgeBtn">${SANCTUARY_BUTTONS[1]}</button>
            <button class="ghost jumbo" id="onlineBtn">${SANCTUARY_BUTTONS[2]}</button>
            <button class="ghost jumbo" id="gearBtn">${SANCTUARY_BUTTONS[3]}</button>
          </div>
          <button class="ghost back-link" id="rechoose">Title</button>
        </div></div>`;
      this.overlay.innerHTML = `
        ${hub}
        ${this.forgeOpen ? this.forgePanel() : ""}
        ${this.gearOpen ? this.gearPanel() : ""}
        ${this.onlineOpen ? this.onlinePanel(code, status) : ""}`;
      this.overlay.querySelector("#descend")?.addEventListener("click", () => {
        this.forgeOpen = false;
        this.onlineOpen = false;
        this.gearOpen = false;
        this.beginRun();
      });
      this.overlay.querySelector("#rechoose")?.addEventListener("click", () => {
        this.scene = "title";
        this.forgeOpen = false;
        this.onlineOpen = false;
        this.gearOpen = false;
        this.renderMenus();
      });
      this.overlay.querySelector("#forgeBtn")?.addEventListener("click", () => {
        this.forgeOpen = !this.forgeOpen;
        this.onlineOpen = false;
        this.gearOpen = false;
        this.sfx.ui();
        this.renderMenus();
      });
      this.overlay.querySelector("#gearBtn")?.addEventListener("click", () => {
        this.gearOpen = !this.gearOpen;
        this.forgeOpen = false;
        this.onlineOpen = false;
        this.sfx.ui();
        this.renderMenus();
      });
      this.overlay.querySelector("#onlineBtn")?.addEventListener("click", () => {
        this.onlineOpen = !this.onlineOpen;
        this.forgeOpen = false;
        this.gearOpen = false;
        this.sfx.ui();
        this.renderMenus();
      });
      this.overlay.querySelector("#closeGear")?.addEventListener("click", () => {
        this.gearOpen = false;
        this.renderMenus();
      });
      this.bindForge();
      this.bindOnline();
      this.overlay.querySelectorAll("[data-weapon]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = (el as HTMLElement).dataset.weapon as WeaponId;
          this.chooseWeapon(WEAPONS[id].owner, id);
        });
      });
      this.overlay.querySelectorAll("[data-aspect]").forEach((el) => {
        el.addEventListener("click", () => {
          const id = (el as HTMLElement).dataset.aspect as AspectId;
          const owner = (el as HTMLElement).dataset.owner as CharId;
          this.aspects[owner] = this.aspects[owner] === id ? null : id;
          this.sfx.ui();
          this.renderMenus();
        });
      });
      this.renderer.hubWeapons = { ...this.loadout };
      return;
    }
    if (this.scene === "level" && this.onlineRole === "guest" && this.guestOffer?.kind !== "level") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>Waiting…</h2>
        </div></div>`;
      return;
    }
    if (this.scene === "level") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>Level ${this.world.progress.level}</h2>
          <div class="cards">
            ${this.upgradePicks
              .map(
                (pick) =>
                  `<button class="card gear" data-upgrade="${escapeHtml(pick.id)}"><em>${escapeHtml(pick.icon)}</em><strong>${escapeHtml(pick.name)}</strong><span>${escapeHtml(pick.stat)}</span></button>`,
              )
              .join("")}
          </div>
        </div></div>`;
      this.overlay.querySelectorAll("[data-upgrade]").forEach((el) => {
        el.addEventListener("click", () => this.pickUpgrade((el as HTMLElement).dataset.upgrade as UpgradeChoice["id"]));
      });
      return;
    }
    if (this.scene === "draft" && this.onlineRole === "guest" && this.guestOffer?.kind !== "boon") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>Host is picking</h2>
        </div></div>`;
      return;
    }
    if (this.scene === "draft" && this.onlineRole === "host" && this.draftOwner === "bram" && this.guestOffer) {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>Bram is choosing…</h2>
        </div></div>`;
      return;
    }
    if (this.scene === "draft") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>${this.draftOwner === "vex" ? "Vex" : "Bram"} pick</h2>
          <div class="cards">
            ${this.draftPicks
              .map((b) => {
                const rarity = boonRarity(b.id);
                const need = b.tag === "duo" ? duoNeedLine(b) : "";
                return `<button class="card ${rarity} ${boonKind(b.id)}" data-boon="${escapeHtml(b.id)}"><i class="boon-icon">${boonIcon(b.id)}</i><em>${boonKind(b.id) === "common" ? rarity : boonKind(b.id)}</em><strong>${escapeHtml(b.name)}</strong><span>${escapeHtml(b.desc)}</span>${need ? `<small>${escapeHtml(need)}</small>` : ""}</button>`;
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
          <h2>${escapeHtml(this.adapt?.telegraph ?? "Next floor")}</h2>
          <button class="primary jumbo" id="nextFloor">Continue</button>
        </div></div>`;
      this.overlay.querySelector("#nextFloor")?.addEventListener("click", () => this.continueAdapt());
      return;
    }
    if (this.scene === "story") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>Run over</h2>
          <button class="primary jumbo" id="backHub">Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#backHub")?.addEventListener("click", () => this.continueStory());
      return;
    }
    if (this.scene === "victory") {
      this.overlay.innerHTML = `
        <div class="menu"><div class="panel">
          <h2>You win</h2>
          <button class="primary jumbo" id="again">Sanctuary</button>
        </div></div>`;
      this.overlay.querySelector("#again")?.addEventListener("click", () => this.enterSanctuary());
    }
  }

  private forgePanel(): string {
    const heat = trialHeat(this.meta);
    const pairRow = (id: string) => {
      const pair = PERK_PAIRS.find((item) => item.id === id)!;
      const unlocked = this.meta.unlocked.includes(pair.id);
      const side = this.meta.choice[pair.id] === "b" ? "b" : "a";
      const cost = unlocked ? "Flip freely" : `${pair.costEmbers} Embers${pair.costCrowns ? ` · ${pair.costCrowns} Crown` : ""}`;
      return `<article class="forge-card">
        <p class="kicker">${pair.title}</p>
        <div class="perk-row">
          <button class="choice ${unlocked && side === "a" ? "selected" : ""}" data-perk="${pair.id}" data-side="a"><strong>${pair.a.name}</strong><span>${pair.a.blurb}</span></button>
          <button class="choice ${unlocked && side === "b" ? "selected" : ""}" data-perk="${pair.id}" data-side="b"><strong>${pair.b.name}</strong><span>${pair.b.blurb}</span></button>
        </div>
        <em>${cost}</em>
      </article>`;
    };
    const bonds = BOND_NODES.map((node) => {
      const owned = this.meta.bonds.includes(node.id);
      return `<button class="choice ${owned ? "selected" : ""}" data-bond="${node.id}"><strong>${node.name}</strong><span>${node.blurb}</span><em>${owned ? "Forged" : `${node.costEmbers} Embers${node.costCrowns ? ` · ${node.costCrowns} Crown` : ""}`}</em></button>`;
    }).join("");
    const trials = TRIALS.map((trial) => {
      const on = this.meta.trials.includes(trial.id);
      return `<button class="choice ${on ? "selected" : ""}" data-trial="${trial.id}"><strong>${trial.name}</strong><span>${trial.blurb}</span><em>Heat +${trial.heat}${on ? " · active" : ""}</em></button>`;
    }).join("");
    return `<div class="forge-sheet">
      <div class="forge-panel">
        <header>
          <h2>Bond Forge</h2>
          <p class="forge-meta">Embers ${this.meta.embers} · Crowns ${this.meta.crowns} · Heat ${heat}${this.forgeNote ? ` · ${this.forgeNote}` : ""}</p>
          <button class="ghost" id="closeForge">Close</button>
        </header>
        <div class="forge-cols">
          <section><h3>Perks</h3>${PERK_PAIRS.map((pair) => pairRow(pair.id)).join("")}</section>
          <section><h3>Bonds</h3><div class="forge-stack">${bonds}</div></section>
          <section><h3>Trials</h3><div class="forge-stack">${trials}</div><p class="heat-badge">Heat ${heat}</p></section>
        </div>
      </div>
    </div>`;
  }

  private gearPanel(): string {
    const card = (id: WeaponId) => {
      const w = WEAPONS[id];
      const on = this.loadout[w.owner] === id;
      return `<button class="choice ${on ? "selected" : ""}" data-weapon="${id}"><strong>${w.name}</strong><span>${w.style}</span></button>`;
    };
    return `<div class="forge-sheet">
      <div class="online-panel gear-panel">
        <h2>Gear</h2>
        <h3>Vex</h3>
        <div class="forge-stack">${(["sword", "twinblades", "glaive", "chakrams"] as WeaponId[]).map(card).join("")}</div>
        <h3>Bram</h3>
        <div class="forge-stack">${(["rifle", "aegis", "greathammer", "halberd"] as WeaponId[]).map(card).join("")}</div>
        <h3>Aspects</h3>
        <div class="forge-stack">${(["vex", "bram"] as CharId[])
          .flatMap((owner) =>
            aspectsFor(this.loadout[owner]).map((aspect) => {
              const on = this.aspects[owner] === aspect.id;
              return `<button class="choice ${on ? "selected" : ""}" data-aspect="${aspect.id}" data-owner="${owner}"><strong>${aspect.name}</strong><span>${aspect.desc}</span></button>`;
            }),
          )
          .join("")}</div>
        <button class="ghost" id="closeGear">Close</button>
      </div>
    </div>`;
  }

  private settingsPanel(): string {
    const row = (id: string, label: string, value: number, max = 1) =>
      `<label class="setting-row"><span>${label}</span><input type="range" min="0" max="${max}" step="0.01" data-setting="${id}" value="${value}" /><b>${value.toFixed(2)}</b></label>`;
    return `<div class="menu"><div class="panel settings-panel">
      <h2>Settings</h2>
      ${row("music", "Music", this.settings.music)}
      ${row("sfx", "SFX", this.settings.sfx)}
      ${row("ui", "UI", this.settings.ui)}
      ${row("deadzone", "Deadzone", this.settings.deadzone, 0.45)}
      <label class="setting-row"><span>Shake</span><input type="range" min="0" max="1.5" step="0.05" data-shake="${this.lookTune.shake}" value="${this.lookTune.shake}" /><b>${this.lookTune.shake.toFixed(2)}</b></label>
      <button class="choice ${this.settings.screenShake ? "selected" : ""}" data-toggle="screenShake">Screen shake</button>
      <button class="choice ${this.settings.damageNumbers ? "selected" : ""}" data-toggle="damageNumbers">Damage numbers</button>
      <button class="choice ${this.settings.reducedMotion ? "selected" : ""}" data-toggle="reducedMotion">Reduced motion</button>
      <button class="choice ${this.settings.colorblind ? "selected" : ""}" data-toggle="colorblind">Colorblind telegraphs</button>
      <button class="choice ${this.settings.holdGuard ? "selected" : ""}" data-toggle="holdGuard">Hold guard</button>
      <button class="choice ${this.settings.haptics ? "selected" : ""}" data-toggle="haptics">Haptics</button>
      <button class="choice ${this.settings.godMode ? "selected" : ""}" data-toggle="godMode">God Mode ${Math.round(godResist(true, this.settings.godFails) * 100)}%</button>
      <h3>Keys</h3>
      ${Object.entries(this.settings.keys)
        .map(([action, code]) => `<button class="choice" data-remap="${action}">${action}: ${this.remapWait === action ? "press a key" : code}</button>`)
        .join("")}
      <button class="ghost" id="closeSettings">Close</button>
    </div></div>`;
  }

  private bindSettings(): void {
    this.overlay.querySelector("#closeSettings")?.addEventListener("click", () => {
      this.settingsOpen = false;
      this.remapWait = null;
      this.renderMenus();
    });
    this.overlay.querySelectorAll("[data-remap]").forEach((el) => {
      el.addEventListener("click", () => {
        this.remapWait = (el as HTMLElement).dataset.remap ?? null;
        this.renderMenus();
      });
    });
    this.overlay.querySelectorAll("[data-toggle]").forEach((el) => {
      el.addEventListener("click", () => {
        const key = (el as HTMLElement).dataset.toggle as keyof GameSettings;
        const current = this.settings[key];
        if (typeof current === "boolean") {
          (this.settings[key] as boolean) = !current;
          saveSettings(this.settings, localStorage);
          if (key === "screenShake") this.setShakeScale(this.settings.screenShake ? Math.max(0.05, this.lookTune.shake || 1) : 0);
          this.renderMenus();
        }
      });
    });
    this.overlay.querySelector("[data-shake]")?.addEventListener("input", (ev) => {
      const input = ev.currentTarget as HTMLInputElement;
      const value = Number(input.value);
      if (!Number.isFinite(value)) return;
      this.settings.screenShake = value > 0;
      saveSettings(this.settings, localStorage);
      this.setShakeScale(value);
      const readout = input.parentElement?.querySelector("b");
      if (readout) readout.textContent = value.toFixed(2);
    });
    this.overlay.querySelectorAll("[data-setting]").forEach((el) => {
      el.addEventListener("input", () => {
        const key = (el as HTMLInputElement).dataset.setting as "music" | "sfx" | "ui" | "deadzone";
        const value = Number((el as HTMLInputElement).value);
        if (Number.isFinite(value)) {
          this.settings[key] = value;
          saveSettings(this.settings, localStorage);
          this.sfx.applySettings(this.settings);
          const readout = (el as HTMLElement).parentElement?.querySelector("b");
          if (readout) readout.textContent = value.toFixed(2);
        }
      });
    });
  }

  private onlinePanel(code: string, status: string): string {
    const room = this.onlineTab === "room";
    return `<div class="forge-sheet">
      <div class="online-panel">
        <h2>Online Co-op</h2>
        <div class="row">
          <button class="choice ${room ? "selected" : ""}" id="tabRoom">Host / Join</button>
          <button class="choice ${room ? "" : "selected"}" id="tabSdp">SDP fallback</button>
          <button class="ghost" id="closeOnline">Close</button>
        </div>
        ${
          room
            ? `<div class="room-code" id="roomCode">${escapeHtml(code || "------")}</div>
               <p class="status-line">${escapeHtml(status || "Host or join")}</p>
               <div class="row">
                 <button class="primary" id="hostRoom">Host Room</button>
                 <button class="ghost" id="copyCode">Copy</button>
                 <button class="ghost" id="copyInvite">Copy invite link</button>
                 <button class="ghost" id="shareInvite">Share invite</button>
               </div>
               <form class="join-row" id="joinForm">
                 <input id="joinCode" maxlength="6" placeholder="6-character code" autocomplete="off" />
                 <button class="primary" type="submit">Join as Bram</button>
               </form>`
            : `<label>Offer<textarea id="sdpOffer">${escapeHtml(this.sdpOffer)}</textarea></label>
               <label>Answer<textarea id="sdpAnswer">${escapeHtml(this.sdpAnswer)}</textarea></label>
               <div class="row">
                 <button class="primary" id="makeOffer">Create offer</button>
                 <button class="ghost" id="makeAnswer">Create answer</button>
                 <button class="ghost" id="takeAnswer">Apply answer</button>
               </div>
               <p class="status-line">${escapeHtml(status)}</p>`
        }
      </div>
    </div>`;
  }

  private bindForge(): void {
    this.overlay.querySelector("#closeForge")?.addEventListener("click", () => {
      this.forgeOpen = false;
      this.renderMenus();
    });
    this.overlay.querySelectorAll("[data-perk]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = (el as HTMLElement).dataset.perk ?? "";
        const side = (el as HTMLElement).dataset.side === "b" ? "b" : "a";
        const result = choosePerk(this.meta, id, side);
        this.meta = result.state;
        this.forgeNote = result.ok ? "" : "Need more Embers";
        saveMeta(this.meta, localStorage);
        this.sfx.ui();
        this.renderMenus();
      });
    });
    this.overlay.querySelectorAll("[data-bond]").forEach((el) => {
      el.addEventListener("click", () => {
        const result = buyBond(this.meta, (el as HTMLElement).dataset.bond ?? "");
        this.meta = result.state;
        this.forgeNote = result.ok ? "" : "Need more Embers";
        saveMeta(this.meta, localStorage);
        this.sfx.ui();
        this.renderMenus();
      });
    });
    this.overlay.querySelectorAll("[data-trial]").forEach((el) => {
      el.addEventListener("click", () => {
        this.meta = toggleTrial(this.meta, (el as HTMLElement).dataset.trial ?? "");
        this.forgeNote = "";
        saveMeta(this.meta, localStorage);
        this.sfx.ui();
        this.renderMenus();
      });
    });
  }

  private bindOnline(): void {
    this.overlay.querySelector("#tabRoom")?.addEventListener("click", () => {
      this.onlineTab = "room";
      this.renderMenus();
    });
    this.overlay.querySelector("#tabSdp")?.addEventListener("click", () => {
      this.onlineTab = "sdp";
      this.renderMenus();
    });
    this.overlay.querySelector("#closeOnline")?.addEventListener("click", () => {
      this.onlineOpen = false;
      this.renderMenus();
    });
    this.overlay.querySelector("#hostRoom")?.addEventListener("click", () => void this.hostRoom());
    this.overlay.querySelector("#copyCode")?.addEventListener("click", () => {
      const code = this.previewCode || this.net.code;
      if (code) void navigator.clipboard?.writeText(code).catch(() => undefined);
    });
    this.overlay.querySelector("#copyInvite")?.addEventListener("click", () => {
      const code = this.previewCode || this.net.code;
      if (code) void navigator.clipboard?.writeText(inviteUrl(code)).catch(() => undefined);
    });
    this.overlay.querySelector("#shareInvite")?.addEventListener("click", () => {
      const code = this.previewCode || this.net.code;
      if (!code) return;
      const url = inviteUrl(code);
      if (navigator.share) void navigator.share({ title: "Vex & Bram", url }).catch(() => undefined);
      else void navigator.clipboard?.writeText(url).catch(() => undefined);
    });
    this.overlay.querySelector("#joinForm")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const input = this.overlay.querySelector<HTMLInputElement>("#joinCode");
      void this.joinRoom(input?.value ?? "");
    });
    this.overlay.querySelector("#makeOffer")?.addEventListener("click", () => void this.makeOffer());
    this.overlay.querySelector("#makeAnswer")?.addEventListener("click", () => void this.makeAnswer());
    this.overlay.querySelector("#takeAnswer")?.addEventListener("click", () => void this.takeAnswer());
  }

  private async hostRoom(): Promise<void> {
    this.sfx.unlock();
    this.previewCode = "";
    this.previewStatus = "";
    const code = makeRoomCode();
    this.onlineRole = "host";
    this.mode = "online";
    this.p1Char = "vex";
    this.controlled = "vex";
    this.net.code = code;
    this.net.detail = "Opening room…";
    if (this.scene === "title") {
      this.scene = "sanctuary";
      this.onlineOpen = true;
    }
    this.renderMenus();
    const result = await this.net.host(code);
    if (!result.ok) this.previewStatus = `${result.detail} Try the SDP fallback tab.`;
    this.renderMenus();
  }

  private async joinRoom(raw: string): Promise<void> {
    this.sfx.unlock();
    const code = normalizeRoomCode(raw);
    if (!code) {
      this.previewStatus = "Enter the 6-character room code.";
      this.renderMenus();
      return;
    }
    this.previewCode = "";
    this.onlineRole = "guest";
    this.mode = "online";
    this.p1Char = "vex";
    this.controlled = "bram";
    this.net.detail = "Joining room…";
    if (this.scene === "title") {
      this.scene = "sanctuary";
      this.onlineOpen = true;
    }
    this.renderMenus();
    const result = await this.net.join(code);
    if (!result.ok) this.previewStatus = `${result.detail} Try the SDP fallback tab.`;
    this.renderMenus();
  }

  private async makeOffer(): Promise<void> {
    this.sfx.unlock();
    this.onlineRole = "host";
    this.mode = "online";
    this.controlled = "vex";
    this.sdpOffer = await this.net.createOffer();
    this.previewStatus = this.net.detail;
    this.renderMenus();
  }

  private async makeAnswer(): Promise<void> {
    const offer = this.overlay.querySelector<HTMLTextAreaElement>("#sdpOffer")?.value || this.sdpOffer;
    this.onlineRole = "guest";
    this.mode = "online";
    this.controlled = "bram";
    try {
      this.sdpAnswer = await this.net.acceptOffer(offer);
      this.previewStatus = this.net.detail;
    } catch {
      this.previewStatus = "That offer could not be read.";
    }
    this.renderMenus();
  }

  private async takeAnswer(): Promise<void> {
    const answer = this.overlay.querySelector<HTMLTextAreaElement>("#sdpAnswer")?.value || this.sdpAnswer;
    try {
      await this.net.acceptAnswer(answer);
      this.previewStatus = this.net.detail;
    } catch {
      this.previewStatus = "That answer could not be applied.";
    }
    this.renderMenus();
  }

  private sendGuestInput(): void {
    const intent = this.bramIntent(this.input.p1(this.world.players.bram, (x, y) => ({ x, y })));
    if (FEATURES.prediction) {
      predictStep(this.world.players.bram, intent, 0.016);
      this.pendingInputs.push({ seq: this.inputSeq + 1, intent: { ...intent }, dt: 0.016 });
    }
    if (FEATURES.pressQueue) {
      const packed = this.guestPress.pack(intent);
      this.net.send({ t: "input", seq: (this.inputSeq += 1), intent: packed.intent, presses: packed.presses });
      return;
    }
    const edged = this.edge(intent, this.prev.bram);
    this.prev.bram = { ...intent };
    this.net.send({ t: "input", seq: (this.inputSeq += 1), intent: edged });
  }

  private bramIntent(intent: Intent): Intent {
    intent.shield = this.input.keys.has("KeyK") || this.input.mouse.right;
    intent.ability = this.input.keys.has("KeyL");
    intent.pulse = this.input.keys.has("KeyR");
    intent.attack = this.input.mouse.down || this.input.keys.has("KeyJ");
    intent.dash = this.input.keys.has("KeyK") || this.input.mouse.right;
    intent.ping = this.input.keys.has(this.input.keysFor.ping ?? "KeyG");
    intent.attack = this.input.mouse.down || this.input.keys.has(this.input.keysFor.attack ?? "KeyJ");
    intent.dash = this.input.keys.has(this.input.keysFor.dash ?? "KeyK") || this.input.mouse.right;
    intent.ability = this.input.keys.has(this.input.keysFor.ability ?? "KeyL");
    intent.pulse = this.input.keys.has(this.input.keysFor.pulse ?? "KeyR");
    return intent;
  }

  private onNet(msg: NetMessage): void {
    if (msg.t === "input" && this.onlineRole === "host") {
      if (FEATURES.pressQueue) this.hostPress.ingest(msg.seq, msg.intent, msg.presses);
      else this.guestIntent = msg.intent;
    }
    if (msg.t === "draftPick" && this.onlineRole === "host" && this.guestOffer) {
      const offered = this.guestOffer.picks.map((pick) => pick.id);
      const turn = this.guestOffer.kind === "level" ? "bram" : this.draftOwner;
      if (acceptDraftPick({ owner: msg.owner, turn, offered, id: msg.id })) {
        const kind = this.guestOffer.kind;
        this.guestOffer = null;
        this.draftWait = 0;
        if (kind === "level") this.pickUpgrade(msg.id as UpgradeChoice["id"]);
        else this.pickBoon(msg.id);
      }
    }
    if (msg.t === "draftOffer" && this.onlineRole === "guest") {
      this.guestOffer = { owner: msg.owner, kind: msg.kind, picks: msg.picks };
      this.draftPicks = msg.picks.map((pick) => ({ id: pick.id, owner: "bram", name: pick.name, desc: pick.desc }));
      this.upgradePicks = msg.picks.map((pick) => ({
        id: pick.id as UpgradeChoice["id"],
        name: pick.name,
        stat: pick.desc,
        icon: "power",
      }));
      this.scene = msg.kind === "level" ? "level" : "draft";
      this.renderMenus();
    }
    if (msg.t === "ping") this.world.ping = { x: msg.x, y: msg.y, life: 3 };
    if (msg.t === "hello" && this.onlineRole === "host") this.net.detail = "Partner connected as Bram!";
    if (msg.t === "bye") this.net.connected = false;
    if (msg.t !== "snap" || this.onlineRole !== "guest") return;
    if (FEATURES.interpolation) this.snapBuf.push(msg.snap, performance.now());
    applySnapshot(this.world, msg.snap);
    if (FEATURES.prediction) {
      this.pendingInputs = reconcile(this.world.players.bram, msg.snap.players.bram, this.pendingInputs, msg.snap.guestSeq ?? 0);
    }
    const phase = msg.snap.phase;
    if (phase !== this.scene && (phase === "combat" || phase === "draft" || phase === "level" || phase === "adapt" || phase === "victory" || phase === "story" || phase === "sanctuary")) {
      this.scene = phase as Scene;
      this.floor = msg.snap.floor;
      this.renderMenus();
    }
    for (const ev of msg.snap.events) this.sfx.playEvent(ev);
  }

  private onNetStatus(): void {
    if (this.net.status === "connected") this.previewStatus = "";
    if (this.net.status === "disconnected") {
      this.guestIntent = emptyIntent();
      this.hostPress.reset();
    }
    if (this.onlineOpen || this.scene === "sanctuary" || this.scene === "title") this.renderMenus();
  }
}

