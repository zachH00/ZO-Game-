export const FLOOR_NAMES = ["", "The Sunken Kiln", "The Glass Ossuary", "The Crown Vault"];

export interface Boon {
  id: string;
  owner: "vex" | "bram" | "shared";
  name: string;
  desc: string;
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
];

export function draftChoices(owner: "vex" | "bram", taken: Set<string>): Boon[] {
  const pool = BOONS.filter((b) => (b.owner === owner || b.owner === "shared") && !taken.has(b.id));
  const picks: Boon[] = [];
  const copy = [...pool];
  while (picks.length < 3 && copy.length) {
    const i = Math.floor(Math.random() * copy.length);
    picks.push(copy.splice(i, 1)[0]!);
  }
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
    bleed: "One of you fell and the ring went cold. Embers are scarce. Spend the revive like a blade.",
    hazard: "The floor itself took you. Watch the telegraphs. The dungeon always tells the truth first.",
  };
  return lines[killer] ?? "You returned as ash and argument. Tell me what killed you by surviving it next time.";
}
