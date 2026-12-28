import type { Boon } from "./content";
import { BOONS, boonKind } from "./content";

export const META_KEY = "vex-bram-bond-forge";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PerkSide {
  id: string;
  name: string;
  blurb: string;
}

export interface PerkPair {
  id: string;
  hero: "vex" | "bram" | "shared";
  title: string;
  costEmbers: number;
  costCrowns: number;
  a: PerkSide;
  b: PerkSide;
}

export const PERK_PAIRS: PerkPair[] = [
  {
    id: "vex-dash",
    hero: "vex",
    title: "Vex · Stride",
    costEmbers: 40,
    costCrowns: 0,
    a: { id: "quickStep", name: "Quick-Step", blurb: "Dash cooldown drops and the blink covers a little more ground." },
    b: { id: "afterimageDash", name: "Afterimage Dash", blurb: "The dash leaves a burning afterimage that brands whatever it crosses." },
  },
  {
    id: "bram-guard",
    hero: "bram",
    title: "Bram · Ward",
    costEmbers: 40,
    costCrowns: 0,
    a: { id: "bulwarkParry", name: "Bulwark Parry", blurb: "The parry window widens so a clean catch turns more shots around." },
    b: { id: "seismicGuard", name: "Seismic Guard", blurb: "Raising the guard stomps a short shockwave around Bram." },
  },
  {
    id: "shared-favor",
    hero: "shared",
    title: "Shared · Favor",
    costEmbers: 30,
    costCrowns: 1,
    a: { id: "relicFavor", name: "Relic Favor", blurb: "Boon drafts lean toward relics and duo gifts." },
    b: { id: "hammerFavor", name: "Hammer Favor", blurb: "Boon drafts lean toward a Forge Hammer for the equipped weapon." },
  },
];

export interface BondNode {
  id: "soulFlaskSurge" | "tetherConduit" | "twinMomentum" | "extraSoulFlask";
  name: string;
  blurb: string;
  costEmbers: number;
  costCrowns: number;
}

export const BOND_NODES: BondNode[] = [
  { id: "soulFlaskSurge", name: "Soul Flask Surge", blurb: "Drinking the shared flask grants both heroes a brief damage boost.", costEmbers: 50, costCrowns: 0 },
  { id: "tetherConduit", name: "Tether Conduit", blurb: "Tether combo pops restore a small sliver of HP to both heroes.", costEmbers: 60, costCrowns: 0 },
  { id: "twinMomentum", name: "Twin Momentum", blurb: "Alternating Vex and Bram hits builds a stacking co-op crit bonus.", costEmbers: 70, costCrowns: 1 },
  { id: "extraSoulFlask", name: "Extra Soul Flask", blurb: "+1 maximum Soul Flask charge for the run.", costEmbers: 80, costCrowns: 1 },
];

export interface TrialDef {
  id: "swiftFoes" | "armoredElites" | "scarceFlask" | "bossFrenzy" | "glassCannon";
  name: string;
  blurb: string;
  heat: number;
}

export const TRIALS: TrialDef[] = [
  { id: "swiftFoes", name: "Swift Foes", blurb: "Enemies close distance faster.", heat: 1 },
  { id: "armoredElites", name: "Armored Elites", blurb: "Elites and bosses enter with extra health.", heat: 2 },
  { id: "scarceFlask", name: "Scarce Flask", blurb: "The shared flask starts one charge thinner.", heat: 2 },
  { id: "bossFrenzy", name: "Boss Frenzy", blurb: "Boss attack cooldowns tick down faster.", heat: 3 },
  { id: "glassCannon", name: "Glass Cannon", blurb: "Both sides hit much harder. High risk, high payout.", heat: 4 },
];

export interface MetaState {
  embers: number;
  crowns: number;
  unlocked: string[];
  choice: Record<string, "a" | "b">;
  bonds: string[];
  trials: string[];
}

export interface ForgeMods {
  foeSpeed: number;
  eliteHp: number;
  scarceFlask: boolean;
  bossRate: number;
  damageDealt: number;
  damageTaken: number;
  dashCdMul: number;
  dashRangeMul: number;
  afterimage: boolean;
  parryBonus: number;
  seismicGuard: boolean;
  relicFavor: boolean;
  hammerFavor: boolean;
  flaskSurge: boolean;
  tetherHeal: number;
  twinMomentum: boolean;
  extraFlask: boolean;
  heat: number;
}

export function freshMeta(): MetaState {
  return { embers: 90, crowns: 1, unlocked: [], choice: {}, bonds: [], trials: [] };
}

export function trialHeat(state: MetaState): number {
  return TRIALS.reduce((sum, trial) => sum + (state.trials.includes(trial.id) ? trial.heat : 0), 0);
}

export function payoutMultiplier(heat: number): number {
  return 1 + Math.max(0, heat) * 0.25;
}

export function activePerkIds(state: MetaState): string[] {
  const ids: string[] = [];
  for (const pair of PERK_PAIRS) {
    if (!state.unlocked.includes(pair.id)) continue;
    const side = state.choice[pair.id] === "b" ? "b" : "a";
    ids.push(pair[side].id);
  }
  return ids;
}

export function forgeMods(state: MetaState): ForgeMods {
  const perks = new Set(activePerkIds(state));
  const trials = new Set(state.trials);
  const bonds = new Set(state.bonds);
  return {
    foeSpeed: trials.has("swiftFoes") ? 1.35 : 1,
    eliteHp: trials.has("armoredElites") ? 1.4 : 1,
    scarceFlask: trials.has("scarceFlask"),
    bossRate: trials.has("bossFrenzy") ? 1.45 : 1,
    damageDealt: trials.has("glassCannon") ? 1.45 : 1,
    damageTaken: trials.has("glassCannon") ? 1.45 : 1,
    dashCdMul: perks.has("quickStep") ? 0.72 : 1,
    dashRangeMul: perks.has("quickStep") ? 1.12 : perks.has("afterimageDash") ? 1.05 : 1,
    afterimage: perks.has("afterimageDash"),
    parryBonus: perks.has("bulwarkParry") ? 0.08 : 0,
    seismicGuard: perks.has("seismicGuard"),
    relicFavor: perks.has("relicFavor"),
    hammerFavor: perks.has("hammerFavor"),
    flaskSurge: bonds.has("soulFlaskSurge"),
    tetherHeal: bonds.has("tetherConduit") ? 8 : 0,
    twinMomentum: bonds.has("twinMomentum"),
    extraFlask: bonds.has("extraSoulFlask"),
    heat: trialHeat(state),
  };
}

export function neutralForge(): ForgeMods {
  return forgeMods({ embers: 0, crowns: 0, unlocked: [], choice: {}, bonds: [], trials: [] });
}

export interface MetaResult {
  state: MetaState;
  ok: boolean;
  reason?: string;
}

export function choosePerk(state: MetaState, pairId: string, side: "a" | "b"): MetaResult {
  const pair = PERK_PAIRS.find((p) => p.id === pairId);
  if (!pair) return { state, ok: false, reason: "unknown" };
  if (!state.unlocked.includes(pairId)) {
    if (state.embers < pair.costEmbers || state.crowns < pair.costCrowns) return { state, ok: false, reason: "short" };
    return {
      ok: true,
      state: {
        ...state,
        embers: state.embers - pair.costEmbers,
        crowns: state.crowns - pair.costCrowns,
        unlocked: [...state.unlocked, pairId],
        choice: { ...state.choice, [pairId]: side },
      },
    };
  }
  return { ok: true, state: { ...state, choice: { ...state.choice, [pairId]: side } } };
}

export function buyBond(state: MetaState, id: string): MetaResult {
  const node = BOND_NODES.find((n) => n.id === id);
  if (!node) return { state, ok: false, reason: "unknown" };
  if (state.bonds.includes(node.id)) return { state, ok: true };
  if (state.embers < node.costEmbers || state.crowns < node.costCrowns) return { state, ok: false, reason: "short" };
  return {
    ok: true,
    state: {
      ...state,
      embers: state.embers - node.costEmbers,
      crowns: state.crowns - node.costCrowns,
      bonds: [...state.bonds, node.id],
    },
  };
}

export function toggleTrial(state: MetaState, id: string): MetaState {
  if (!TRIALS.some((trial) => trial.id === id)) return state;
  const on = state.trials.includes(id);
  return { ...state, trials: on ? state.trials.filter((trial) => trial !== id) : [...state.trials, id] };
}

export function grantPayout(state: MetaState, kind: "room" | "boss" | "death"): MetaState {
  const mul = payoutMultiplier(trialHeat(state));
  const embers = Math.round((kind === "boss" ? 40 : kind === "room" ? 16 : 8) * mul);
  const crowns = kind === "boss" ? Math.max(1, Math.round(mul)) : 0;
  return { ...state, embers: state.embers + embers, crowns: state.crowns + crowns };
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function normalizeMeta(raw: unknown): MetaState {
  const blank: MetaState = { embers: 0, crowns: 0, unlocked: [], choice: {}, bonds: [], trials: [] };
  if (!raw || typeof raw !== "object") return blank;
  const o = raw as Partial<MetaState>;
  const choice: Record<string, "a" | "b"> = {};
  if (o.choice && typeof o.choice === "object") {
    for (const [key, value] of Object.entries(o.choice)) {
      if (value === "a" || value === "b") choice[key] = value;
    }
  }
  return {
    embers: typeof o.embers === "number" && Number.isFinite(o.embers) ? Math.max(0, Math.floor(o.embers)) : 0,
    crowns: typeof o.crowns === "number" && Number.isFinite(o.crowns) ? Math.max(0, Math.floor(o.crowns)) : 0,
    unlocked: asStringList(o.unlocked),
    choice,
    bonds: asStringList(o.bonds),
    trials: asStringList(o.trials).filter((id) => TRIALS.some((trial) => trial.id === id)),
  };
}

export function saveMeta(state: MetaState, storage: StorageLike): void {
  storage.setItem(META_KEY, JSON.stringify(state));
}

export function loadMeta(storage: StorageLike): MetaState {
  const raw = storage.getItem(META_KEY);
  if (!raw) return freshMeta();
  try {
    return normalizeMeta(JSON.parse(raw));
  } catch {
    return freshMeta();
  }
}

export function favorDraft(picks: Boon[], favor: "relic" | "hammer" | null, weapon?: string): Boon[] {
  if (!favor || picks.length < 3) return picks;
  const next = picks.slice();
  if (favor === "relic") {
    if (next.some((boon) => boonKind(boon.id) === "relic" || boonKind(boon.id) === "duo")) return next;
    const swap = BOONS.find((boon) => (boonKind(boon.id) === "relic" || boonKind(boon.id) === "duo") && !next.some((pick) => pick.id === boon.id));
    if (swap) next[2] = swap;
    return next;
  }
  if (next.some((boon) => boon.tag === "hammer" && (!weapon || boon.weapon === weapon))) return next;
  const hammer = BOONS.find((boon) => boon.tag === "hammer" && (!weapon || boon.weapon === weapon) && !next.some((pick) => pick.id === boon.id));
  if (hammer) next[2] = hammer;
  return next;
}
