import { SPACING } from "../data/tunables";
import { clamp, dist, norm } from "./combat";
import type { CharId, Enemy, Player } from "./types";

const ARENA = { minX: 70, maxX: 1210, minY: 90, maxY: 640 };

export function slotAngle(index: number): number {
  return (index / SPACING.slots) * Math.PI * 2;
}

export function slotPoint(hero: Player, index: number, ranged: boolean): { x: number; y: number } {
  const r = ranged ? SPACING.rangedRadius : SPACING.meleeRadius;
  const a = slotAngle(index);
  return {
    x: clamp(hero.x + Math.cos(a) * r, ARENA.minX, ARENA.maxX),
    y: clamp(hero.y + Math.sin(a) * r, ARENA.minY, ARENA.maxY),
  };
}

function flankScore(hero: Player, index: number): number {
  const a = slotAngle(index);
  let diff = Math.abs(a - (hero.facing + Math.PI));
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff;
}

export function reserveSlots(enemies: Enemy[], heroes: Record<CharId, Player>): void {
  const taken = new Map<string, Set<number>>();
  const living = enemies.filter((e) => e.hp > 0).slice().sort((a, b) => a.id - b.id);
  for (const enemy of living) {
    enemy.surroundSlot = -1;
  }
  for (const enemy of living) {
    const living = (["vex", "bram"] as CharId[]).filter((id) => heroes[id].state === "alive");
    if (!living.length) continue;
    const preferred = enemy.tokenHero && heroes[enemy.tokenHero].state === "alive" ? enemy.tokenHero : living.slice().sort((a, b) => dist(enemy, heroes[a]) - dist(enemy, heroes[b]))[0]!;
    const targetId: CharId = preferred;
    const hero = heroes[targetId];
    const key = targetId;
    if (!taken.has(key)) taken.set(key, new Set());
    const used = taken.get(key)!;
    const flank = enemy.kind === "riftStalker" || enemy.kind === "shieldedRusher";
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < SPACING.slots; i++) {
      if (used.has(i)) continue;
      const point = slotPoint(hero, i, enemy.kind === "kilnSpitter" || enemy.kind === "cinderMortar" || enemy.kind === "mortarSplitter");
      const score = dist(enemy, point) + (flank ? flankScore(hero, i) * 40 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best >= 0) {
      used.add(best);
      enemy.surroundSlot = best;
      enemy.surroundHero = targetId;
    }
  }
}

export function steerToSlot(enemy: Enemy, hero: Player, speed: number, dt: number, ranged: boolean): void {
  const slot = enemy.surroundSlot ?? 0;
  const point = slotPoint(hero, Math.max(0, slot), ranged);
  const d = dist(enemy, point);
  const n = norm(point.x - enemy.x, point.y - enemy.y);
  const pace = d < SPACING.arriveSlow ? speed * Math.max(0.15, d / SPACING.arriveSlow) : speed;
  enemy.x += n.x * pace * dt;
  enemy.y += n.y * pace * dt;
}

export function separateEnemies(enemies: Enemy[]): void {
  const live = enemies.filter((e) => e.hp > 0);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]!;
      const b = live[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius + SPACING.separatePad;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        a.x = clamp(a.x - (dx / d) * push, ARENA.minX, ARENA.maxX);
        a.y = clamp(a.y - (dy / d) * push, ARENA.minY, ARENA.maxY);
        b.x = clamp(b.x + (dx / d) * push, ARENA.minX, ARENA.maxX);
        b.y = clamp(b.y + (dy / d) * push, ARENA.minY, ARENA.maxY);
      } else if (d === 0) {
        a.x = clamp(a.x - 6, ARENA.minX, ARENA.maxX);
        b.x = clamp(b.x + 6, ARENA.minX, ARENA.maxX);
      }
    }
  }
}
