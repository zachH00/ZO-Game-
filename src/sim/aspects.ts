import type { WeaponId } from "./weapons";

export type AspectId =
  | "sword-haste"
  | "sword-spin"
  | "twin-combo"
  | "twin-arc"
  | "glaive-reach"
  | "glaive-pull"
  | "chakram-return"
  | "chakram-lodge"
  | "rifle-speed"
  | "rifle-pierce"
  | "aegis-parry"
  | "aegis-reflect"
  | "hammer-chill"
  | "hammer-patch"
  | "halberd-reach"
  | "halberd-line";

export interface AspectDef {
  id: AspectId;
  weapon: WeaponId;
  name: string;
  desc: string;
  kind: "stat" | "move";
}

export const ASPECTS: AspectDef[] = [
  { id: "sword-haste", weapon: "sword", name: "Keen Edge", desc: "+12% attack speed", kind: "stat" },
  { id: "sword-spin", weapon: "sword", name: "Whirl Finish", desc: "Dash ends in a spin", kind: "move" },
  { id: "twin-combo", weapon: "twinblades", name: "Long Flurry", desc: "+1 combo hit", kind: "stat" },
  { id: "twin-arc", weapon: "twinblades", name: "Cinder Arc", desc: "Every 3rd hit throws fire", kind: "move" },
  { id: "glaive-reach", weapon: "glaive", name: "Long Sun", desc: "+15% reach", kind: "stat" },
  { id: "glaive-pull", weapon: "glaive", name: "Well Pull", desc: "Special pulls foes in", kind: "move" },
  { id: "chakram-return", weapon: "chakrams", name: "Quick Recall", desc: "Discs return faster", kind: "stat" },
  { id: "chakram-lodge", weapon: "chakrams", name: "Lodged Disc", desc: "One heavy spinning disc", kind: "move" },
  { id: "rifle-speed", weapon: "rifle", name: "Hot Load", desc: "+20% shot speed", kind: "stat" },
  { id: "rifle-pierce", weapon: "rifle", name: "Line Breaker", desc: "Charged shot pierces", kind: "move" },
  { id: "aegis-parry", weapon: "aegis", name: "Wide Catch", desc: "Wider parry window", kind: "stat" },
  { id: "aegis-reflect", weapon: "aegis", name: "Mirror Guard", desc: "Guard reflects shots", kind: "move" },
  { id: "hammer-chill", weapon: "greathammer", name: "Deep Rime", desc: "+15% chill buildup", kind: "stat" },
  { id: "hammer-patch", weapon: "greathammer", name: "Frost Wake", desc: "Slam leaves frost", kind: "move" },
  { id: "halberd-reach", weapon: "halberd", name: "Long Psalm", desc: "Longer thrust", kind: "stat" },
  { id: "halberd-line", weapon: "halberd", name: "Brand Line", desc: "Thrust marks a line", kind: "move" },
];

export function aspectsFor(weapon: WeaponId): AspectDef[] {
  return ASPECTS.filter((aspect) => aspect.weapon === weapon);
}

export function aspectCost(id: AspectId): number {
  const aspect = ASPECTS.find((item) => item.id === id);
  if (!aspect) return 0;
  const siblings = aspectsFor(aspect.weapon);
  return siblings[0]?.id === id ? 0 : 30;
}

export function aspectUnlocked(id: AspectId, unlocked: string[] | undefined): boolean {
  return aspectCost(id) === 0 || (unlocked ?? []).includes(id);
}
