import { describe, expect, it } from "vitest";
import {
  adaptFloor,
  createDuoStats,
  recordRoomBehavior,
} from "../src/sim/director";
import { createRun, loseRun, winRoom } from "../src/sim/run";

describe("adaptive enemy director", () => {
  it("telegraphs Shielded Rushers after ranged spam", () => {
    let stats = createDuoStats();
    stats = recordRoomBehavior(stats, {
      rangedAttacks: 18,
      meleeAttacks: 2,
      clumpSeconds: 1,
      splitSeconds: 8,
      tetherUses: 0,
    });
    const adapt = adaptFloor(stats);
    expect(adapt.telegraph).toMatch(/Shielded Rushers/i);
    expect(adapt.spawnBias).toContain("shieldedRusher");
  });

  it("telegraphs Mortar Splitters when the duo clumps", () => {
    let stats = createDuoStats();
    stats = recordRoomBehavior(stats, {
      rangedAttacks: 2,
      meleeAttacks: 10,
      clumpSeconds: 12,
      splitSeconds: 2,
      tetherUses: 0,
    });
    const adapt = adaptFloor(stats);
    expect(adapt.telegraph).toMatch(/Mortar Splitters/i);
    expect(adapt.spawnBias).toContain("mortarSplitter");
  });

  it("telegraphs Rift Stalkers after heavy Tether use", () => {
    let stats = createDuoStats();
    stats = recordRoomBehavior(stats, {
      rangedAttacks: 3,
      meleeAttacks: 6,
      clumpSeconds: 3,
      splitSeconds: 6,
      tetherUses: 5,
    });
    const adapt = adaptFloor(stats);
    expect(adapt.telegraph).toMatch(/Rift Stalkers/i);
    expect(adapt.spawnBias).toContain("riftStalker");
  });
});

describe("run permadeath state machine", () => {
  it("advances rooms, then resets to the Sanctuary on permadeath and keeps story progress", () => {
    let run = createRun();
    expect(run.scene).toBe("sanctuary");
    run = { ...run, scene: "combat", floor: 1, room: 1 };
    run = winRoom(run);
    expect(run.scene).toBe("draft");
    run = winRoom({ ...run, scene: "combat", room: 2 });
    const lost = loseRun(run, "ashWretch");
    expect(lost.scene).toBe("sanctuary");
    expect(lost.floor).toBe(1);
    expect(lost.room).toBe(0);
    expect(lost.boons).toEqual([]);
    expect(lost.deaths).toBe(1);
    expect(lost.lastKiller).toBe("ashWretch");
    expect(lost.storyBeat).toBeGreaterThan(run.storyBeat);
  });
});
