export const FLOOR_NAMES = ["", "The Sunken Kiln", "The Glass Ossuary", "The Crown Vault", "The Astral Spire"];

export interface Boon {
  id: string;
  owner: "vex" | "bram" | "shared";
  name: string;
  desc: string;
  tag?: "duo" | "weapon" | "hammer" | "evolution" | "modifier" | "status";
  weapon?: string;
  requires?: string;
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
  { id: "vex-rapid", owner: "vex", name: "Spark Tempo", desc: "Vex attacks faster. Marks land in a blur." },
  { id: "vex-mark", owner: "vex", name: "Lasting Brand", desc: "Marked lasts longer — more time to Shatter." },
  { id: "vex-dash", owner: "vex", name: "Second Blink", desc: "Vex dash recovers sooner. Keep the i-frames coming." },
  { id: "vex-edge", owner: "vex", name: "Arc Bite", desc: "Arc-blade hits harder." },
  { id: "vex-anchor", owner: "vex", name: "Deep Stake", desc: "Tether Anchor returns faster." },
  { id: "vex-swift", owner: "vex", name: "Cinderstep", desc: "Vex moves faster between pillars." },
  { id: "vex-heart", owner: "vex", name: "Glass Heart", desc: "Vex gains max HP." },
  { id: "bram-slam", owner: "bram", name: "Wide Shatter", desc: "Shatter Slam grows and returns sooner." },
  { id: "bram-burst", owner: "bram", name: "Kiln Detonation", desc: "Marked detonations hit much harder." },
  { id: "bram-beam", owner: "bram", name: "High Voltage", desc: "Tether Beam is wider and meaner." },
  { id: "bram-parry", owner: "bram", name: "Ward Mirror", desc: "Shield blocks more generously; parries come easier." },
  { id: "bram-swift", owner: "bram", name: "Iron March", desc: "Bram moves faster under fire." },
  { id: "bram-heart", owner: "bram", name: "Bastion Heart", desc: "Bram gains max HP." },
  { id: "shared-flask", owner: "shared", name: "Shared Mercy", desc: "The Soul Flask gains a charge. Spend it wisely." },
  { id: "risk-glass", owner: "shared", name: "Glass Vow", desc: "Relic: both hit harder, but max HP drops and the flask starts thinner." },
  { id: "weapon-glaive", owner: "vex", name: "Long Sunfire", desc: "Weapon: Sunfire Glaive arcs reach farther.", tag: "weapon", weapon: "glaive" },
  { id: "weapon-chakram", owner: "vex", name: "Echo Discs", desc: "Weapon: recalled Chakrams hit harder on the way home.", tag: "weapon", weapon: "chakrams" },
  { id: "weapon-frost", owner: "bram", name: "Rime Heart", desc: "Weapon: Greathammer chill and fissures last longer.", tag: "weapon", weapon: "greathammer" },
  { id: "weapon-halberd", owner: "bram", name: "Lance Psalm", desc: "Weapon: Halberd thrusts Mark, and the Tether lance bites deeper.", tag: "weapon", weapon: "halberd" },
  { id: "duo-spark", owner: "shared", name: "Shatter-Spark", desc: "Duo: Vex striking a Greathammer-chilled foe detonates a thermal burst.", tag: "duo" },
  { id: "duo-ricochet", owner: "shared", name: "Chain Hymn", desc: "Duo: Chakrams or a dash across the Tether chain farther.", tag: "duo" },
  { id: "duo-bulwark", owner: "shared", name: "Solar Vow", desc: "Duo: Sunfire Bulwark grows when Vex strikes inside the Aegis dome.", tag: "duo" },
  { id: "hammer-twinblades", owner: "vex", name: "Phantom Flurry", desc: "Hammer: every 3rd Twinblade hit unleashes twin spectral blades.", tag: "hammer", weapon: "twinblades" },
  { id: "hammer-glaive", owner: "vex", name: "Blazing Orbit", desc: "Hammer: Glaive swings leave a spinning solar ring.", tag: "hammer", weapon: "glaive" },
  { id: "hammer-chakrams", owner: "vex", name: "Split-Disc", desc: "Hammer: returning Chakrams split into two angled discs.", tag: "hammer", weapon: "chakrams" },
  { id: "hammer-aegis", owner: "bram", name: "Titan Ricochet", desc: "Hammer: shield waves ricochet between up to 3 enemies.", tag: "hammer", weapon: "aegis" },
  { id: "hammer-greathammer", owner: "bram", name: "Avalanche Chain", desc: "Hammer: slams trigger 3 cascading ice pillars forward.", tag: "hammer", weapon: "greathammer" },
  { id: "hammer-halberd", owner: "bram", name: "Starlight Skewer", desc: "Hammer: thrusts become a runic beam that pulls foes in.", tag: "hammer", weapon: "halberd" },
  { id: "evo-twinblades", owner: "vex", name: "Hellfire Cyclone", desc: "Evolution: Twinblades become a circling hellfire storm.", tag: "evolution", weapon: "twinblades", requires: "hammer-twinblades" },
  { id: "evo-glaive", owner: "vex", name: "Solar Tempest", desc: "Evolution: the Glaive's solar ring widens and sears harder.", tag: "evolution", weapon: "glaive", requires: "hammer-glaive" },
  { id: "evo-chakrams", owner: "vex", name: "Astral Orbitals", desc: "Evolution: Chakrams linger as orbiting astral discs.", tag: "evolution", weapon: "chakrams", requires: "hammer-chakrams" },
  { id: "evo-aegis", owner: "bram", name: "Bastion Sovereign", desc: "Evolution: the Aegis wave jumps farther and hits harder.", tag: "evolution", weapon: "aegis", requires: "hammer-aegis" },
  { id: "evo-greathammer", owner: "bram", name: "Glacier Cataclysm", desc: "Evolution: Avalanche pillars freeze a wider lane.", tag: "evolution", weapon: "greathammer", requires: "hammer-greathammer" },
  { id: "evo-halberd", owner: "bram", name: "Runic Singularity", desc: "Evolution: the Skewer beam pulls and brands a longer line.", tag: "evolution", weapon: "halberd", requires: "hammer-halberd" },
  { id: "mod-split", owner: "shared", name: "Split", desc: "Modifier: attacks throw extra angled arcs.", tag: "modifier" },
  { id: "mod-homing", owner: "shared", name: "Homing", desc: "Modifier: projectiles curve toward enemies.", tag: "modifier" },
  { id: "mod-bounce", owner: "shared", name: "Bounce", desc: "Modifier: projectiles ricochet off walls and pillars.", tag: "modifier" },
  { id: "mod-orbit", owner: "shared", name: "Orbit", desc: "Modifier: ember motes circle the hero and burn on contact.", tag: "modifier" },
  { id: "mod-trail", owner: "shared", name: "Trail", desc: "Modifier: dashes and shots leave burning ground.", tag: "modifier" },
  { id: "status-catalyst", owner: "shared", name: "Catalyst", desc: "Status: Special and Slam double Burn and Frost stacks.", tag: "status" },
  { id: "status-detonate", owner: "shared", name: "Thermal Detonate", desc: "Status: Special pops Burn and Frost for a burst.", tag: "status" },
  { id: "status-chain", owner: "shared", name: "Chain Exposure", desc: "Status: Mark also applies Vulnerable and spreads on kill.", tag: "status" },
];

export function draftChoices(
  owner: "vex" | "bram",
  taken: Set<string>,
  weapons?: { vex: string; bram: string },
  owned?: Set<string>,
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
    return true;
  });
  const preferred = pool.filter((b) => {
    if (b.tag === "duo") return true;
    if (b.weapon && weapons && (b.weapon === weapons.vex || b.weapon === weapons.bram)) return true;
    return false;
  });
  const picks: Boon[] = [];
  const take = (from: Boon[]) => {
    if (!from.length || picks.length >= 3) return;
    const i = Math.floor(Math.random() * from.length);
    const boon = from.splice(i, 1)[0]!;
    if (!picks.includes(boon)) picks.push(boon);
  };
  const fav = [...preferred];
  const rest = pool.filter((b) => !preferred.includes(b));
  if (fav.length) take(fav);
  while (picks.length < 3 && (fav.length || rest.length)) take(fav.length && Math.random() < 0.55 ? fav : rest.length ? rest : fav);
  return picks;
}

export function keeperLine(deaths: number, killer: string | null, wins: number): string {
  if (wins > 0 && deaths === 0) {
    return "The Crown cracked and still you stand. The Sanctuary remembers a clean descent.";
  }
  if (!killer || deaths === 0) {
    return "Two sparks. One flask. The kiln below does not care who you meant to be — only whether you Mark, Shatter, and stand in the ring.";
  }
  const lines: Record<string, string> = {
    ashWretch: "The least of the kiln still bite. Mark them. Let Bram break the brand.",
    kilnSpitter: "You drank too many bolts. Bram's shield is a door, not a decoration.",
    shieldedRusher: "They adapted to your range. Circle the shield. Strike the back.",
    mortarSplitter: "You huddled. The dungeon answered with fire from above. Split, then cross the beam.",
    riftStalker: "They severed the Tether because you leaned on it. Make the beam a surprise, not a habit.",
    kilnHeart: "The Kiln Heart slams, charges, and spits embers. Split the tells. Do not stand in the rings.",
    ossuaryHeart: "The Ossuary Heart fans crystal, plants glass, and blinks. Watch the floor, then the flash.",
    sovereign: "The Split Sovereign wants you apart and afraid. Cross the beam anyway.",
    ironPhalanx: "The tower shield ate the front. Circle it, or let Bram break the guard.",
    hexWeaver: "The Hex-Weaver blinks when rushed. Leave the ring before it blooms.",
    cinderMortar: "The mortar paints the floor first. Step out, or let the Aegis dome throw it back.",
    chainBinder: "One of you was chained. The free blade cuts the tether.",
    cinderWarden: "The Cinder Warden's core stays shut until the brand lands and Bram shatters it.",
    solis: "Solis wants Vex's mark. Umbra wants Bram's slam. Do not trade the wrong blow.",
    umbra: "Umbra holds the line. Break the sentinel, then stand together when the twins sweep.",
    bleed: "One of you fell and the ring went cold. Embers are scarce. Spend the revive like a blade.",
    hazard: "The floor itself took you. Watch the telegraphs. The dungeon always tells the truth first.",
  };
  return lines[killer] ?? "You returned as ash and argument. Tell me what killed you by surviving it next time.";
}
