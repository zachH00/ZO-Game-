import { BANTER, type BanterLine } from "../data/banter";

export interface BanterState {
  seen: string[];
  runSeen: string[];
  lastAt: number;
  runs: number;
}

export interface BanterContext {
  now: number;
  sanctuary: boolean;
  deaths: number;
  wins: number;
  bossKilled?: string;
  diedTo?: string;
  revive?: boolean;
  duo?: boolean;
  bossIntro?: string;
  floor?: number;
}

export function freshBanter(): BanterState {
  return { seen: [], runSeen: [], lastAt: -999, runs: 0 };
}

function eligible(line: BanterLine, state: BanterState, ctx: BanterContext, rng: () => number): boolean {
  if (line.playOnce && state.seen.includes(line.id)) return false;
  if (line.playOncePerRun && state.runSeen.includes(line.id)) return false;
  if ((line.minRuns ?? 0) > state.runs) return false;
  if (line.requiredLines?.some((id) => !state.seen.includes(id))) return false;
  if (line.forbiddenLines?.some((id) => state.seen.includes(id))) return false;
  if (ctx.now - state.lastAt < (line.cooldown ?? 0)) return false;
  if ((line.chance ?? 1) < rng()) return false;
  const need = line.need ?? {};
  if (need.sanctuary && !ctx.sanctuary) return false;
  if (need.sanctuary === false && ctx.sanctuary) return false;
  if (need.deaths !== undefined && ctx.deaths < need.deaths) return false;
  if (need.wins !== undefined && ctx.wins < need.wins) return false;
  if (need.bossKilled && ctx.bossKilled !== need.bossKilled) return false;
  if (need.diedTo && ctx.diedTo !== need.diedTo) return false;
  if (need.revive && !ctx.revive) return false;
  if (need.duo && !ctx.duo) return false;
  if (need.bossIntro && ctx.bossIntro !== need.bossIntro) return false;
  if (need.floor !== undefined && ctx.floor !== need.floor) return false;
  if (!need.sanctuary && !need.revive && !need.duo && !need.bossIntro && ctx.sanctuary) return false;
  return true;
}

export function pickBanter(state: BanterState, ctx: BanterContext, rng: () => number = Math.random): BanterLine | null {
  const pool = BANTER.filter((line) => eligible(line, state, ctx, rng));
  if (!pool.length) return null;
  const line = pool[Math.floor(rng() * pool.length)]!;
  state.seen.push(line.id);
  state.runSeen.push(line.id);
  state.lastAt = ctx.now;
  return line;
}
