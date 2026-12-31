import { ENCOUNTER } from "../data/tunables";
import type { EnemyKind } from "./types";

export type RecipeId = "swarm" | "firing" | "wall" | "split" | "artillery" | "elite";
export type SpawnShape = "edges" | "corners" | "flanks" | "ring";
export type EliteMod = "molten" | "warded" | "frenzied" | "splitting" | "vampiric" | "linked";

export interface EncounterPlan {
  recipe: RecipeId;
  shape: SpawnShape;
  kinds: EnemyKind[];
  eliteIndex: number;
  elite: EliteMod | null;
  holdBack: number;
}

const RECIPES: Record<RecipeId, EnemyKind[]> = {
  swarm: ["ashWretch", "ashWretch", "ashWretch", "ashWretch", "ashWretch", "ashWretch"],
  firing: ["kilnSpitter", "kilnSpitter", "ashWretch", "ashWretch"],
  wall: ["ironPhalanx", "kilnSpitter", "hexWeaver"],
  split: ["riftStalker", "ashWretch", "chainBinder", "ashWretch", "ashWretch"],
  artillery: ["cinderMortar", "mortarSplitter", "hexWeaver", "chainBinder"],
  elite: ["ironPhalanx", "hexWeaver", "cinderMortar", "chainBinder"],
};

const FLOOR_RECIPES: Record<number, RecipeId[]> = {
  1: ["swarm", "firing", "swarm", "firing"],
  2: ["firing", "artillery", "wall", "elite"],
  3: ["wall", "split", "artillery", "elite"],
  4: ["wall", "artillery", "elite", "split"],
};

const SHAPES: SpawnShape[] = ["edges", "corners", "flanks", "ring"];
const ELITES: EliteMod[] = ["molten", "warded", "frenzied", "splitting", "vampiric", "linked"];

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

export function planEncounter(floor: number, room: number, count: number, bias: EnemyKind[]): EncounterPlan {
  const seed = floor * 97 + room * 13 + count * 7;
  const recipes = FLOOR_RECIPES[Math.min(4, Math.max(1, floor))] ?? FLOOR_RECIPES[1]!;
  const recipe = recipes[Math.floor(hash(seed) * recipes.length)] ?? "swarm";
  const shape = SHAPES[Math.floor(hash(seed + 3) * SHAPES.length)] ?? "edges";
  const base = RECIPES[recipe];
  const kinds: EnemyKind[] = [];
  for (let i = 0; i < count; i++) {
    const pick = base[i % base.length] ?? "ashWretch";
    kinds.push(i === 0 && bias[0] && recipe === "swarm" ? bias[0] : pick);
  }
  const eliteRoll = hash(seed + 11);
  const eliteIndex = floor >= 2 && eliteRoll < ENCOUNTER.eliteChance ? Math.floor(hash(seed + 19) * count) : -1;
  const elite = eliteIndex >= 0 ? ELITES[Math.floor(hash(seed + 23) * ELITES.length)] ?? "molten" : null;
  const holdBack = count >= 6 ? Math.max(1, Math.round(count * ENCOUNTER.reinforceFrac)) : 0;
  return { recipe, shape, kinds, eliteIndex, elite, holdBack };
}

export function spawnPoint(shape: SpawnShape, i: number, n: number): { x: number; y: number } {
  if (shape === "corners") {
    const corners = [
      { x: 220, y: 180 },
      { x: 1060, y: 180 },
      { x: 220, y: 540 },
      { x: 1060, y: 540 },
    ];
    const c = corners[i % 4]!;
    return { x: c.x + ((i * 17) % 40), y: c.y + ((i * 11) % 30) };
  }
  if (shape === "flanks") {
    const left = i % 2 === 0;
    return { x: left ? 200 + (i % 3) * 30 : 1040 - (i % 3) * 30, y: 180 + ((i * 70) % 360) };
  }
  if (shape === "ring") {
    const a = (i / Math.max(1, n)) * Math.PI * 2;
    return { x: 640 + Math.cos(a) * 280, y: 360 + Math.sin(a) * 170 };
  }
  const edge = i % 4;
  if (edge === 0) return { x: 180 + ((i * 90) % 900), y: 150 };
  if (edge === 1) return { x: 180 + ((i * 90) % 900), y: 560 };
  if (edge === 2) return { x: 160, y: 160 + ((i * 70) % 380) };
  return { x: 1120, y: 160 + ((i * 70) % 380) };
}

export const ELITE_LABEL: Record<EliteMod, string> = {
  molten: "Molten",
  warded: "Warded",
  frenzied: "Frenzied",
  splitting: "Splitting",
  vampiric: "Vampiric",
  linked: "Linked",
};
