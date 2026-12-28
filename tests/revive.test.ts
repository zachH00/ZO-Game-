import { describe, expect, it } from "vitest";
import {
  createReviveState,
  downPlayer,
  partnerInsideBleedRing,
  tickRevive,
} from "../src/sim/revive";

describe("Soul Bleed revive and permadeath", () => {
  it("enters Soul Bleed at 0 HP instead of immediately dying", () => {
    const state = createReviveState();
    downPlayer(state, "vex");
    expect(state.players.vex.state).toBe("soulBleed");
    expect(state.players.vex.hp).toBe(0);
    expect(state.outcome).toBe("ongoing");
  });

  it("revives only while the partner stands in the ring and embers remain", () => {
    const state = createReviveState({ soulEmbers: 2, reviveCost: 1, bleedDuration: 6 });
    downPlayer(state, "vex");
    state.players.vex.x = 0;
    state.players.vex.y = 0;
    state.players.bram.x = 200;
    state.players.bram.y = 0;

    tickRevive(state, 1);
    expect(state.players.vex.state).toBe("soulBleed");
    expect(state.soulEmbers).toBe(2);

    state.players.bram.x = 8;
    state.players.bram.y = 0;
    expect(partnerInsideBleedRing(state, "vex")).toBe(true);

    const mid = tickRevive(state, 1.2);
    expect(mid.revived).toBeUndefined();
    const done = tickRevive(state, 1.2);
    expect(done.revived).toBe("vex");
    expect(state.players.vex.state).toBe("alive");
    expect(state.players.vex.hp).toBeGreaterThan(0);
    expect(state.soulEmbers).toBe(1);
  });

  it("does not revive when shared Soul Embers are exhausted", () => {
    const state = createReviveState({ soulEmbers: 0, reviveCost: 1, bleedDuration: 8 });
    downPlayer(state, "bram");
    state.players.bram.x = 0;
    state.players.bram.y = 0;
    state.players.vex.x = 4;
    state.players.vex.y = 0;
    tickRevive(state, 3);
    expect(state.players.bram.state).toBe("soulBleed");
    expect(state.soulEmbers).toBe(0);
  });

  it("permadeaths the run when both players are down", () => {
    const state = createReviveState();
    downPlayer(state, "vex");
    downPlayer(state, "bram");
    const result = tickRevive(state, 0.016);
    expect(result.permadeath).toBe(true);
    expect(state.outcome).toBe("permadeath");
  });

  it("permadeaths if the bleed timer expires with no revive", () => {
    const state = createReviveState({ bleedDuration: 2, soulEmbers: 3 });
    downPlayer(state, "vex");
    state.players.bram.x = 400;
    state.players.bram.y = 400;
    tickRevive(state, 2.1);
    expect(state.players.vex.state).toBe("dead");
    expect(state.outcome).toBe("permadeath");
  });
});
