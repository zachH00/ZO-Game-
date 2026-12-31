import { NET } from "../data/tunables";
import type { Snapshot, SnapEnemy, SnapPlayer } from "./protocol";

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function lerpPlayer(a: SnapPlayer, b: SnapPlayer, t: number): SnapPlayer {
  return {
    ...b,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    vx: lerp(a.vx, b.vx, t),
    vy: lerp(a.vy, b.vy, t),
    facing: lerpAngle(a.facing, b.facing, t),
  };
}

function lerpEnemy(a: SnapEnemy, b: SnapEnemy, t: number): SnapEnemy {
  return {
    ...b,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    vx: lerp(a.vx, b.vx, t),
    vy: lerp(a.vy, b.vy, t),
    facing: lerpAngle(a.facing, b.facing, t),
  };
}

interface Packed {
  snap: Snapshot;
  at: number;
}

export class SnapshotBuffer {
  private frames: Packed[] = [];

  push(snap: Snapshot, at: number): void {
    const last = this.frames[this.frames.length - 1];
    if (last && (last.snap.room !== snap.room || last.snap.floor !== snap.floor || last.snap.phase !== snap.phase)) {
      this.frames = [{ snap, at }];
      return;
    }
    this.frames.push({ snap, at });
    if (this.frames.length > 4) this.frames.shift();
  }

  sample(now: number, delayMs = NET.interpDelayMs): Snapshot | null {
    if (!this.frames.length) return null;
    const newest = this.frames[this.frames.length - 1]!;
    if (this.frames.length === 1) return newest.snap;
    const renderAt = now - delayMs;
    let older = this.frames[0]!;
    let newer = this.frames[this.frames.length - 1]!;
    for (let i = 0; i < this.frames.length - 1; i++) {
      const a = this.frames[i]!;
      const b = this.frames[i + 1]!;
      if (a.at <= renderAt && b.at >= renderAt) {
        older = a;
        newer = b;
        break;
      }
      if (b.at < renderAt) {
        older = b;
        newer = b;
      }
    }
    if (older.snap.room !== newer.snap.room || older.snap.floor !== newer.snap.floor || older.snap.phase !== newer.snap.phase) {
      return newest.snap;
    }
    const span = Math.max(1, newer.at - older.at);
    let t = (renderAt - older.at) / span;
    if (now - newest.at > NET.lateHoldMs) t = Math.min(1, t);
    t = Math.max(0, Math.min(1, t));
    const enemies = newer.snap.enemies.map((enemy) => {
      const prev = older.snap.enemies.find((item) => item.id === enemy.id);
      return prev ? lerpEnemy(prev, enemy, t) : enemy;
    });
    const projectiles = (newer.snap.projectiles ?? []).map((shot, i) => {
      const prev = older.snap.projectiles?.[i];
      if (!prev) return shot;
      return { ...shot, x: lerp(prev.x, shot.x, t), y: lerp(prev.y, shot.y, t) };
    });
    const hazards = (newer.snap.hazards ?? []).map((hazard, i) => {
      const prev = older.snap.hazards?.[i];
      if (!prev) return hazard;
      return { ...hazard, x: lerp(prev.x, hazard.x, t), y: lerp(prev.y, hazard.y, t) };
    });
    return {
      ...newest.snap,
      players: {
        vex: lerpPlayer(older.snap.players.vex, newer.snap.players.vex, t),
        bram: lerpPlayer(older.snap.players.bram, newer.snap.players.bram, t),
      },
      enemies,
      projectiles,
      hazards,
    };
  }

  clear(): void {
    this.frames = [];
  }
}
