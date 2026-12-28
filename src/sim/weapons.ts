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
    style: "A heavy sword slash with knockback.",
    dash: "Dash cuts through the pack.",
    special: "Cleave hits everything in front.",
    guard: "Stay mobile.",
    attackCd: 0.28,
    range: 58,
    damage: 12,
    arc: 1.05,
  },
  twinblades: {
    id: "twinblades",
    owner: "vex",
    name: "Ember Twinblades",
    style: "Rapid 3-hit melee flurry with a fast dash-cut.",
    dash: "Dash leaves a blazing afterimage slash.",
    special: "Special triggers a rapid cross-rend flurry.",
    guard: "Vex has no guard. Stay mobile.",
    attackCd: 0.2,
    range: 54,
    damage: 10,
    arc: 0.95,
  },
  glaive: {
    id: "glaive",
    owner: "vex",
    name: "Sunfire Glaive",
    style: "Wide sweeping polearm arcs. The third hit is a whirlwind cleave.",
    dash: "Dash ends in a sweeping fire-ring lunge.",
    special: "Special slams a flaming polearm shock-arc.",
    guard: "Reach is the defense. Do not trade in close.",
    attackCd: 0.34,
    range: 82,
    damage: 14,
    arc: 1.42,
  },
  chakrams: {
    id: "chakrams",
    owner: "vex",
    name: "Cinder Chakrams",
    style: "Mid-range twin discs that pierce on the way out and return.",
    dash: "Dash snaps airborne chakrams home in an ember recall.",
    special: "Special fans a 3-chakram ricochet volley.",
    guard: "Keep the discs between you and the pack.",
    attackCd: 0.36,
    range: 160,
    damage: 9,
    arc: 0.4,
  },
  aegis: {
    id: "aegis",
    owner: "bram",
    name: "Aegis Kite Shield",
    style: "Crisp shield bash and a wide shockwave guard.",
    dash: "Short bash-step with a brief parry window.",
    special: "Slam sends a wide golden shockwave.",
    guard: "Guard projects a reflective ward dome that bounces bolts.",
    attackCd: 0.42,
    range: 50,
    damage: 16,
    arc: 1.1,
  },
  greathammer: {
    id: "greathammer",
    owner: "bram",
    name: "Frostforged Greathammer",
    style: "Heavy overhead slam that leaves a chilled fracture.",
    dash: "Committed step. Slow, but the landing bites.",
    special: "Slam opens a freezing glacial fissure.",
    guard: "Guard grants poise and a frost nova when struck.",
    attackCd: 0.64,
    range: 64,
    damage: 26,
    arc: 0.85,
  },
  rifle: {
    id: "rifle",
    owner: "bram",
    name: "Flintlock",
    style: "A loud gunshot that punches through a line.",
    dash: "Dodge roll with a short guard.",
    special: "Blast fires a wide shotgun cone.",
    guard: "Dodge also raises a brief guard.",
    attackCd: 0.38,
    range: 220,
    damage: 11,
    arc: 0.22,
  },
  halberd: {
    id: "halberd",
    owner: "bram",
    name: "Runic Halberd",
    style: "Piercing medium-range thrust with a sweeping ward.",
    dash: "Thrust-step that keeps foes at haft length.",
    special: "Slam still Shatters, narrower and farther.",
    guard: "Guard sweeps enemies back and marks them.",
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
