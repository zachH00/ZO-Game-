import { createPlayer, dist } from "./combat";
import type { CharId, Player } from "./types";

export const BLEED_RING_RADIUS = 52;
export const REVIVE_HOLD_SECONDS = 2.2;

export interface ReviveState {
  players: Record<CharId, Player>;
  soulEmbers: number;
  reviveCost: number;
  bleedDuration: number;
  outcome: "ongoing" | "permadeath" | "victory";
}

export function createReviveState(opts?: {
  soulEmbers?: number;
  reviveCost?: number;
  bleedDuration?: number;
}): ReviveState {
  return {
    players: {
      vex: createPlayer("vex", { x: -40, y: 0, hp: 100, maxHp: 100 }),
      bram: createPlayer("bram", { x: 40, y: 0, hp: 130, maxHp: 130 }),
    },
    soulEmbers: opts?.soulEmbers ?? 3,
    reviveCost: opts?.reviveCost ?? 1,
    bleedDuration: opts?.bleedDuration ?? 8,
    outcome: "ongoing",
  };
}

export function downPlayer(state: ReviveState, id: CharId): void {
  const p = state.players[id];
  p.hp = 0;
  p.state = "soulBleed";
  p.bleedTimer = state.bleedDuration;
  p.reviveProgress = 0;
}

export function partnerInsideBleedRing(state: ReviveState, downedId: CharId): boolean {
  const downed = state.players[downedId];
  const partnerId: CharId = downedId === "vex" ? "bram" : "vex";
  const partner = state.players[partnerId];
  if (partner.state !== "alive") return false;
  return dist(downed, partner) <= BLEED_RING_RADIUS;
}

export interface ReviveTick {
  revived?: CharId;
  permadeath: boolean;
}

export function tickRevive(state: ReviveState, dt: number): ReviveTick {
  if (state.outcome !== "ongoing") {
    return { permadeath: state.outcome === "permadeath" };
  }

  const ids: CharId[] = ["vex", "bram"];
  const downed = ids.filter((id) => state.players[id].state === "soulBleed");
  const dead = ids.filter((id) => state.players[id].state === "dead");
  const alive = ids.filter((id) => state.players[id].state === "alive");

  if (alive.length === 0 || dead.length > 0) {
    for (const id of ids) {
      if (state.players[id].state === "soulBleed") state.players[id].state = "dead";
    }
    state.outcome = "permadeath";
    return { permadeath: true };
  }

  let revived: CharId | undefined;
  for (const id of downed) {
    const p = state.players[id];
    p.bleedTimer -= dt;
    if (p.bleedTimer <= 0) {
      p.state = "dead";
      p.bleedTimer = 0;
      state.outcome = "permadeath";
      return { permadeath: true };
    }
    if (partnerInsideBleedRing(state, id) && state.soulEmbers >= state.reviveCost) {
      p.reviveProgress += dt;
      if (p.reviveProgress >= REVIVE_HOLD_SECONDS) {
        p.state = "alive";
        p.hp = Math.round(p.maxHp * 0.4);
        p.reviveProgress = 0;
        p.bleedTimer = 0;
        p.iframe = 1.1;
        state.soulEmbers -= state.reviveCost;
        revived = id;
      }
    } else {
      p.reviveProgress = Math.max(0, p.reviveProgress - dt * 0.65);
    }
  }

  return { revived, permadeath: false };
}
