import { BOONS } from "../content";
import { WEAPONS } from "./weapons";
import type { CombatWorld } from "./world";

export interface BuildSheet {
  vex: { weapon: string; evolution: string | null };
  bram: { weapon: string; evolution: string | null };
  hammers: string[];
  evolutions: string[];
  modifiers: string[];
  statuses: string[];
  boons: string[];
}

function names(world: CombatWorld, pred: (id: string) => boolean): string[] {
  return BOONS.filter((boon) => world.boons.has(boon.id) && pred(boon.id)).map((boon) => boon.name);
}

export function buildSheet(world: CombatWorld): BuildSheet {
  return {
    vex: { weapon: WEAPONS[world.weapons.vex].name, evolution: world.evolved.vex },
    bram: { weapon: WEAPONS[world.weapons.bram].name, evolution: world.evolved.bram },
    hammers: names(world, (id) => id.startsWith("hammer-")),
    evolutions: names(world, (id) => id.startsWith("evo-")),
    modifiers: names(world, (id) => id.startsWith("mod-")),
    statuses: names(world, (id) => id.startsWith("status-")),
    boons: names(world, (id) => !id.startsWith("hammer-") && !id.startsWith("evo-") && !id.startsWith("mod-") && !id.startsWith("status-")),
  };
}
