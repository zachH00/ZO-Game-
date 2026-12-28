import type { CharId } from "./types";

export type WeaponId = "twinblades" | "glaive" | "chakrams" | "sword" | "aegis" | "greathammer" | "halberd" | "rifle";

export interface WeaponDef {
  id: WeaponId;
  owner: CharId;
  name: string;
  style: string;
  dash: string;
  special: string;
  guard: string;
  attackCd: number;
  range: number;
  damage: number;
  arc: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: "sword",
    owner: "vex",
    name: "Iron Sword",
    style: "Heavy slash · knockback",
    dash: "Dash cuts the pack",
    special: "Cleave hits in front",
    guard: "Stay mobile",
    attackCd: 0.28,
    range: 58,
    damage: 12,
    arc: 1.05,
  },
  twinblades: {
    id: "twinblades",
    owner: "vex",
    name: "Ember Twinblades",
    style: "Fast 3-hit slash",
    dash: "Dash leaves fire cut",
    special: "Cross-rend flurry",
    guard: "Stay mobile",
    attackCd: 0.2,
    range: 54,
    damage: 10,
    arc: 0.95,
  },
  glaive: {
    id: "glaive",
    owner: "vex",
    name: "Sunfire Glaive",
    style: "Wide arcs · whirlwind finish",
    dash: "Dash ends in fire ring",
    special: "Flaming shock-arc slam",
    guard: "Keep your reach",
    attackCd: 0.34,
    range: 82,
    damage: 14,
    arc: 1.42,
  },
  chakrams: {
    id: "chakrams",
    owner: "vex",
    name: "Cinder Chakrams",
    style: "Thrown discs that return",
    dash: "Dash recalls discs",
    special: "3-disc ricochet volley",
    guard: "Keep discs between",
    attackCd: 0.36,
    range: 160,
    damage: 9,
    arc: 0.4,
  },
  aegis: {
    id: "aegis",
    owner: "bram",
    name: "Aegis Kite Shield",
    style: "Shield bash · shockwave guard",
    dash: "Bash-step with parry",
    special: "Wide golden shockwave",
    guard: "Hold RMB: Block & Parry",
    attackCd: 0.42,
    range: 50,
    damage: 16,
    arc: 1.1,
  },
  greathammer: {
    id: "greathammer",
    owner: "bram",
    name: "Frostforged Greathammer",
    style: "Heavy slam · chill crack",
    dash: "Slow step · hard land",
    special: "Freezing glacial fissure",
    guard: "Guard frost nova",
    attackCd: 0.64,
    range: 64,
    damage: 26,
    arc: 0.85,
  },
  rifle: {
    id: "rifle",
    owner: "bram",
    name: "Flintlock",
    style: "Loud shot through a line",
    dash: "Dodge roll · short guard",
    special: "Wide shotgun Blast",
    guard: "Dodge raises brief guard",
    attackCd: 0.38,
    range: 220,
    damage: 11,
    arc: 0.22,
  },
  halberd: {
    id: "halberd",
    owner: "bram",
    name: "Runic Halberd",
    style: "Long thrusts · ward sweep",
    dash: "Thrust-step keeps range",
    special: "Narrow farther Shatter",
    guard: "Sweep back and Mark",
    attackCd: 0.4,
    range: 92,
    damage: 18,
    arc: 0.42,
  },
};

export const VEX_WEAPONS: WeaponId[] = ["sword", "twinblades", "glaive", "chakrams"];
export const BRAM_WEAPONS: WeaponId[] = ["rifle", "aegis", "greathammer", "halberd"];

export function weaponsFor(owner: CharId): WeaponId[] {
  return owner === "vex" ? VEX_WEAPONS : BRAM_WEAPONS;
}
