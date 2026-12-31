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
  { tier: 1, name: "Iron Sword", damage: 13, reach: 60, blurb: "13 dmg" },
  { tier: 2, name: "Steel Blade", damage: 16, reach: 63, blurb: "16 dmg" },
  { tier: 3, name: "Knight Sword", damage: 21, reach: 68, blurb: "21 dmg" },
  { tier: 4, name: "Rune Cleaver", damage: 27, reach: 74, blurb: "27 dmg" },
  { tier: 5, name: "Emberbrand", damage: 34, reach: 80, blurb: "34 dmg" },
];

export const GUN_TIERS: GearTier[] = [
  { tier: 1, name: "Flintlock", damage: 13, reach: 220, blurb: "13 dmg" },
  { tier: 2, name: "Hunter Rifle", damage: 17, reach: 245, blurb: "17 dmg" },
  { tier: 3, name: "Repeater", damage: 22, reach: 265, blurb: "22 dmg" },
  { tier: 4, name: "Scatter Cannon", damage: 27, reach: 236, blurb: "27 dmg" },
  { tier: 5, name: "Ember Cannon", damage: 33, reach: 285, blurb: "33 dmg" },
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

function gearPick(state: ProgressState): UpgradeChoice | null {
  const swordOpen = state.swordTier < SWORD_TIERS.length;
  const gunOpen = state.gunTier < GUN_TIERS.length;
  if (!swordOpen && !gunOpen) return null;
  const preferGun = gunOpen && (!swordOpen || state.gunTier < state.swordTier || (state.gunTier === state.swordTier && state.level % 2 === 0));
  if (preferGun) {
    const next = gunGear(state.gunTier + 1);
    return { id: "gun", name: next.name, stat: `${next.damage} dmg · farther shot`, icon: "gun" };
  }
  const next = swordGear(state.swordTier + 1);
  return { id: "sword", name: next.name, stat: `${next.damage} dmg · farther slash`, icon: "sword" };
}

export function levelChoices(state: ProgressState): UpgradeChoice[] {
  const stats: UpgradeChoice[] = [
    { id: "vitality", name: "+24 HP", stat: "Both heroes tougher", icon: "heart" },
    { id: "dash", name: "Quick Dash", stat: "Faster dash recover", icon: "dash" },
    { id: "power", name: "Heavy Hits", stat: "+18% damage", icon: "power" },
  ];
  const picks: UpgradeChoice[] = [];
  const gear = gearPick(state);
  if (gear) picks.push(gear);
  const start = Math.max(0, state.level - 2) % stats.length;
  for (let i = 0; i < stats.length && picks.length < 3; i++) {
    picks.push(stats[(start + i) % stats.length]!);
  }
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

export function difficultyMul(floor: number, room: number, level: number): { hp: number; speed: number; count: number; damage: number } {
  const tooth = room <= 2 ? 0.78 : room <= 5 ? 0.92 : room <= 8 ? 1.02 : room <= 11 ? 1.1 : 1.16;
  const climb = 1 + (floor - 1) * 0.14;
  return {
    hp: tooth * climb + (level - 1) * 0.06,
    speed: 0.9 + (floor - 1) * 0.05 + Math.max(0, room - 1) * 0.025 + (level - 1) * 0.02,
    count: Math.min(3, (room >= 3 ? 1 : 0) + Math.max(0, floor - 2) + Math.floor((level - 1) / 3)),
    damage: tooth * (0.92 + (floor - 1) * 0.06),
  };
}

export function xpForKill(kind: string, boss: boolean): number {
  if (boss) return 36;
  if (kind === "cinderWarden" || kind === "ironPhalanx" || kind === "hexWeaver") return 14;
  return 8;
}

export function weaponDps(damage: number, attackCd: number): number {
  return damage / Math.max(0.05, attackCd);
}
