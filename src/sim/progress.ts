import type { CharId } from "./types";

export interface XpOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
}

export interface GearTier {
  tier: number;
  name: string;
  damage: number;
  reach: number;
  blurb: string;
}

export const SWORD_TIERS: GearTier[] = [
  { tier: 1, name: "Iron Sword", damage: 12, reach: 58, blurb: "12 dmg" },
  { tier: 2, name: "Steel Blade", damage: 18, reach: 64, blurb: "18 dmg" },
  { tier: 3, name: "Knight Sword", damage: 26, reach: 70, blurb: "26 dmg" },
  { tier: 4, name: "Rune Cleaver", damage: 36, reach: 78, blurb: "36 dmg" },
  { tier: 5, name: "Emberbrand", damage: 48, reach: 86, blurb: "48 dmg" },
];

export const GUN_TIERS: GearTier[] = [
  { tier: 1, name: "Flintlock", damage: 11, reach: 220, blurb: "11 dmg" },
  { tier: 2, name: "Hunter Rifle", damage: 17, reach: 250, blurb: "17 dmg" },
  { tier: 3, name: "Repeater", damage: 24, reach: 270, blurb: "24 dmg" },
  { tier: 4, name: "Scatter Cannon", damage: 32, reach: 240, blurb: "32 dmg" },
  { tier: 5, name: "Ember Cannon", damage: 44, reach: 290, blurb: "44 dmg" },
];

export interface UpgradeChoice {
  id: "sword" | "gun" | "vitality" | "dash" | "power";
  name: string;
  stat: string;
  icon: "sword" | "gun" | "heart" | "dash" | "power";
}

export interface ProgressState {
  level: number;
  xp: number;
  pending: number;
  swordTier: number;
  gunTier: number;
  dashRank: number;
  powerRank: number;
  hpRank: number;
}

export function freshProgress(): ProgressState {
  return { level: 1, xp: 0, pending: 0, swordTier: 1, gunTier: 1, dashRank: 0, powerRank: 0, hpRank: 0 };
}

export function xpToNext(level: number): number {
  return 28 + (level - 1) * 16;
}

export function swordGear(tier: number): GearTier {
  return SWORD_TIERS[Math.max(0, Math.min(SWORD_TIERS.length - 1, tier - 1))]!;
}

export function gunGear(tier: number): GearTier {
  return GUN_TIERS[Math.max(0, Math.min(GUN_TIERS.length - 1, tier - 1))]!;
}

export function addXp(state: ProgressState, amount: number): ProgressState {
  const next = { ...state, xp: state.xp + Math.max(0, amount) };
  while (next.xp >= xpToNext(next.level)) {
    next.xp -= xpToNext(next.level);
    next.level += 1;
    next.pending += 1;
  }
  return next;
}

export function levelChoices(state: ProgressState): UpgradeChoice[] {
  const picks: UpgradeChoice[] = [];
  if (state.swordTier < SWORD_TIERS.length) {
    const next = swordGear(state.swordTier + 1);
    picks.push({ id: "sword", name: next.name, stat: `${next.damage} dmg · farther slash`, icon: "sword" });
  }
  if (state.gunTier < GUN_TIERS.length) {
    const next = gunGear(state.gunTier + 1);
    picks.push({ id: "gun", name: next.name, stat: `${next.damage} dmg · farther shot`, icon: "gun" });
  }
  picks.push({ id: "vitality", name: "+24 HP", stat: "Both heroes tougher", icon: "heart" });
  picks.push({ id: "dash", name: "Quick Dash", stat: "Faster dash recover", icon: "dash" });
  picks.push({ id: "power", name: "Heavy Hits", stat: "+18% damage", icon: "power" });
  return picks.slice(0, 3);
}

export function applyUpgrade(state: ProgressState, id: UpgradeChoice["id"]): ProgressState {
  const next = { ...state, pending: Math.max(0, state.pending - 1) };
  if (id === "sword") next.swordTier = Math.min(SWORD_TIERS.length, next.swordTier + 1);
  if (id === "gun") next.gunTier = Math.min(GUN_TIERS.length, next.gunTier + 1);
  if (id === "vitality") next.hpRank += 1;
  if (id === "dash") next.dashRank += 1;
  if (id === "power") next.powerRank += 1;
  return next;
}

export function gearDamageMul(state: ProgressState, owner: CharId): number {
  const gear = owner === "vex" ? swordGear(state.swordTier) : gunGear(state.gunTier);
  const base = owner === "vex" ? SWORD_TIERS[0]!.damage : GUN_TIERS[0]!.damage;
  return (gear.damage / base) * (1 + state.powerRank * 0.18);
}

export function dashCdMul(state: ProgressState): number {
  return Math.max(0.55, 1 - state.dashRank * 0.12);
}

export function difficultyMul(floor: number, room: number, level: number): { hp: number; speed: number; count: number } {
  return {
    hp: 1 + (floor - 1) * 0.38 + (room - 1) * 0.08 + (level - 1) * 0.14,
    speed: 1 + (floor - 1) * 0.1 + (level - 1) * 0.045,
    count: Math.min(4, Math.floor((level - 1) / 2) + Math.max(0, floor - 1)),
  };
}

export function xpForKill(kind: string, boss: boolean): number {
  if (boss) return 36;
  if (kind === "cinderWarden" || kind === "ironPhalanx" || kind === "hexWeaver") return 14;
  return 8;
}
