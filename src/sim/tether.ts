import type { Enemy, Vec2 } from "./types";

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq < 1e-8) return Math.hypot(apx, apy);
  let t = (apx * abx + apy * aby) / abLenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  return Math.hypot(p.x - cx, p.y - cy);
}

export function beamHitsEnemy(a: Vec2, b: Vec2, enemy: Enemy, beamWidth: number): boolean {
  if (enemy.hp <= 0) return false;
  return distToSegment({ x: enemy.x, y: enemy.y }, a, b) <= beamWidth + enemy.radius;
}

export function enemiesOnBeam(a: Vec2, b: Vec2, enemies: Enemy[], beamWidth: number): Enemy[] {
  return enemies.filter((e) => beamHitsEnemy(a, b, e, beamWidth));
}

export interface TetherResult {
  hitIds: number[];
}

export function applyTetherBeam(
  a: Vec2,
  b: Vec2,
  enemies: Enemy[],
  damage: number,
  beamWidth: number,
): TetherResult {
  const hitIds: number[] = [];
  for (const enemy of enemiesOnBeam(a, b, enemies, beamWidth)) {
    enemy.hp = Math.max(0, enemy.hp - damage);
    hitIds.push(enemy.id);
  }
  return { hitIds };
}
