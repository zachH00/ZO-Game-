import type { Intent } from "../input/input";
import { thinkPartner } from "./ai";
import { CombatWorld } from "./world";
import type { CharId } from "./types";

export type BotSkill = "novice" | "standard" | "aggressive";

export interface BalanceReport {
  runs: number;
  wins: number;
  winRate: number;
  avgSeconds: number;
  avgWinSeconds: number;
  maxFloor: number;
  deaths: Record<string, number>;
}

function dodgeHazards(world: CombatWorld, id: CharId, intent: Intent): void {
  const me = world.players[id];
  const hazard = world.hazards.find((h) => h.telegraph > 0 && Math.hypot(h.x - me.x, h.y - me.y) < h.r + 64);
  if (!hazard) return;
  const side = id === "vex" ? -1 : 1;
  let dx = me.x - hazard.x + side * 50;
  let dy = me.y - hazard.y;
  if (me.x < 140) dx = Math.abs(dx) + 40;
  if (me.x > 1140) dx = -Math.abs(dx) - 40;
  if (me.y < 150) dy = Math.abs(dy) + 40;
  if (me.y > 580) dy = -Math.abs(dy) - 40;
  intent.mx = dx === 0 && dy === 0 ? side : dx;
  intent.my = dy;
  if (me.dashCd <= 0 || hazard.telegraph < 0.28) intent.dash = true;
}

function noviceBot(world: CombatWorld, id: CharId, t: number): Intent {
  const intent = thinkPartner(world, id);
  intent.dash = false;
  intent.ability = false;
  intent.pulse = false;
  if (Math.floor(t * 2) % 3 !== 0) intent.attack = false;
  intent.flask = false;
  if (world.players[id].hp < 18) intent.mx *= 0.2;
  return intent;
}

function aggressiveBot(world: CombatWorld, id: CharId, t: number): Intent {
  const intent = thinkPartner(world, id);
  if (Math.floor(t * 4) % 6 === 0) intent.dash = false;
  if (Math.floor(t * 3) % 7 === 0) intent.attack = false;
  intent.flask = world.players[id].hp < world.players[id].maxHp * 0.36;
  return intent;
}

function solvePuzzle(world: CombatWorld, intents: Record<CharId, Intent>): void {
  const puzzle = world.puzzle;
  if (!puzzle || puzzle.solved) return;
  if (puzzle.kind === "dualLane") {
    world.players.vex.x = 300;
    world.players.bram.x = 980;
    intents.vex = { ...intents.vex, mx: 0, my: 0 };
    intents.bram = { ...intents.bram, mx: 0, my: 0 };
  } else if (puzzle.kind === "gapChain") {
    world.players.bram.x = 640;
    world.players.bram.y = 360;
    world.players.vex.x = 980;
    world.players.vex.y = 360;
    intents.bram = { ...intents.bram, shield: true, mx: 0, my: 0 };
  } else if (puzzle.kind === "abilityGate") {
    intents.vex = { ...intents.vex, attack: true, ax: 1, ay: 0 };
    intents.bram = { ...intents.bram, pulse: true };
  } else if (puzzle.kind === "prism") {
    world.players.vex.x = puzzle.vault.x;
    world.players.vex.y = puzzle.vault.y;
    world.players.bram.x = puzzle.reflector.x;
    world.players.bram.y = puzzle.reflector.y;
    intents.vex = { ...intents.vex, attack: true, ax: 1, ay: 0 };
    intents.bram = { ...intents.bram, shield: true };
  }
}

export function simulateRun(seed: number, skill: BotSkill, maxSeconds = 1800): { win: boolean; seconds: number; death: string; floor: number } {
  const world = new CombatWorld();
  world.roomSeed = seed;
  let floor = 1;
  let room = 1;
  let t = 0;
  const dt = 0.05;
  let maxFloor = 1;
  world.startRoom(floor, room, false, ["ashWretch", "kilnSpitter"]);
  while (t < maxSeconds) {
    const intents: Record<CharId, Intent> =
      skill === "novice"
        ? { vex: noviceBot(world, "vex", t + seed), bram: noviceBot(world, "bram", t) }
        : skill === "aggressive"
          ? { vex: aggressiveBot(world, "vex", t), bram: aggressiveBot(world, "bram", t) }
          : { vex: thinkPartner(world, "vex"), bram: thinkPartner(world, "bram") };
    dodgeHazards(world, "vex", intents.vex);
    dodgeHazards(world, "bram", intents.bram);
    if (skill === "novice") {
      intents.vex.dash = false;
      intents.bram.dash = false;
    }
    if (skill === "aggressive" && Math.floor(t * 2) % 9 === 0) {
      intents.vex.attack = false;
    }
    for (const id of ["vex", "bram"] as const) {
      const me = world.players[id];
      if (skill === "standard" && me.hp < me.maxHp * 0.7) intents[id].flask = true;
    }
    solvePuzzle(world, intents);
    world.hitstop = 0;
    world.step(dt, intents);
    t += dt;
    maxFloor = Math.max(maxFloor, floor);
    const outcome = world.outcome();
    if (outcome === "permadeath") return { win: false, seconds: t, death: String(world.lastKiller), floor: maxFloor };
    if (outcome === "cleared") {
      if (world.chosenDoor === null && world.doors.length) {
        world.chooseDoor(0);
      }
      const boss = room >= 4 || world.boss;
      world.refillFlaskPartial();
      if (boss) {
        if (floor >= 4) return { win: true, seconds: t, death: "", floor: 4 };
        floor += 1;
        room = 1;
        world.startRoom(floor, room, false, ["ashWretch", "kilnSpitter", "cinderMortar"]);
        continue;
      }
      const door = world.chosenDoor !== null ? world.doors[world.chosenDoor] : null;
      if (door?.kind === "boss") room = 4;
      else if (door?.kind === "side") room = 5;
      else room = Math.min(3, room + 1);
      world.refillFlaskPartial();
      const side = room === 5;
      world.startRoom(floor, side ? 3 : room, room >= 4, ["ashWretch", "kilnSpitter", "cinderMortar"]);
      if (side) room = 3;
    }
  }
  return { win: false, seconds: t, death: "timeout", floor: maxFloor };
}

export function runBalance(opts: { runs: number; skill: BotSkill; seed?: number; maxSeconds?: number }): BalanceReport {
  const deaths: Record<string, number> = {};
  let wins = 0;
  let seconds = 0;
  let winSeconds = 0;
  let maxFloor = 1;
  for (let i = 0; i < opts.runs; i++) {
    const result = simulateRun((opts.seed ?? 1) + i * 17, opts.skill, opts.maxSeconds ?? 1800);
    seconds += result.seconds;
    maxFloor = Math.max(maxFloor, result.floor);
    if (result.win) {
      wins += 1;
      winSeconds += result.seconds;
    } else deaths[result.death || "unknown"] = (deaths[result.death || "unknown"] ?? 0) + 1;
  }
  return {
    runs: opts.runs,
    wins,
    winRate: wins / opts.runs,
    avgSeconds: seconds / opts.runs,
    avgWinSeconds: wins ? winSeconds / wins : 0,
    maxFloor,
    deaths,
  };
}
