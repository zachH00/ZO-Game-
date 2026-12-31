import type { Intent } from "../input/input";
import type { Player } from "../sim/types";

export interface PendingInput {
  seq: number;
  intent: Intent;
  dt: number;
}

const ARENA = { minX: 70, maxX: 1210, minY: 90, maxY: 640 };

export function predictStep(player: Player, intent: Intent, dt: number): void {
  if (player.state !== "alive") return;
  const speed = player.id === "vex" ? 228 : 168;
  const len = Math.hypot(intent.mx, intent.my) || 1;
  const mx = Math.abs(intent.mx) + Math.abs(intent.my) > 0 ? intent.mx / len : 0;
  const my = Math.abs(intent.mx) + Math.abs(intent.my) > 0 ? intent.my / len : 0;
  if (intent.dash && player.dashCd <= 0) {
    player.x += (mx || Math.cos(player.facing)) * 340 * 0.16;
    player.y += (my || Math.sin(player.facing)) * 340 * 0.16;
  } else {
    player.x += mx * speed * dt;
    player.y += my * speed * dt;
  }
  player.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, player.x));
  player.y = Math.max(ARENA.minY, Math.min(ARENA.maxY, player.y));
}

export function reconcile(player: Player, host: { x: number; y: number }, pending: PendingInput[], ackSeq: number): PendingInput[] {
  player.x = host.x;
  player.y = host.y;
  const left = pending.filter((item) => item.seq > ackSeq);
  for (const item of left) predictStep(player, item.intent, item.dt);
  return left;
}
