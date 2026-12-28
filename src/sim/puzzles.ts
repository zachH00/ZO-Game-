import type { Vec2 } from "./types";

export type PuzzleKind = "prism" | "conduit" | "sigil";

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
}

export function puzzleKindForFloor(floor: number): PuzzleKind {
  const kinds: PuzzleKind[] = ["prism", "conduit", "sigil"];
  return kinds[(Math.max(1, floor) - 1) % kinds.length]!;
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
  };
}

export function nearPoint(p: Vec2, spot: Vec2, radius: number): boolean {
  return Math.hypot(p.x - spot.x, p.y - spot.y) <= radius;
}

export function puzzleObjective(puzzle: PuzzleState | null): string {
  if (!puzzle) return "";
  if (puzzle.solved || puzzle.rewarded) return "Reliquary open · Take the reward and move on";
  if (puzzle.kind === "prism") return "Prism Relay · Bram reflects the beam — Vex breaks the vault";
  if (puzzle.kind === "conduit") return "Tether Circuit · Stretch Tether across the glowing pylons";
  return "Dual Sigils · Hold matching amber & violet plates together";
}
