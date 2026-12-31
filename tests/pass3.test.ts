import { describe, expect, it } from "vitest";
import { BANTER } from "../src/data/banter";
import { inviteUrl, joinCodeFromSearch } from "../src/net/invite";
import { predictStep, reconcile } from "../src/net/predict";
import { emptyIntent } from "../src/input/input";
import { freshBanter, pickBanter } from "../src/sim/banter";
import { bossIsFarthest, buildFloorGraph, templatesFor } from "../src/sim/rooms";
import { runBalance } from "../src/sim/balance";
import { CombatWorld } from "../src/sim/world";
import { createPlayer } from "../src/sim/combat";
import { Telemetry } from "../src/telemetry";
import { defaultSettings } from "../src/settings";

describe("invite links", () => {
  it("builds a join URL and reads the code back", () => {
    expect(inviteUrl("KILN42", "https://vex.example")).toBe("https://vex.example/?join=KILN42");
    expect(joinCodeFromSearch("?join=kiln42")).toBe("KILN42");
    expect(joinCodeFromSearch("?join=no")).toBeNull();
    expect(joinCodeFromSearch("?join=KILN4!")).toBeNull();
    expect(joinCodeFromSearch("?join=<script>")).toBeNull();
  });
});

describe("banter", () => {
  it("ships at least 120 short lines and respects playOnce", () => {
    expect(BANTER.length).toBeGreaterThanOrEqual(120);
    for (const line of BANTER) expect(line.text.split(/\s+/).length).toBeLessThanOrEqual(8);
    const state = freshBanter();
    const first = pickBanter(state, { now: 10, sanctuary: true, deaths: 0, wins: 0 }, () => 0);
    expect(first).not.toBeNull();
    const again = BANTER.find((line) => line.id === "s1");
    expect(again?.playOnce).toBe(true);
    state.seen.push("s1");
    const blocked = pickBanter({ ...state, lastAt: -999, runSeen: [] }, { now: 40, sanctuary: true, deaths: 0, wins: 0 }, () => 0);
    expect(blocked?.id).not.toBe("s1");
  });
});

describe("rooms and puzzles", () => {
  it("keeps four templates per biome and puts the boss at the far end", () => {
    for (const biome of ["kiln", "ossuary", "vault", "spire"] as const) {
      expect(templatesFor(biome).length).toBeGreaterThanOrEqual(4);
    }
    expect(bossIsFarthest(buildFloorGraph(3, 1))).toBe(true);
  });

  it("solves a dual-lane puzzle when both heroes cross together", () => {
    const world = new CombatWorld();
    world.startRoom(1, 2, false, ["ashWretch"]);
    expect(world.puzzle?.kind).toBe("dualLane");
    world.players.vex.x = 300;
    world.players.bram.x = 980;
    for (let i = 0; i < 12; i++) world.step(0.05, { vex: emptyIntent(), bram: emptyIntent() });
    expect(world.puzzle?.solved).toBe(true);
  });
});

describe("prediction and telemetry", () => {
  it("replays unacked inputs after reconciliation", () => {
    const player = createPlayer("bram", { x: 100, y: 100, hp: 100, maxHp: 100 });
    const pending = reconcile(player, { x: 200, y: 200 }, [{ seq: 2, intent: { ...emptyIntent(), mx: 1 }, dt: 0.1 }], 1);
    expect(pending).toHaveLength(1);
    expect(player.x).toBeGreaterThan(200);
    predictStep(player, { ...emptyIntent(), mx: 1 }, 0.1);
    expect(player.x).toBeGreaterThan(200);
  });

  it("stays quiet until a telemetry key is set", () => {
    const telemetry = new Telemetry("");
    telemetry.track("run_start");
    expect(telemetry.events).toHaveLength(0);
    expect(defaultSettings().keys.ping).toBe("KeyG");
  });
});

describe("balance harness", () => {
  it("runs seeded bot sims and reports win rate and deaths", () => {
    const report = runBalance({ runs: 2, skill: "standard", seed: 4, maxSeconds: 12 });
    expect(report.runs).toBe(2);
    expect(report.avgSeconds).toBeGreaterThan(0);
    expect(report.winRate).toBeGreaterThanOrEqual(0);
  });
});
