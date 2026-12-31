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

function aggressiveBot(world: CombatWorld, id: CharId, _t: number): Intent {
  const intent = thinkPartner(world, id);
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
    for (const id of ["vex", "bram"] as const) {
      const me = world.players[id];
      if (skill === "standard" && me.hp < me.maxHp * 0.42) intents[id].flask = true;
      if (skill === "aggressive" && me.hp < me.maxHp * 0.42) intents[id].flask = true;
    }
    solvePuzzle(world, intents);
    if (world.fountain) {
      world.players.vex.x = world.fountain.x - 20;
      world.players.bram.x = world.fountain.x + 20;
      world.players.vex.y = world.fountain.y;
      world.players.bram.y = world.fountain.y;
    }
    if (world.shopOpen && !world.shopBought) world.buyShop(world.gold >= 18 ? "heal" : "boon");
    if (world.shopDraft) world.shopDraft = false;
    if (world.bossCoopNeed) {
      const spots = world.ritualSpots();
      world.players.vex.x = spots.vex.x;
      world.players.vex.y = spots.vex.y;
      world.players.bram.x = spots.bram.x;
      world.players.bram.y = spots.bram.y;
    }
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
      t += world.boss ? 13 : 11;
      const boss = world.boss || room >= 12;
      world.refillFlaskPartial();
      if (boss) {
        if (floor >= 4) return { win: true, seconds: t, death: "", floor: 4 };
        floor += 1;
        room = 1;
        world.startRoom(floor, room, false, ["ashWretch", "kilnSpitter", "cinderMortar"]);
        continue;
      }
      const door = world.chosenDoor !== null ? world.doors[world.chosenDoor] : null;
      room = door?.room && door.room > room ? door.room : room + 1;
      if (room > 12) room = 12;
      world.refillFlaskPartial();
      world.startRoom(floor, room, room >= 12, ["ashWretch", "kilnSpitter", "cinderMortar"]);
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
