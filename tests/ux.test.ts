import { describe, expect, it } from "vitest";
import { BOONS } from "../src/content";
import { BOND_NODES, PERK_PAIRS, TRIALS } from "../src/meta";
import { puzzleObjective } from "../src/sim/puzzles";
import { WEAPONS } from "../src/sim/weapons";
import { CombatWorld } from "../src/sim/world";
import {
  SANCTUARY_BUTTONS,
  TITLE_BUTTONS,
  guideTarget,
  isShortCopy,
  keycapLabels,
  liveObjective,
  titleClick,
  wordCount,
} from "../src/ux";

describe("pick-up-and-play flow", () => {
  it("puts Play Solo, 2P Local, and Online Co-op on the title screen", () => {
    expect(TITLE_BUTTONS.map((button) => button.label)).toEqual(["Play Solo", "2P Local", "Online Co-op"]);
    expect(titleClick("playSolo")).toEqual({ mode: "solo", scene: "sanctuary", onlineOpen: false });
    expect(titleClick("playLocal")).toEqual({ mode: "coop", scene: "sanctuary", onlineOpen: false });
    expect(titleClick("playOnline")).toEqual({ mode: "online", scene: "title", onlineOpen: true });
    expect(TITLE_BUTTONS.find((button) => button.id === "playOnline")?.opens).toBe("hostJoin");
  });

  it("keeps the sanctuary hub to four short actions", () => {
    expect([...SANCTUARY_BUTTONS]).toEqual(["Start Run", "Upgrades", "Online Co-op", "Gear"]);
  });
});

describe("short card and puzzle copy", () => {
  it("keeps boon, forge, trial, and weapon lines to 6 words or fewer", () => {
    for (const boon of BOONS) expect(isShortCopy(boon.desc), boon.id).toBe(true);
    for (const pair of PERK_PAIRS) {
      expect(isShortCopy(pair.a.blurb), pair.a.id).toBe(true);
      expect(isShortCopy(pair.b.blurb), pair.b.id).toBe(true);
    }
    for (const node of BOND_NODES) expect(isShortCopy(node.blurb), node.id).toBe(true);
    for (const trial of TRIALS) expect(isShortCopy(trial.blurb), trial.id).toBe(true);
    for (const weapon of Object.values(WEAPONS)) expect(isShortCopy(weapon.style), weapon.id).toBe(true);
  });

  it("uses a 3–5 word puzzle banner", () => {
    const prism = new CombatWorld();
    prism.startRoom(1, 2, false, ["ashWretch"]);
    const conduit = new CombatWorld();
    conduit.startRoom(2, 2, false, ["ashWretch"]);
    const sigil = new CombatWorld();
    sigil.startRoom(3, 2, false, ["ashWretch"]);
    for (const puzzle of [prism.puzzle, conduit.puzzle, sigil.puzzle]) {
      const line = puzzleObjective(puzzle);
      expect(wordCount(line)).toBeGreaterThanOrEqual(3);
      expect(wordCount(line)).toBeLessThanOrEqual(5);
    }
  });
});

describe("live combat guidance", () => {
  it("names the current objective and points at revive, puzzle, or portal", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    expect(liveObjective(world)).toMatch(/^Defeat monsters · \d+ left$/);
    expect(guideTarget(world)).toBeNull();

    world.startRoom(1, 2, false, ["ashWretch"]);
    expect(liveObjective(world)).toBe("Cross both lanes together");
    expect(guideTarget(world)?.kind).toBe("puzzle");

    world.puzzle!.solved = true;
    world.puzzle!.rewarded = true;
    world.cleared = true;
    expect(liveObjective(world)).toBe("Walk into the portal →");
    expect(guideTarget(world)?.kind).toBe("portal");

    world.cleared = false;
    world.puzzle = null;
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.players.bram.state = "soulBleed";
    world.players.bram.hp = 0;
    expect(liveObjective(world)).toBe("Revive partner!");
    expect(guideTarget(world)?.kind).toBe("revive");
  });

  it("shows compact combat keycaps including Tab swap in solo", () => {
    const solo = keycapLabels({ mode: "solo", hero: "vex" });
    expect(solo.map((cap) => `${cap.key} ${cap.label}`)).toEqual([
      "WASD Move",
      "LMB Attack",
      "RMB Dash",
      "Shift Dash",
      "L Ability",
      "Space Heal",
      "Tab Swap",
    ]);
  });
});
