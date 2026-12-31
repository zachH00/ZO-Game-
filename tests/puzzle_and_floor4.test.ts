import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { thinkPartner } from "../src/sim/ai";
import { biomeForFloor } from "../src/render/worldscape";
import { CombatWorld } from "../src/sim/world";
import type { CharId } from "../src/sim/types";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

function stepAi(world: CombatWorld, seconds: number): void {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    const vex = thinkPartner(world, "vex");
    const bram = thinkPartner(world, "bram");
    world.step(dt, { vex, bram });
  }
}

function hold(world: CombatWorld, who: CharId, x: number, y: number): void {
  world.players[who].x = x;
  world.players[who].y = y;
}

describe("co-op puzzle rooms", () => {
  it("opens a tutorial dual-lane room on floor 1 and solves when both heroes cross", () => {
    const world = new CombatWorld();
    world.startRoom(1, 2, false, ["ashWretch"]);
    expect(world.puzzle?.kind).toBe("dualLane");
    expect(world.puzzle?.tutorial).toBe(true);
    expect(world.enemies.length).toBe(0);
    hold(world, "vex", 300, 360);
    hold(world, "bram", 980, 360);
    for (let i = 0; i < 12; i++) world.step(0.05, intents());
    expect(world.puzzle?.solved).toBe(true);
    expect(world.outcome()).toBe("cleared");
    expect(world.puzzle?.rewarded).toBe(true);
  });

  it("lets the AI partner finish the floor 1 dual-lane tutorial without a soft-lock", () => {
    const world = new CombatWorld();
    world.startRoom(1, 2, false, ["ashWretch"]);
    stepAi(world, 8);
    expect(world.puzzle?.solved).toBe(true);
    expect(world.outcome()).toBe("cleared");
  });

  it("teaches the gap-chain hold on floor 2", () => {
    const world = new CombatWorld();
    world.startRoom(2, 2, false, ["ashWretch"]);
    expect(world.puzzle?.kind).toBe("gapChain");
    hold(world, "bram", 640, 360);
    hold(world, "vex", 980, 360);
    world.step(0.05, intents({ bram: { shield: true } }));
    expect(world.puzzle?.solved).toBe(true);
    expect(world.outcome()).toBe("cleared");
  });

  it("lets the AI partner hold the floor 2 gap chain", () => {
    const world = new CombatWorld();
    world.startRoom(2, 2, false, ["ashWretch"]);
    stepAi(world, 12);
    expect(world.puzzle?.solved).toBe(true);
  });

  it("opens the floor 3 ability gate after a mark and a pulse", () => {
    const world = new CombatWorld();
    world.startRoom(3, 2, false, ["ashWretch"]);
    expect(world.puzzle?.kind).toBe("abilityGate");
    world.step(0.05, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    world.players.bram.pulseCd = 0;
    world.step(0.05, intents({ bram: { pulse: true } }));
    expect(world.puzzle?.solved).toBe(true);
    expect(world.outcome()).toBe("cleared");
  });

  it("lets the AI partner open the floor 3 ability gate", () => {
    const world = new CombatWorld();
    world.startRoom(3, 2, false, ["ashWretch"]);
    stepAi(world, 8);
    expect(world.puzzle?.solved).toBe(true);
  });
});

describe("new enemy archetypes", () => {
  it("blocks Iron Phalanx frontal hits and rewards a rear strike or guard break", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    const foe = world.spawn("ironPhalanx", world.players.vex.x + 28, world.players.vex.y, 120, 20);
    foe.facing = Math.PI;
    world.players.vex.facing = 0;
    const frontHp = foe.hp;
    world.step(0.05, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const frontLoss = frontHp - foe.hp;

    foe.hp = 120;
    foe.facing = 0;
    world.players.vex.attackCd = 0;
    world.step(0.05, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const rearLoss = 120 - foe.hp;
    expect(rearLoss).toBeGreaterThan(frontLoss * 1.5);

    foe.hp = 120;
    foe.shielded = true;
    foe.facing = Math.PI;
    world.players.bram.x = foe.x - 30;
    world.players.bram.y = foe.y;
    world.players.bram.abilityCd = 0;
    world.step(0.05, intents({ bram: { ability: true } }));
    expect(foe.shielded).toBe(false);
  });

  it("makes the Hex-Weaver blink away and leave a delayed hex ring", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    const foe = world.spawn("hexWeaver", world.players.vex.x + 40, world.players.vex.y, 70, 16);
    const start = { x: foe.x, y: foe.y };
    foe.attackCd = 0;
    world.step(0.05, intents());
    expect(Math.hypot(foe.x - start.x, foe.y - start.y)).toBeGreaterThan(40);
    for (let i = 0; i < 20; i++) world.step(0.05, intents());
    expect(world.hazards.length).toBeGreaterThan(0);
  });

  it("lobs Cinder Mortar shells that Bram's Aegis dome can bounce", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    world.equipWeapon("bram", "aegis");
    const foe = world.spawn("cinderMortar", 640, 220, 80, 18);
    foe.attackCd = 0;
    foe.telegraph = 0.01;
    world.players.bram.x = 640;
    world.players.bram.y = 360;
    world.players.vex.x = 200;
    world.players.vex.y = 500;
    world.step(0.05, intents({ bram: { shield: true } }));
    expect(world.projectiles.some((p) => p.kind === "mortar") || world.hazards.length > 0).toBe(true);

    const shell = world.projectiles.find((p) => p.kind === "mortar" && p.hostile);
    if (shell) {
      shell.x = world.players.bram.x;
      shell.y = world.players.bram.y;
      world.step(0.05, intents({ bram: { shield: true } }));
      expect(world.projectiles.some((p) => p.kind === "mortar" && !p.hostile)).toBe(true);
    } else {
      expect(world.hazards.some((h) => h.r >= 40)).toBe(true);
    }
  });

  it("lets the free hero sever a Chain-Binder tether for a bonus stun", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    const foe = world.spawn("chainBinder", 640, 300, 90, 18);
    foe.attackCd = 0;
    foe.telegraph = 0.01;
    world.players.vex.x = 600;
    world.players.vex.y = 320;
    world.players.bram.x = 700;
    world.players.bram.y = 320;
    world.step(0.05, intents());
    expect(world.chainBind?.hero).toBeTruthy();

    const bound = world.chainBind!.hero;
    const free: CharId = bound === "vex" ? "bram" : "vex";
    hold(world, free, (world.players[bound].x + foe.x) / 2, (world.players[bound].y + foe.y) / 2);
    world.players[free].facing = Math.atan2(foe.y - world.players[free].y, foe.x - world.players[free].x);
    world.step(0.05, intents({ [free]: { attack: true, dash: true, ax: 1, ay: 0 } }));
    expect(world.chainBind).toBeNull();
    expect(foe.stunned).toBeGreaterThan(0.5);
  });
});

describe("mini-boss, Floor 4, and Mirror Twins", () => {
  it("spawns the Cinder Warden mid-run with a breakable core shield", () => {
    const world = new CombatWorld();
    world.startRoom(2, 3, false, ["ashWretch"]);
    const warden = world.enemies.find((e) => e.kind === "cinderWarden");
    expect(warden).toBeTruthy();
    expect(warden!.shielded).toBe(true);

    warden!.marked = true;
    world.players.bram.x = warden!.x;
    world.players.bram.y = warden!.y + 20;
    world.players.bram.abilityCd = 0;
    world.step(0.05, intents({ bram: { ability: true } }));
    expect(warden!.shielded).toBe(false);
  });

  it("names Floor 4 the Astral Spire and uses the spire biome", () => {
    expect(biomeForFloor(4)).toBe("spire");
    const world = new CombatWorld();
    world.startRoom(4, 1, false, ["ashWretch"]);
    expect(world.floor).toBe(4);
    expect(world.enemies.some((e) => ["ironPhalanx", "hexWeaver", "cinderMortar", "chainBinder"].includes(e.kind))).toBe(true);
  });

  it("spawns Mirror Twins with swapping shields and a tethered phase-two sweep", () => {
    const world = new CombatWorld();
    world.startRoom(4, 4, true, ["ashWretch"]);
    const solis = world.enemies.find((e) => e.kind === "solis");
    const umbra = world.enemies.find((e) => e.kind === "umbra");
    expect(solis).toBeTruthy();
    expect(umbra).toBeTruthy();
    expect(world.enemies.some((e) => e.kind === "sovereign")).toBe(false);

    solis!.hp = solis!.maxHp * 0.4;
    umbra!.hp = umbra!.maxHp * 0.4;
    world.step(0.05, intents());
    expect(solis!.phase).toBe(2);
    expect(umbra!.phase).toBe(2);

    const before = world.players.vex.hp + world.players.bram.hp;
    world.players.vex.x = 300;
    world.players.bram.x = 980;
    world.twinSweep = 0.01;
    world.step(0.05, intents());
    expect(world.twinSweepWindup).toBeGreaterThan(0.5);
    for (let i = 0; i < 30; i++) world.step(0.05, intents());
    expect(world.players.vex.hp + world.players.bram.hp).toBeLessThan(before);

    world.players.vex.hp = world.players.vex.maxHp;
    world.players.bram.hp = world.players.bram.maxHp;
    world.players.vex.x = 600;
    world.players.bram.x = 680;
    world.players.bram.pulseCd = 0;
    world.step(0.05, intents({ bram: { pulse: true } }));
    const safe = world.players.vex.hp + world.players.bram.hp;
    world.twinSweep = 0.01;
    world.step(0.05, intents());
    expect(world.players.vex.hp + world.players.bram.hp).toBe(safe);
  });
});
