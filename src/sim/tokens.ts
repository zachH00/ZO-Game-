import { TOKENS, tokenPoolFor } from "../data/tunables";
import type { CharId, Enemy, EnemyKind } from "./types";

export function tokenPools(floor: number): { melee: number; ranged: number } {
  return tokenPoolFor(floor);
}

export function isBossKind(kind: EnemyKind): boolean {
  return kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "sovereign" || kind === "cinderWarden" || kind === "solis" || kind === "umbra";
}

export function tokenKindFor(kind: EnemyKind): "melee" | "ranged" {
  if (kind === "kilnSpitter" || kind === "mortarSplitter" || kind === "hexWeaver" || kind === "cinderMortar" || kind === "chainBinder") return "ranged";
  return "melee";
}

export function tokenCostFor(kind: EnemyKind, fromBehind: boolean): number {
  const heavy = kind === "mortarSplitter" || kind === "cinderMortar" || kind === "ironPhalanx";
  const base = heavy ? TOKENS.heavyCost : tokenKindFor(kind) === "ranged" ? TOKENS.rangedCost : TOKENS.meleeCost;
  return base + (fromBehind && !heavy ? TOKENS.behindExtra : 0);
}

export class AttackTokens {
  private used: Record<CharId, { melee: number; ranged: number }> = {
    vex: { melee: 0, ranged: 0 },
    bram: { melee: 0, ranged: 0 },
  };

  reset(): void {
    this.used.vex = { melee: 0, ranged: 0 };
    this.used.bram = { melee: 0, ranged: 0 };
  }

  claim(floor: number, hero: CharId, enemy: Enemy, fromBehind: boolean): boolean {
    if (isBossKind(enemy.kind)) return true;
    if (enemy.tokenHero) return true;
    const kind = tokenKindFor(enemy.kind);
    const cost = tokenCostFor(enemy.kind, fromBehind);
    const pool = tokenPoolFor(floor);
    const cap = kind === "melee" ? pool.melee : pool.ranged;
    const spend = Math.min(cost, cap);
    if (this.used[hero][kind] > 0 && this.used[hero][kind] + spend > cap) return false;
    if (this.used[hero][kind] === 0 && spend > cap) return false;
    this.used[hero][kind] += spend;
    enemy.tokenCost = spend;
    enemy.tokenHero = hero;
    enemy.tokenKind = kind;
    return true;
  }

  release(enemy: Enemy): void {
    if (!enemy.tokenHero || !enemy.tokenKind || !enemy.tokenCost) return;
    const hero = enemy.tokenHero;
    this.used[hero][enemy.tokenKind] = Math.max(0, this.used[hero][enemy.tokenKind] - enemy.tokenCost);
    enemy.tokenHero = null;
    enemy.tokenKind = null;
    enemy.tokenCost = 0;
  }

  releaseDead(enemies: Enemy[]): void {
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || enemy.stunned > 0) this.release(enemy);
    }
  }
}
