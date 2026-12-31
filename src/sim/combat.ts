import type { CharId, Enemy, EnemyKind, Player, Vec2 } from "./types";

export function createEnemy(opts: {
  id: number;
  x: number;
  y: number;
  hp: number;
  radius?: number;
  kind?: EnemyKind;
}): Enemy {
  const hp = opts.hp;
  return {
    id: opts.id,
    kind: opts.kind ?? "ashWretch",
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    radius: opts.radius ?? 16,
    hp,
    maxHp: hp,
    marked: false,
    markTimer: 0,
    chilled: 0,
    brittle: 0,
    burn: 0,
    frost: 0,
    vulnerable: 0,
    stunned: 0,
    attackCd: 0.6,
    telegraph: 0,
    facing: 0,
    shielded: opts.kind === "shieldedRusher",
    phase: 1,
    pattern: 0,
    surroundSlot: -1,
    surroundHero: null,
    tokenHero: null,
    tokenKind: null,
    tokenCost: 0,
    elite: null,
    recover: 0,
  };
}

export function createPlayer(
  id: CharId,
  opts: { x: number; y: number; hp: number; maxHp: number },
): Player {
  return {
    id,
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    hp: opts.hp,
    maxHp: opts.maxHp,
    radius: id === "bram" ? 18 : 14,
    facing: 0,
    state: opts.hp <= 0 ? "soulBleed" : "alive",
    bleedTimer: 0,
    reviveProgress: 0,
    dashTimer: 0,
    dashCd: 0,
    iframe: 0,
    attackCd: 0,
    combo: 0,
    abilityCd: 0,
    pulseCd: 0,
    shieldUp: false,
    parryWindow: 0,
    hurtFlash: 0,
    dashBuf: 0,
    abilityBuf: 0,
    attackBuf: 0,
    chargeHold: 0,
    attackHeld: false,
  };
}

export function applyMark(enemy: Enemy, duration: number): void {
  enemy.marked = true;
  enemy.markTimer = Math.max(enemy.markTimer, duration);
}

export function tickMarks(enemies: Enemy[], dt: number): void {
  for (const enemy of enemies) {
    if (!enemy.marked) continue;
    enemy.markTimer -= dt;
    if (enemy.markTimer <= 0) {
      enemy.marked = false;
      enemy.markTimer = 0;
    }
  }
}

export interface ShatterOpts {
  baseDamage: number;
  markedBurst: number;
  stunSeconds: number;
}

export interface ShatterResult {
  hitIds: number[];
  detonatedIds: number[];
}

export function shatterSlam(
  origin: Vec2,
  radius: number,
  enemies: Enemy[],
  opts: ShatterOpts,
): ShatterResult {
  const hitIds: number[] = [];
  const detonatedIds: number[] = [];
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - origin.x;
    const dy = enemy.y - origin.y;
    if (dx * dx + dy * dy > (radius + enemy.radius) * (radius + enemy.radius)) continue;
    hitIds.push(enemy.id);
    enemy.hp -= opts.baseDamage;
    if (enemy.marked) {
      const boss = enemy.kind === "kilnHeart" || enemy.kind === "ossuaryHeart" || enemy.kind === "sovereign" || enemy.kind === "cinderWarden" || enemy.kind === "solis" || enemy.kind === "umbra";
      enemy.hp -= boss ? Math.min(opts.markedBurst, enemy.maxHp * 0.16) : opts.markedBurst;
      enemy.stunned = Math.max(enemy.stunned, opts.stunSeconds);
      enemy.marked = false;
      enemy.markTimer = 0;
      detonatedIds.push(enemy.id);
    }
    if (enemy.hp < 0) enemy.hp = 0;
  }
  return { hitIds, detonatedIds };
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function norm(x: number, y: number): Vec2 {
  const l = Math.hypot(x, y);
  if (l < 1e-6) return { x: 0, y: 0 };
  return { x: x / l, y: y / l };
}
