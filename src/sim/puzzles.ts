import type { Vec2 } from "./types";

export type PuzzleKind = "prism" | "conduit" | "sigil" | "dualLane" | "gapChain" | "abilityGate" | "chainLink" | "coopBoost" | "rotateArena";

export interface PuzzleRelay {
  x: number;
  y: number;
  lit: boolean;
}

export interface PuzzleState {
  kind: PuzzleKind;
  solved: boolean;
  rewarded: boolean;
  emitter: Vec2;
  reflector: Vec2;
  receiver: Vec2;
  vault: Vec2;
  beamLinked: boolean;
  charge: number;
  relays: PuzzleRelay[];
  relayIndex: number;
  plates: { vex: Vec2; bram: Vec2 };
  vexOn: boolean;
  bramOn: boolean;
  vexBarrier: boolean;
  bramBarrier: boolean;
  hold: number;
  hazardClock: number;
  step: number;
  spin: number;
  tutorial: boolean;
}

export function puzzleKindForFloor(floor: number): PuzzleKind {
  if (floor <= 1) return "dualLane";
  if (floor === 2) return "gapChain";
  if (floor === 3) return "abilityGate";
  const extra: PuzzleKind[] = ["chainLink", "coopBoost", "rotateArena", "prism", "conduit", "sigil"];
  return extra[(floor - 4) % extra.length]!;
}

export function createPuzzle(kind: PuzzleKind): PuzzleState {
  return {
    kind,
    solved: false,
    rewarded: false,
    emitter: { x: 180, y: 360 },
    reflector: { x: 640, y: 196 },
    receiver: { x: 1100, y: 360 },
    vault: { x: 640, y: 500 },
    beamLinked: false,
    charge: 0,
    relays: [
      { x: 300, y: 230, lit: false },
      { x: 640, y: 500, lit: false },
      { x: 980, y: 230, lit: false },
    ],
    relayIndex: 0,
    plates: { vex: { x: 340, y: 400 }, bram: { x: 940, y: 400 } },
    vexOn: false,
    bramOn: false,
    vexBarrier: kind === "sigil",
    bramBarrier: kind === "sigil",
    hold: 0,
    hazardClock: 1.4,
    step: 0,
    spin: 0,
    tutorial: false,
  };
}

export function nearPoint(p: Vec2, spot: Vec2, radius: number): boolean {
  return Math.hypot(p.x - spot.x, p.y - spot.y) <= radius;
}

export function puzzleObjective(puzzle: PuzzleState | null): string {
  if (!puzzle) return "";
  if (puzzle.solved || puzzle.rewarded) return "Take the reward";
  if (puzzle.kind === "prism") return "Aim beam at crystal";
  if (puzzle.kind === "conduit") return "Link the glowing pylons";
  if (puzzle.kind === "sigil") return "Stand on both pads";
  if (puzzle.kind === "dualLane") return "Cross both lanes together";
  if (puzzle.kind === "gapChain") return "Hold the gap chain";
  if (puzzle.kind === "abilityGate") return "Mark then pulse gate";
  if (puzzle.kind === "chainLink") return "Touch the chain order";
  if (puzzle.kind === "coopBoost") return "Boost partner to ledge";
  return "Ride the safe wedge";
}
