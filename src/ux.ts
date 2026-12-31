import type { CombatWorld } from "./sim/world";
import { EXIT_PORTAL } from "./sim/world";
import { puzzleObjective } from "./sim/puzzles";

export const TITLE_BUTTONS = [
  { id: "playSolo", label: "Play Solo" },
  { id: "playLocal", label: "2P Local" },
  { id: "playOnline", label: "Online Co-op", opens: "hostJoin" as const },
] as const;

export const SANCTUARY_BUTTONS = ["Start Run", "Upgrades", "Online Co-op", "Gear"] as const;

export function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function isShortCopy(text: string, max = 6): boolean {
  const n = wordCount(text);
  return n >= 1 && n <= max;
}

export function titleClick(id: (typeof TITLE_BUTTONS)[number]["id"]): {
  mode: "solo" | "coop" | "online";
  scene: "sanctuary" | "title";
  onlineOpen: boolean;
} {
  if (id === "playOnline") return { mode: "online", scene: "title", onlineOpen: true };
  if (id === "playLocal") return { mode: "coop", scene: "sanctuary", onlineOpen: false };
  return { mode: "solo", scene: "sanctuary", onlineOpen: false };
}

export interface GuideTarget {
  x: number;
  y: number;
  kind: "portal" | "puzzle" | "revive";
}

export function liveObjective(world: CombatWorld): string {
  const down = (["vex", "bram"] as const).find((id) => world.players[id].state === "soulBleed");
  if (down) return "Revive partner!";
  if (world.cleared) return "Walk into the portal →";
  if (world.puzzle && !world.puzzle.solved) return puzzleObjective(world.puzzle);
  if (world.boss) {
    const left = world.enemies.filter((e) => e.hp > 0).length;
    return left <= 1 ? "Defeat the boss" : `Defeat bosses · ${left} left`;
  }
  const left = world.enemies.filter((e) => e.hp > 0).length;
  if (left <= 0) return "Walk into the portal →";
  return `Defeat monsters · ${left} left`;
}

export function guideTarget(world: CombatWorld): GuideTarget | null {
  const down = (["vex", "bram"] as const).find((id) => world.players[id].state === "soulBleed");
  if (down) return { x: world.players[down].x, y: world.players[down].y, kind: "revive" };
  if (world.cleared) return { x: EXIT_PORTAL.x, y: EXIT_PORTAL.y, kind: "portal" };
  const puzzle = world.puzzle;
  if (!puzzle || puzzle.solved) return null;
  if (puzzle.kind === "prism") {
    if (!puzzle.beamLinked) return { x: puzzle.reflector.x, y: puzzle.reflector.y, kind: "puzzle" };
    return { x: puzzle.vault.x, y: puzzle.vault.y, kind: "puzzle" };
  }
  if (puzzle.kind === "conduit") {
    const relay = puzzle.relays[puzzle.relayIndex] ?? puzzle.relays[puzzle.relays.length - 1]!;
    return { x: relay.x, y: relay.y, kind: "puzzle" };
  }
  if (puzzle.kind === "dualLane") return { x: 300, y: 360, kind: "puzzle" };
  if (puzzle.kind === "gapChain") return { x: 640, y: 360, kind: "puzzle" };
  if (puzzle.kind === "abilityGate") return { x: 640, y: 360, kind: "puzzle" };
  if (!puzzle.vexOn) return { x: puzzle.plates.vex.x, y: puzzle.plates.vex.y, kind: "puzzle" };
  return { x: puzzle.plates.bram.x, y: puzzle.plates.bram.y, kind: "puzzle" };
}

export function keycapLabels(opts: { mode: "solo" | "coop" | "online"; hero: "vex" | "bram"; guest?: boolean }): { key: string; label: string }[] {
  if (opts.mode === "coop") {
    return [
      { key: "WASD", label: "P1" },
      { key: "Arrows", label: "P2" },
      { key: "LMB", label: "Attack" },
      { key: "RMB", label: "Guard" },
      { key: "Shift", label: "Dash" },
      { key: "Space", label: "Heal" },
    ];
  }
  const hero = opts.guest ? "bram" : opts.hero;
  const caps = [
    { key: "WASD", label: "Move" },
    { key: "LMB", label: "Attack" },
    { key: "RMB", label: hero === "bram" ? "Guard" : "Dash" },
    { key: "Shift", label: "Dash" },
    { key: "L", label: "Ability" },
    { key: "Space", label: "Heal" },
  ];
  if (opts.mode === "solo") caps.push({ key: "Tab", label: "Swap" });
  return caps;
}
