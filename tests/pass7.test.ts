import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { biomeForFloor } from "../src/render/worldscape";
import { buildSheet } from "../src/sim/build";
import { puzzleObjective } from "../src/sim/puzzles";
import { createRun, winRoom } from "../src/sim/run";
import { CombatWorld } from "../src/sim/world";
import type { EnemyKind } from "../src/sim/types";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

describe("Pass 7 progression and balance", () => {
  it("walks Floor 1 through Floor 4 with the matching boss on each gate", () => {
    const world = new CombatWorld();
    const bosses: Record<number, EnemyKind[]> = {
      1: ["kilnHeart"],
      2: ["ossuaryHeart"],
      3: ["sovereign"],
      4: ["solis", "umbra"],
    };
    for (const floor of [1, 2, 3, 4]) {
      world.startRoom(floor, 1, false, ["ashWretch"]);
      expect(world.floor).toBe(floor);
      expect(world.puzzle).toBeNull();
      world.startRoom(floor, 2, false, ["ashWretch"]);
      expect(world.puzzle).not.toBeNull();
      world.startRoom(floor, 4, true, ["ashWretch"]);
      for (const kind of bosses[floor]!) expect(world.enemies.some((e) => e.kind === kind)).toBe(true);
    }
    expect(biomeForFloor(4)).toBe("spire");

    let run = createRun();
    run = { ...run, floor: 3, room: 3 };
    expect(winRoom(run).scene).toBe("adapt");
    run = { ...run, floor: 4, room: 3 };
    expect(winRoom(run).scene).toBe("victory");
  });

  it("caps a stacked status detonation so Floor 3 and 4 bosses lose a chunk, not the whole bar", () => {
    for (const [floor, kind] of [
      [3, "sovereign"],
      [4, "solis"],
    ] as const) {
      const world = new CombatWorld();
      world.startRoom(floor, 4, true, ["ashWretch"]);
      world.applyBoon("status-catalyst");
      world.applyBoon("status-detonate");
      const boss = world.enemies.find((e) => e.kind === kind)!;
      boss.burn = 18;
      boss.frost = 18;
      const before = boss.hp;
      world.players.bram.x = boss.x;
      world.players.bram.y = boss.y + 24;
      world.players.bram.abilityCd = 0;
      world.step(0.05, intents({ bram: { ability: true } }));
      const lost = before - boss.hp;
      expect(lost).toBeGreaterThan(8);
      expect(lost).toBeLessThanOrEqual(boss.maxHp * 0.18);
      expect(boss.hp).toBeGreaterThan(boss.maxHp * 0.5);
    }
  });

  it("keeps Mirror Twin health above the Split Sovereign so the finale stays the harder fight", () => {
    const vault = new CombatWorld();
    vault.startRoom(3, 4, true, ["ashWretch"]);
    const sovereign = vault.enemies.find((e) => e.kind === "sovereign")!;
    const spire = new CombatWorld();
    spire.startRoom(4, 4, true, ["ashWretch"]);
    const twins = spire.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    const twinHp = twins.reduce((sum, e) => sum + e.maxHp, 0);
    expect(twinHp).toBeGreaterThan(sovereign.maxHp);
  });

  it("shows a telegraph before the new enemies and bosses commit an attack", () => {
    const kinds: EnemyKind[] = ["ironPhalanx", "hexWeaver", "cinderMortar", "chainBinder", "cinderWarden", "kilnHeart", "ossuaryHeart", "sovereign", "solis", "umbra"];
    for (const kind of kinds) {
      const world = new CombatWorld();
      world.startRoom(1, 1, false, ["ashWretch"]);
      world.enemies = [];
      const foe = world.spawn(kind, 640, 280, 200, 20);
      foe.attackCd = 0;
      world.players.vex.x = 640;
      world.players.vex.y = 340;
      world.players.bram.x = 700;
      world.players.bram.y = 360;
      let sawTelegraph = false;
      for (let i = 0; i < 8; i++) {
        world.step(0.05, intents());
        if (foe.telegraph > 0 || world.hazards.length > 0) sawTelegraph = true;
      }
      expect(sawTelegraph, kind).toBe(true);
    }
  });
});

describe("Pass 7 puzzle banner and build sheet", () => {
  it("names the co-op objective for each puzzle and the reliquary after it opens", () => {
    const prism = new CombatWorld();
    prism.startRoom(1, 2, false, ["ashWretch"]);
    expect(puzzleObjective(prism.puzzle)).toContain("Bram reflects");
    expect(puzzleObjective(prism.puzzle)).toContain("Vex");

    const conduit = new CombatWorld();
    conduit.startRoom(2, 2, false, ["ashWretch"]);
    expect(puzzleObjective(conduit.puzzle)).toContain("Tether");

    const sigil = new CombatWorld();
    sigil.startRoom(3, 2, false, ["ashWretch"]);
    expect(puzzleObjective(sigil.puzzle)).toContain("plates");

    prism.puzzle!.solved = true;
    prism.puzzle!.rewarded = true;
    expect(puzzleObjective(prism.puzzle)).toContain("Reliquary");
  });

  it("lists weapons, hammers, evolutions, modifiers, statuses, and boons on the build sheet", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.equipWeapon("vex", "glaive");
    world.equipWeapon("bram", "greathammer");
    world.applyBoon("hammer-glaive");
    world.applyBoon("evo-glaive");
    world.applyBoon("mod-split");
    world.applyBoon("status-detonate");
    world.applyBoon("vex-mark");
    const sheet = buildSheet(world);
    expect(sheet.vex.weapon).toContain("Glaive");
    expect(sheet.bram.weapon).toContain("Greathammer");
    expect(sheet.hammers.some((name) => name.includes("Blazing Orbit"))).toBe(true);
    expect(sheet.evolutions.some((name) => name.includes("Solar Tempest"))).toBe(true);
    expect(sheet.modifiers).toContain("Split");
    expect(sheet.statuses).toContain("Thermal Detonate");
    expect(sheet.boons).toContain("Lasting Brand");
  });
});
