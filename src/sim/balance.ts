import { emptyIntent, type Intent } from "../input/input";
import { thinkPartner } from "./ai";
import { CombatWorld } from "./world";
import type { CharId } from "./types";

export type BotSkill = "novice" | "standard" | "aggressive";

export interface BalanceReport {
  runs: number;
  wins: number;
  winRate: number;
  avgSeconds: number;
  deaths: Record<string, number>;
}

function bot(world: CombatWorld, id: CharId, skill: BotSkill, t: number): Intent {
  const intent = emptyIntent();
  const me = world.players[id];
  const foe = world.enemies.filter((e) => e.hp > 0).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  if (!foe) {
    intent.mx = 640 - me.x > 0 ? 1 : -1;
    return intent;
  }
  const dx = foe.x - me.x;
  const dy = foe.y - me.y;
  intent.ax = dx;
  intent.ay = dy;
  const dist = Math.hypot(dx, dy);
  const reach = id === "bram" ? 180 : 70;
  if (dist > reach) {
    intent.mx = dx;
    intent.my = dy;
  }
  if (skill === "novice" && Math.floor(t * 2) % 4 === 0) intent.attack = dist < reach + 20;
  else if (dist < reach + 24) intent.attack = true;
  if (skill !== "novice" && foe.telegraph > 0 && dist < 110) intent.dash = true;
  if (me.abilityCd <= 0 && dist < 140) intent.ability = true;
  if (id === "bram" && foe.marked && dist < 110) intent.ability = true;
  if (id === "bram" && skill !== "novice") intent.pulse = world.beamTimer <= 0 && dist < 160;
  if (me.hp < me.maxHp * 0.35) intent.flask = true;
  return intent;
}

export function simulateRun(seed: number, skill: BotSkill, maxSeconds = 90): { win: boolean; seconds: number; death: string } {
  const world = new CombatWorld();
  let floor = 1;
  let room = 1;
  let t = 0;
  const dt = 0.05;
  world.startRoom(floor, room, false, ["ashWretch"]);
  while (t < maxSeconds) {
    const intents = skill === "novice"
      ? { vex: bot(world, "vex", skill, t + seed), bram: bot(world, "bram", skill, t) }
      : { vex: thinkPartner(world, "vex"), bram: thinkPartner(world, "bram") };
    for (const id of ["vex", "bram"] as const) {
      const me = world.players[id];
      const threat = world.enemies.find((e) => e.telegraph > 0 && Math.hypot(e.x - me.x, e.y - me.y) < 120);
      if (threat && me.dashCd <= 0) intents[id].dash = true;
      if (me.hp < me.maxHp * 0.55) intents[id].flask = true;
    }
    if (world.puzzle && !world.puzzle.solved) {
      const puzzle = world.puzzle;
      world.players.vex.x = puzzle.kind === "dualLane" ? 300 : puzzle.vault.x;
      world.players.vex.y = puzzle.vault.y;
      world.players.bram.x = puzzle.kind === "dualLane" ? 980 : puzzle.reflector.x;
      world.players.bram.y = puzzle.reflector.y;
      intents.vex = { ...intents.vex, mx: 0, my: 0, attack: true, ax: 1, ay: 0 };
      intents.bram = { ...intents.bram, mx: 0, my: 0, shield: true, pulse: true };
    }
    world.hitstop = 0;
    world.step(dt, intents);
    t += dt;
    const outcome = world.outcome();
    if (outcome === "permadeath") return { win: false, seconds: t, death: String(world.lastKiller) };
    if (outcome === "cleared") {
      if (room >= 4) {
        if (floor >= 4) return { win: true, seconds: t, death: "" };
        floor += 1;
        room = 1;
      } else room += 1;
      world.startRoom(floor, room, room > 3, ["ashWretch", "kilnSpitter"]);
    }
  }
  return { win: false, seconds: t, death: "timeout" };
}

export function runBalance(opts: { runs: number; skill: BotSkill; seed?: number; maxSeconds?: number }): BalanceReport {
  const deaths: Record<string, number> = {};
  let wins = 0;
  let seconds = 0;
  for (let i = 0; i < opts.runs; i++) {
    const result = simulateRun((opts.seed ?? 1) + i * 17, opts.skill, opts.maxSeconds ?? 80);
    seconds += result.seconds;
    if (result.win) wins += 1;
    else deaths[result.death || "unknown"] = (deaths[result.death || "unknown"] ?? 0) + 1;
  }
  return { runs: opts.runs, wins, winRate: wins / opts.runs, avgSeconds: seconds / opts.runs, deaths };
}
