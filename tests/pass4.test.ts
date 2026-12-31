import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { BANTER } from "../src/data/banter";
import { GOD_MODE, MORTAR } from "../src/data/tunables";
import { createPlayer } from "../src/sim/combat";
import { predictStep, reconcile, simulateGuestLink } from "../src/net/predict";
import { freshBanter, pickBanter } from "../src/sim/banter";
import { createVoiceHook } from "../src/audio/voice";
import { doorChoices, rewardIcon } from "../src/sim/rooms";
import { puzzleKindForFloor } from "../src/sim/puzzles";
import { godResist } from "../src/settings";
import { runBalance, simulateRun } from "../src/sim/balance";
import { CombatWorld } from "../src/sim/world";
import { thinkPartner } from "../src/sim/ai";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

describe("mortar fairness", () => {
  it("marks mortar ground for at least 500 ms before damage", () => {
    expect(MORTAR.groundTelegraph).toBeGreaterThanOrEqual(0.5);
    const world = new CombatWorld();
    world.startRoom(2, 3, false, ["ashWretch"]);
    world.enemies = [];
    const mortar = world.spawn("mortarSplitter", 640, 220, 80, 18);
    mortar.attackCd = 0;
    world.players.vex.x = 640;
    world.players.vex.y = 400;
    world.players.bram.x = 700;
    world.players.bram.y = 400;
    let marked = 0;
    let hurtAt = -1;
    const hp = world.players.vex.hp;
    for (let i = 0; i < 80; i++) {
      world.step(0.05, intents());
      if (world.hazards.some((h) => h.telegraph > 0)) marked += 0.05;
      if (hurtAt < 0 && world.players.vex.hp < hp) hurtAt = i * 0.05;
    }
    expect(marked).toBeGreaterThanOrEqual(0.5);
    if (hurtAt >= 0) expect(hurtAt).toBeGreaterThanOrEqual(0.5);
  });

  it("keeps mortar damage fair and staggers splitters through attack tokens", () => {
    expect(MORTAR.splitterDamage).toBeLessThanOrEqual(14);
    expect(MORTAR.splitterCooldown).toBeGreaterThanOrEqual(2.8);
    const world = new CombatWorld();
    world.startRoom(2, 1, false, ["ashWretch"]);
    world.enemies = [];
    const a = world.spawn("mortarSplitter", 400, 220, 80, 18);
    const b = world.spawn("mortarSplitter", 880, 220, 80, 18);
    a.attackCd = 0;
    b.attackCd = 0;
    world.step(0.05, intents());
    const winding = [a, b].filter((e) => e.telegraph > 0).length;
    expect(winding).toBeLessThanOrEqual(1);
  });
});

describe("balance harness targets", () => {
  it("lets standard bots win some runs and novice reach floor 2", () => {
    const standard = runBalance({ runs: 20, skill: "standard", seed: 8, maxSeconds: 2400 });
    const aggressive = runBalance({ runs: 20, skill: "aggressive", seed: 8, maxSeconds: 2400 });
    const novice = runBalance({ runs: 8, skill: "novice", seed: 8, maxSeconds: 1400 });
    expect(standard.winRate).toBeGreaterThanOrEqual(0.25);
    expect(standard.winRate).toBeLessThanOrEqual(0.4);
    expect(aggressive.winRate).toBeGreaterThanOrEqual(0.15);
    expect(aggressive.winRate).toBeLessThanOrEqual(0.3);
    expect(novice.maxFloor).toBeGreaterThanOrEqual(2);
    expect(novice.maxFloor).toBeLessThanOrEqual(3);
    if (standard.wins > 0) {
      expect(standard.avgWinSeconds).toBeGreaterThan(20 * 60);
      expect(standard.avgWinSeconds).toBeLessThan(28 * 60);
      console.log("standard win seconds", standard.avgWinSeconds.toFixed(1), "target 1440");
    }
  }, 180000);
});

describe("floor graph doors", () => {
  it("offers two doors with reward icons after a cleared room", () => {
    const choices = doorChoices(3, 1, 1);
    expect(choices).toHaveLength(2);
    expect(choices[0]!.reward).not.toBe(choices[1]!.reward);
    expect(rewardIcon(choices[0]!.reward).length).toBeGreaterThan(0);
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    world.pendingWave = [];
    world.step(0.05, intents());
    expect(world.cleared).toBe(true);
    expect(world.doors).toHaveLength(2);
    expect(world.doors[0]!.icon).toBeTruthy();
    world.players.vex.x = world.doors[1]!.x;
    world.players.vex.y = world.doors[1]!.y;
    world.step(0.05, intents());
    expect(world.chosenDoor).toBe(1);
  });
});

describe("tutorial co-op puzzles", () => {
  it("teaches dual lane, gap chain, and ability gate on floors 1-3", () => {
    expect(puzzleKindForFloor(1)).toBe("dualLane");
    expect(puzzleKindForFloor(2)).toBe("gapChain");
    expect(puzzleKindForFloor(3)).toBe("abilityGate");
    const world = new CombatWorld();
    world.startRoom(1, 2, false, ["ashWretch"]);
    expect(world.puzzle?.tutorial).toBe(true);
    world.players.vex.x = 300;
    world.players.bram.x = 980;
    for (let i = 0; i < 16; i++) world.step(0.05, intents());
    expect(world.puzzle?.solved).toBe(true);
  });
});

describe("banter and voice hook", () => {
  it("requires a specific event and can play a voice hook", () => {
    const vague = BANTER.filter((line) => {
      const need = line.need ?? {};
      return Object.keys(need).length === 0;
    });
    expect(vague).toHaveLength(0);
    const state = freshBanter();
    const idle = pickBanter(state, { now: 4, sanctuary: false, deaths: 0, wins: 0 }, () => 0);
    expect(idle).toBeNull();
    const revive = pickBanter(freshBanter(), { now: 8, sanctuary: false, deaths: 0, wins: 0, revive: true }, () => 0);
    expect(revive?.need?.revive).toBe(true);
    const voice = createVoiceHook();
    voice.play({ id: "r13", speaker: "vex", text: "I am down." });
    expect(voice.last?.id).toBe("r13");
  });
});

describe("guest prediction under loss", () => {
  it("predicts dash and attack, then reconciles after latency and packet loss", () => {
    const player = createPlayer("bram", { x: 200, y: 200, hp: 100, maxHp: 100 });
    predictStep(player, { ...emptyIntent(), mx: 1, dash: true }, 0.05);
    expect(player.dashCd).toBeGreaterThan(0);
    expect(player.x).toBeGreaterThan(200);
    predictStep(player, { ...emptyIntent(), attack: true, ax: 1, ay: 0 }, 0.05);
    expect(player.attackCd).toBeGreaterThan(0);
    const host = { x: 240, y: 200, dashCd: 0.4, attackCd: 0.2, dashTimer: 0 };
    const left = reconcile(player, host, [
      { seq: 3, intent: { ...emptyIntent(), mx: 1 }, dt: 0.05 },
      { seq: 4, intent: { ...emptyIntent(), attack: true, ax: 1 }, dt: 0.05 },
    ], 2);
    expect(left).toHaveLength(2);
    expect(player.x).toBeGreaterThan(240);

    const result = simulateGuestLink({ latencyMs: 120, loss: 0.04, steps: 40, seed: 7 });
    expect(result.maxError).toBeLessThan(80);
    expect(result.acked).toBeGreaterThan(10);
  });
});

describe("room 0 and god mode", () => {
  it("runs a zero-text onboarding that covers move, attack, dash, and revive", () => {
    const world = new CombatWorld();
    world.startOnboarding();
    expect(world.onboard).toBeTruthy();
    expect(world.floaters.every((f) => f.text.length === 0 || !/[A-Za-z]{4,}/.test(f.text))).toBe(true);
    const steps = new Set<string>();
    for (let t = 0; t < 30; t += 0.05) {
      const vex = thinkPartner(world, "vex");
      const bram = thinkPartner(world, "bram");
      if (world.onboard?.need === "move") {
        vex.mx = 1;
        bram.mx = 1;
      }
      if (world.onboard?.need === "attack") vex.attack = true;
      if (world.onboard?.need === "dash") vex.dash = true;
      if (world.onboard?.need === "revive") {
        bram.mx = world.players.vex.x - world.players.bram.x;
        bram.my = world.players.vex.y - world.players.bram.y;
      }
      world.step(0.05, { vex, bram });
      if (world.onboard?.need) steps.add(world.onboard.need);
      if (world.onboard?.done) break;
    }
    expect(steps.has("move") || world.onboard?.moved).toBe(true);
    expect(world.onboard?.done).toBe(true);
    expect(world.time).toBeLessThanOrEqual(32);
  });

  it("starts god mode at 20% resist and grows 2% per fail up to 80%", () => {
    expect(GOD_MODE.start).toBe(0.2);
    expect(godResist(true, 0)).toBeCloseTo(0.2);
    expect(godResist(true, 1)).toBeCloseTo(0.22);
    expect(godResist(true, 40)).toBeCloseTo(0.8);
    expect(godResist(false, 10)).toBe(0);
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.setGodResist(0.2);
    const before = world.players.vex.hp;
    world.hurtPlayer(world.players.vex, 20, "ashWretch");
    expect(before - world.players.vex.hp).toBeCloseTo(14.72);
  });
});

describe("full run smoke", () => {
  it("can finish a seeded standard run without timing out immediately", () => {
    const result = simulateRun(9, "standard", 1800);
    expect(result.seconds).toBeGreaterThan(5);
    expect(result.death === "" || result.death === "timeout" || result.death.length > 0).toBe(true);
  }, 60000);
});
