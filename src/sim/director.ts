import type { EnemyKind } from "./types";

export interface DuoStats {
  rangedAttacks: number;
  meleeAttacks: number;
  clumpSeconds: number;
  splitSeconds: number;
  tetherUses: number;
  rooms: number;
}

export interface RoomBehavior {
  rangedAttacks: number;
  meleeAttacks: number;
  clumpSeconds: number;
  splitSeconds: number;
  tetherUses: number;
}

export interface FloorAdapt {
  telegraph: string;
  spawnBias: EnemyKind[];
}

export function createDuoStats(): DuoStats {
  return {
    rangedAttacks: 0,
    meleeAttacks: 0,
    clumpSeconds: 0,
    splitSeconds: 0,
    tetherUses: 0,
    rooms: 0,
  };
}

export function recordRoomBehavior(stats: DuoStats, room: RoomBehavior): DuoStats {
  return {
    rangedAttacks: stats.rangedAttacks + room.rangedAttacks,
    meleeAttacks: stats.meleeAttacks + room.meleeAttacks,
    clumpSeconds: stats.clumpSeconds + room.clumpSeconds,
    splitSeconds: stats.splitSeconds + room.splitSeconds,
    tetherUses: stats.tetherUses + room.tetherUses,
    rooms: stats.rooms + 1,
  };
}

export function adaptFloor(stats: DuoStats): FloorAdapt {
  const rangedRatio =
    stats.rangedAttacks + stats.meleeAttacks === 0
      ? 0
      : stats.rangedAttacks / (stats.rangedAttacks + stats.meleeAttacks);
  const clumpRatio =
    stats.clumpSeconds + stats.splitSeconds === 0
      ? 0
      : stats.clumpSeconds / (stats.clumpSeconds + stats.splitSeconds);

  if (stats.tetherUses >= 4 && stats.tetherUses >= stats.rooms) {
    return {
      telegraph: "Rift Stalkers incoming",
      spawnBias: ["riftStalker", "ashWretch"],
    };
  }
  if (clumpRatio >= 0.58) {
    return {
      telegraph: "Mortar Splitters incoming",
      spawnBias: ["mortarSplitter", "kilnSpitter"],
    };
  }
  if (rangedRatio >= 0.55) {
    return {
      telegraph: "Shielded Rushers incoming",
      spawnBias: ["shieldedRusher", "ashWretch"],
    };
  }
  return {
    telegraph: "Mixed pack incoming",
    spawnBias: ["ashWretch", "kilnSpitter"],
  };
}
