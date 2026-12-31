import type { Intent } from "../input/input";
import { emptyIntent } from "../input/input";
import type { Enemy, Player } from "../sim/types";
import { isPressCounts, type PressCounts } from "./pressQueue";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(rng: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += ALPHABET[Math.floor(rng() * ALPHABET.length)] ?? "K";
  return code;
}

export function peerIdFor(code: string): string {
  return `vb${code}`;
}

export function normalizeRoomCode(raw: string): string | null {
  const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 6) return null;
  return code;
}

export type PartnerDriver = "human" | "remote" | "ai";

export function partnerDriver(opts: { mode: "solo" | "coop" | "online"; connected: boolean }): PartnerDriver {
  if (opts.mode === "coop") return "human";
  if (opts.mode === "online") return opts.connected ? "remote" : "ai";
  return "ai";
}

export interface SnapPlayer {
  id: "vex" | "bram";
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: number;
  state: Player["state"];
  attackCd: number;
  dashTimer: number;
  shieldUp: boolean;
  combo: number;
  hurtFlash: number;
  iframe: number;
}

export interface SnapEnemy {
  id: number;
  kind: Enemy["kind"];
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  facing: number;
  telegraph: number;
  shielded: boolean;
  phase: number;
  pattern: number;
  stunned: number;
  marked: boolean;
  burn: number;
  frost: number;
  vulnerable: number;
  attackCd: number;
  elite?: string | null;
  recover?: number;
}

export interface SnapEvent {
  type: string;
  cue?: string;
  weight?: number;
}

export interface SnapProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hostile: boolean;
}

export interface SnapHazard {
  x: number;
  y: number;
  r: number;
  telegraph: number;
  active: number;
}

export interface DraftPickCard {
  id: string;
  name: string;
  desc: string;
}

export interface Snapshot {
  phase: string;
  floor: number;
  room: number;
  time: number;
  shake: number;
  shakeX: number;
  shakeY: number;
  flaskCharges: number;
  flaskMax: number;
  embers: number;
  boss: boolean;
  weapons: { vex: string; bram: string };
  evolved: { vex: string | null; bram: string | null };
  progress?: { level: number; xp: number; pending: number; swordTier: number; gunTier: number; dashRank: number; powerRank: number; hpRank: number };
  players: { vex: SnapPlayer; bram: SnapPlayer };
  enemies: SnapEnemy[];
  events: SnapEvent[];
  outcome: string;
  guestSeq?: number;
  projectiles?: SnapProjectile[];
  hazards?: SnapHazard[];
  ping?: { x: number; y: number; life: number } | null;
  twinSweepWindup?: number;
  chargeMeter?: number;
}

export interface SnapshotSource {
  floor: number;
  room: number;
  time: number;
  shake: number;
  shakeX: number;
  shakeY: number;
  boss: boolean;
  flask: { charges: number; maxCharges: number };
  revive: { soulEmbers: number };
  weapons: { vex: string; bram: string };
  evolved: { vex: string | null; bram: string | null };
  progress?: { level: number; xp: number; pending: number; swordTier: number; gunTier: number; dashRank: number; powerRank: number; hpRank: number };
  players: { vex: Player; bram: Player };
  enemies: Enemy[];
  events: SnapEvent[];
  projectiles?: { x: number; y: number; vx: number; vy: number; r: number; hostile: boolean }[];
  hazards?: { x: number; y: number; r: number; telegraph: number; active: number }[];
  guestSeq?: number;
  ping?: { x: number; y: number; life: number } | null;
  twinSweepWindup?: number;
  chargeMeter?: number;
  outcome(): string;
}

export type NetMessage =
  | { t: "hello"; name: string }
  | { t: "input"; seq: number; intent: Intent; presses?: PressCounts }
  | { t: "snap"; snap: Snapshot }
  | { t: "bye" }
  | { t: "draftOffer"; owner: "vex" | "bram"; kind: "boon" | "level"; picks: DraftPickCard[] }
  | { t: "draftPick"; owner: "vex" | "bram"; id: string }
  | { t: "ping"; x: number; y: number };

function packPlayer(p: Player): SnapPlayer {
  return {
    id: p.id,
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    hp: p.hp,
    maxHp: p.maxHp,
    facing: p.facing,
    state: p.state,
    attackCd: p.attackCd,
    dashTimer: p.dashTimer,
    shieldUp: p.shieldUp,
    combo: p.combo,
    hurtFlash: p.hurtFlash,
    iframe: p.iframe,
  };
}

function packEnemy(e: Enemy): SnapEnemy {
  return {
    id: e.id,
    kind: e.kind,
    x: e.x,
    y: e.y,
    vx: e.vx,
    vy: e.vy,
    hp: e.hp,
    maxHp: e.maxHp,
    radius: e.radius,
    facing: e.facing,
    telegraph: e.telegraph,
    shielded: e.shielded,
    phase: e.phase,
    pattern: e.pattern,
    stunned: e.stunned,
    marked: e.marked,
    burn: e.burn,
    frost: e.frost,
    vulnerable: e.vulnerable,
    attackCd: e.attackCd,
    elite: e.elite ?? null,
    recover: e.recover ?? 0,
  };
}

export function buildSnapshot(world: SnapshotSource, phase: string): Snapshot {
  return {
    phase,
    floor: world.floor,
    room: world.room,
    time: world.time,
    shake: world.shake,
    shakeX: world.shakeX,
    shakeY: world.shakeY,
    flaskCharges: world.flask.charges,
    flaskMax: world.flask.maxCharges,
    embers: world.revive.soulEmbers,
    boss: world.boss,
    weapons: { vex: world.weapons.vex, bram: world.weapons.bram },
    evolved: { vex: world.evolved.vex, bram: world.evolved.bram },
    progress: world.progress,
    players: { vex: packPlayer(world.players.vex), bram: packPlayer(world.players.bram) },
    enemies: world.enemies.map(packEnemy),
    events: world.events.map((ev) => ({ type: ev.type, cue: ev.cue, weight: ev.weight })),
    outcome: world.outcome(),
    guestSeq: world.guestSeq ?? 0,
    projectiles: (world.projectiles ?? []).map((shot) => ({ x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, r: shot.r, hostile: shot.hostile })),
    hazards: (world.hazards ?? []).map((hazard) => ({ x: hazard.x, y: hazard.y, r: hazard.r, telegraph: hazard.telegraph, active: hazard.active })),
    ping: world.ping ?? null,
    twinSweepWindup: world.twinSweepWindup ?? 0,
    chargeMeter: world.chargeMeter ?? 3,
  };
}

export interface SnapshotTarget {
  floor: number;
  room: number;
  time: number;
  shake: number;
  shakeX: number;
  shakeY: number;
  boss: boolean;
  flask: { charges: number; maxCharges: number };
  revive: { soulEmbers: number };
  weapons: { vex: string; bram: string };
  evolved: { vex: string | null; bram: string | null };
  progress?: { level: number; xp: number; pending: number; swordTier: number; gunTier: number; dashRank: number; powerRank: number; hpRank: number };
  players: { vex: Player; bram: Player };
  enemies: Enemy[];
  events: SnapEvent[];
  nextId: number;
  projectiles?: { x: number; y: number; vx: number; vy: number; r: number; damage: number; life: number; from: "enemy" | "vex" | "parry"; hostile: boolean }[];
  hazards?: { x: number; y: number; r: number; telegraph: number; active: number; damage: number }[];
  guestSeq?: number;
  ping?: { x: number; y: number; life: number } | null;
  twinSweepWindup?: number;
  chargeMeter?: number;
}

export function applySnapshot(world: SnapshotTarget, snap: Snapshot): void {
  world.floor = snap.floor;
  world.room = snap.room;
  world.time = snap.time;
  world.shake = snap.shake;
  world.shakeX = snap.shakeX;
  world.shakeY = snap.shakeY;
  world.boss = snap.boss;
  world.flask.charges = snap.flaskCharges;
  world.flask.maxCharges = snap.flaskMax;
  world.revive.soulEmbers = snap.embers;
  world.weapons.vex = snap.weapons.vex;
  world.weapons.bram = snap.weapons.bram;
  world.evolved.vex = snap.evolved.vex;
  world.evolved.bram = snap.evolved.bram;
  if (snap.progress && world.progress) world.progress = { ...snap.progress };
  Object.assign(world.players.vex, snap.players.vex);
  Object.assign(world.players.bram, snap.players.bram);
  const live = new Set(snap.enemies.map((e) => e.id));
  world.enemies = world.enemies.filter((e) => live.has(e.id));
  for (const packed of snap.enemies) {
    const cur = world.enemies.find((e) => e.id === packed.id);
    if (cur) {
      Object.assign(cur, packed);
    } else {
      world.enemies.push({
        ...packed,
        markTimer: 0,
        chilled: 0,
        brittle: 0,
      });
      world.nextId = Math.max(world.nextId, packed.id + 1);
    }
  }
  world.events = snap.events.map((ev) => ({ ...ev }));
  if (snap.guestSeq !== undefined) world.guestSeq = snap.guestSeq;
  if (snap.ping !== undefined) world.ping = snap.ping;
  if (snap.twinSweepWindup !== undefined) world.twinSweepWindup = snap.twinSweepWindup;
  if (snap.chargeMeter !== undefined) world.chargeMeter = snap.chargeMeter;
  if (snap.projectiles && world.projectiles) {
    world.projectiles = snap.projectiles.map((shot) => ({
      x: shot.x,
      y: shot.y,
      vx: shot.vx,
      vy: shot.vy,
      r: shot.r,
      damage: 0,
      life: 1,
      from: shot.hostile ? "enemy" : "vex",
      hostile: shot.hostile,
    }));
  }
  if (snap.hazards && world.hazards) {
    world.hazards = snap.hazards.map((hazard) => ({ ...hazard, damage: 0 }));
  }
}

function isIntent(value: unknown): value is Intent {
  if (!value || typeof value !== "object") return false;
  const o = value as Partial<Intent>;
  return typeof o.mx === "number" && typeof o.my === "number" && typeof o.attack === "boolean" && typeof o.shield === "boolean";
}

function isOwner(value: unknown): value is "vex" | "bram" {
  return value === "vex" || value === "bram";
}

const MAX_CARD_FIELD = 160;

function isCardField(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_CARD_FIELD;
}

function readDraftCards(value: unknown): DraftPickCard[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 8) return null;
  const picks: DraftPickCard[] = [];
  for (const card of value) {
    if (!card || typeof card !== "object") return null;
    const item = card as Partial<DraftPickCard>;
    if (!isCardField(item.id) || !isCardField(item.name) || !isCardField(item.desc)) return null;
    picks.push({ id: item.id, name: item.name, desc: item.desc });
  }
  return picks;
}

export function acceptDraftPick(opts: { owner: "vex" | "bram"; turn: "vex" | "bram"; offered: string[]; id: string }): boolean {
  if (opts.owner !== "bram") return false;
  if (opts.turn !== "bram") return false;
  return opts.offered.includes(opts.id);
}

export function parseNetMessage(raw: string): NetMessage | null {
  try {
    const value = JSON.parse(raw) as Partial<NetMessage> & { intent?: unknown; snap?: Snapshot; presses?: unknown; picks?: unknown; x?: unknown; y?: unknown; kind?: unknown; id?: unknown; owner?: unknown };
    if (!value || typeof value !== "object" || typeof value.t !== "string") return null;
    if (value.t === "bye") return { t: "bye" };
    if (value.t === "hello" && typeof value.name === "string") return { t: "hello", name: value.name };
    if (value.t === "input" && typeof value.seq === "number" && isIntent(value.intent)) {
      const presses = isPressCounts(value.presses) ? value.presses : undefined;
      return { t: "input", seq: value.seq, intent: { ...emptyIntent(), ...value.intent }, presses };
    }
    if (value.t === "snap" && value.snap && typeof value.snap === "object" && value.snap.players) return { t: "snap", snap: value.snap };
    if (value.t === "draftOffer" && isOwner(value.owner) && (value.kind === "boon" || value.kind === "level")) {
      const picks = readDraftCards(value.picks);
      if (!picks) return null;
      return { t: "draftOffer", owner: value.owner, kind: value.kind, picks };
    }
    if (value.t === "draftPick" && isOwner(value.owner) && isCardField(value.id)) {
      return { t: "draftPick", owner: value.owner, id: value.id };
    }
    if (value.t === "ping" && typeof value.x === "number" && typeof value.y === "number") return { t: "ping", x: value.x, y: value.y };
    return null;
  } catch {
    return null;
  }
}

export function encodeNetMessage(msg: NetMessage): string {
  return JSON.stringify(msg);
}
