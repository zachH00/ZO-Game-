export const FLOOR_NAMES = ["", "The Sunken Kiln", "The Glass Ossuary", "The Crown Vault", "The Astral Spire"];

export interface Boon {
  id: string;
  owner: "vex" | "bram" | "shared";
  name: string;
  desc: string;
  tag?: "duo" | "weapon" | "hammer" | "evolution" | "modifier" | "status";
  weapon?: string;
  requires?: string;
  requiresVex?: string[];
  requiresBram?: string[];
}

export type BoonKind = "hammer" | "evolution" | "duo" | "modifier" | "status" | "relic" | "common";

export function boonKind(id: string): BoonKind {
  if (id.startsWith("hammer-")) return "hammer";
  if (id.startsWith("evo-")) return "evolution";
  if (id.startsWith("duo-")) return "duo";
  if (id.startsWith("mod-")) return "modifier";
  if (id.startsWith("status-")) return "status";
  if (id.startsWith("risk")) return "relic";
  return "common";
}

export const BOONS: Boon[] = [
  { id: "vex-rapid", owner: "vex", name: "Spark Tempo", desc: "Vex attacks faster" },
  { id: "vex-mark", owner: "vex", name: "Lasting Brand", desc: "Marks last longer" },
  { id: "vex-dash", owner: "vex", name: "Second Blink", desc: "Dash recovers sooner" },
  { id: "vex-edge", owner: "vex", name: "Arc Bite", desc: "Arc hits harder" },
  { id: "vex-anchor", owner: "vex", name: "Deep Stake", desc: "Anchor returns faster" },
  { id: "vex-swift", owner: "vex", name: "Cinderstep", desc: "Vex moves faster" },
  { id: "vex-heart", owner: "vex", name: "Glass Heart", desc: "Vex gains max HP" },
  { id: "bram-slam", owner: "bram", name: "Wide Shatter", desc: "Bigger faster Shatter" },
  { id: "bram-burst", owner: "bram", name: "Kiln Detonation", desc: "Marked pops hit harder" },
  { id: "bram-beam", owner: "bram", name: "High Voltage", desc: "Wider Tether Beam" },
  { id: "bram-parry", owner: "bram", name: "Ward Mirror", desc: "Easier blocks and parries" },
  { id: "bram-swift", owner: "bram", name: "Iron March", desc: "Bram moves faster" },
  { id: "bram-heart", owner: "bram", name: "Bastion Heart", desc: "Bram gains max HP" },
  { id: "shared-flask", owner: "shared", name: "Shared Mercy", desc: "+1 Soul Flask charge" },
  { id: "risk-glass", owner: "shared", name: "Glass Vow", desc: "Hit harder · less HP" },
  { id: "weapon-glaive", owner: "vex", name: "Long Sunfire", desc: "Glaive reaches farther", tag: "weapon", weapon: "glaive" },
  { id: "weapon-chakram", owner: "vex", name: "Echo Discs", desc: "Returning discs hit harder", tag: "weapon", weapon: "chakrams" },
  { id: "weapon-frost", owner: "bram", name: "Rime Heart", desc: "Chill lasts longer", tag: "weapon", weapon: "greathammer" },
  { id: "weapon-halberd", owner: "bram", name: "Lance Psalm", desc: "Thrusts Mark harder", tag: "weapon", weapon: "halberd" },
  { id: "duo-spark", owner: "shared", name: "Shatter-Spark", desc: "Chilled hits explode", tag: "duo", requiresVex: ["vex-edge", "vex-rapid"], requiresBram: ["bram-burst", "weapon-frost"] },
  { id: "duo-ricochet", owner: "shared", name: "Chain Hymn", desc: "Tether chain reaches farther", tag: "duo", requiresVex: ["vex-mark"], requiresBram: ["bram-beam"] },
  { id: "duo-bulwark", owner: "shared", name: "Solar Vow", desc: "Dome strikes shockwave", tag: "duo", requiresVex: ["vex-anchor"], requiresBram: ["bram-parry"] },
  { id: "duo-tempo", owner: "shared", name: "Twin Tempo", desc: "Dash refreshes partner dash", tag: "duo", requiresVex: ["vex-swift"], requiresBram: ["bram-swift"] },
  { id: "duo-ember", owner: "shared", name: "Shared Ember", desc: "Revive buffs both heroes", tag: "duo", requiresVex: ["vex-heart"], requiresBram: ["bram-heart"] },
  { id: "duo-crossfire", owner: "shared", name: "Crossfire Brand", desc: "Shots through swing split", tag: "duo", requiresVex: ["vex-mark"], requiresBram: ["bram-slam"] },
  { id: "duo-step", owner: "shared", name: "Bulwark Step", desc: "Dash through guard waves", tag: "duo", requiresVex: ["vex-dash"], requiresBram: ["bram-parry"] },
  { id: "hammer-twinblades", owner: "vex", name: "Phantom Flurry", desc: "Every 3rd hit twins", tag: "hammer", weapon: "twinblades" },
  { id: "hammer-glaive", owner: "vex", name: "Blazing Orbit", desc: "Swings leave fire ring", tag: "hammer", weapon: "glaive" },
  { id: "hammer-chakrams", owner: "vex", name: "Split-Disc", desc: "Returning discs split", tag: "hammer", weapon: "chakrams" },
  { id: "hammer-aegis", owner: "bram", name: "Titan Ricochet", desc: "Shield waves bounce thrice", tag: "hammer", weapon: "aegis" },
  { id: "hammer-greathammer", owner: "bram", name: "Avalanche Chain", desc: "Slams drop ice pillars", tag: "hammer", weapon: "greathammer" },
  { id: "hammer-halberd", owner: "bram", name: "Starlight Skewer", desc: "Thrusts pull foes in", tag: "hammer", weapon: "halberd" },
  { id: "evo-twinblades", owner: "vex", name: "Hellfire Cyclone", desc: "Twinblades become storm", tag: "evolution", weapon: "twinblades", requires: "hammer-twinblades" },
  { id: "evo-glaive", owner: "vex", name: "Solar Tempest", desc: "Wider searing ring", tag: "evolution", weapon: "glaive", requires: "hammer-glaive" },
  { id: "evo-chakrams", owner: "vex", name: "Astral Orbitals", desc: "Discs orbit and linger", tag: "evolution", weapon: "chakrams", requires: "hammer-chakrams" },
  { id: "evo-aegis", owner: "bram", name: "Bastion Sovereign", desc: "Aegis wave jumps farther", tag: "evolution", weapon: "aegis", requires: "hammer-aegis" },
  { id: "evo-greathammer", owner: "bram", name: "Glacier Cataclysm", desc: "Wider freeze lane", tag: "evolution", weapon: "greathammer", requires: "hammer-greathammer" },
  { id: "evo-halberd", owner: "bram", name: "Runic Singularity", desc: "Beam pulls farther", tag: "evolution", weapon: "halberd", requires: "hammer-halberd" },
  { id: "mod-split", owner: "shared", name: "Split", desc: "Extra angled arcs", tag: "modifier" },
  { id: "mod-homing", owner: "shared", name: "Homing", desc: "Shots curve to foes", tag: "modifier" },
  { id: "mod-bounce", owner: "shared", name: "Bounce", desc: "Shots ricochet walls", tag: "modifier" },
  { id: "mod-orbit", owner: "shared", name: "Orbit", desc: "Burning motes circle you", tag: "modifier" },
  { id: "mod-trail", owner: "shared", name: "Trail", desc: "Dash leaves fire trail", tag: "modifier" },
  { id: "status-catalyst", owner: "shared", name: "Catalyst", desc: "Special doubles stacks", tag: "status" },
  { id: "status-detonate", owner: "shared", name: "Thermal Detonate", desc: "Special pops Burn Frost", tag: "status" },
  { id: "status-chain", owner: "shared", name: "Chain Exposure", desc: "Mark spreads Vulnerable", tag: "status" },
];

export function duoEligible(boon: Boon, owned: Set<string>): boolean {
  if (boon.tag !== "duo") return true;
  const vexNeed = boon.requiresVex ?? [];
  const bramNeed = boon.requiresBram ?? [];
  if (!vexNeed.length && !bramNeed.length) return true;
  return vexNeed.some((id) => owned.has(id)) && bramNeed.some((id) => owned.has(id));
}

export function duoReady(owned: Set<string>): boolean {
  return BOONS.some((boon) => boon.tag === "duo" && duoEligible(boon, owned));
}

export function duoNeedLine(boon: Boon): string {
  const names = [...(boon.requiresVex ?? []), ...(boon.requiresBram ?? [])]
    .map((id) => BOONS.find((item) => item.id === id)?.name ?? id)
    .slice(0, 2);
  return names.length ? `Needs: ${names.join(" + ")}` : "";
}

export function draftChoices(
  owner: "vex" | "bram",
  taken: Set<string>,
  weapons?: { vex: string; bram: string },
  owned?: Set<string>,
  rng: () => number = Math.random,
): Boon[] {
  const held = owned ?? taken;
  const pool = BOONS.filter((b) => {
    if (!((b.owner === owner || b.owner === "shared") && !taken.has(b.id))) return false;
    if (b.tag === "hammer" && weapons && b.weapon !== weapons[b.owner === "bram" ? "bram" : "vex"]) return false;
    if (b.tag === "evolution") {
      if (!weapons || !b.weapon || !b.requires) return false;
      const wielding = b.owner === "bram" ? weapons.bram : weapons.vex;
      if (wielding !== b.weapon || !held.has(b.requires)) return false;
    }
    if (b.tag === "duo" && !duoEligible(b, held)) return false;
    return true;
  });
  const preferred = pool.filter((b) => {
    if (b.weapon && weapons && (b.weapon === weapons.vex || b.weapon === weapons.bram)) return true;
    return false;
  });
  const picks: Boon[] = [];
  const take = (from: Boon[]) => {
    if (!from.length || picks.length >= 3) return;
    const i = Math.floor(rng() * from.length);
    const boon = from.splice(i, 1)[0]!;
    if (!picks.includes(boon)) picks.push(boon);
  };
  const duos = pool.filter((b) => b.tag === "duo");
  if (duos.length && rng() < 0.6) take(duos);
  const fav = preferred.filter((b) => !picks.includes(b));
  const rest = pool.filter((b) => !preferred.includes(b) && !picks.includes(b) && b.tag !== "duo");
  if (fav.length) take(fav);
  while (picks.length < 3 && (fav.length || rest.length || duos.length)) {
    take(fav.length && rng() < 0.55 ? fav : rest.length ? rest : duos.length ? duos : fav);
  }
  return picks;
}

export function keeperLine(deaths: number, killer: string | null, wins: number): string {
  if (wins > 0 && deaths === 0) return "Clean descent.";
  if (!killer || deaths === 0) return "Mark. Shatter. Stand together.";
  return "Try again.";
}
