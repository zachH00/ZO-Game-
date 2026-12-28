export type Scene = "sanctuary" | "combat" | "draft" | "adapt" | "victory";

export interface RunState {
  scene: Scene;
  floor: number;
  room: number;
  roomsPerFloor: number;
  boons: string[];
  deaths: number;
  wins: number;
  storyBeat: number;
  lastKiller: string | null;
}

export function createRun(): RunState {
  return {
    scene: "sanctuary",
    floor: 1,
    room: 0,
    roomsPerFloor: 3,
    boons: [],
    deaths: 0,
    wins: 0,
    storyBeat: 0,
    lastKiller: null,
  };
}

export function winRoom(run: RunState): RunState {
  if (run.room >= run.roomsPerFloor) {
    if (run.floor >= 3) {
      return { ...run, scene: "victory", wins: run.wins + 1, boons: [] };
    }
    return { ...run, scene: "adapt", room: 0, floor: run.floor + 1 };
  }
  return { ...run, scene: "draft" };
}

export function loseRun(run: RunState, killer: string): RunState {
  return {
    ...run,
    scene: "sanctuary",
    floor: 1,
    room: 0,
    boons: [],
    deaths: run.deaths + 1,
    storyBeat: run.storyBeat + 1,
    lastKiller: killer,
  };
}
