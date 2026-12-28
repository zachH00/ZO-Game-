export interface ToneRecipe {
  id: string;
  wave: OscillatorType;
  freq: number;
  dur: number;
  gain: number;
  slide: number;
  noise: number;
  filter: number;
}

export interface FloorGroove {
  id: string;
  floor: number;
  name: string;
  bpm: number;
  notes: number[];
  bass: number;
  gain: number;
}

const tone = (id: string, wave: OscillatorType, freq: number, dur: number, gain: number, slide = 0, noise = 0, filter = 900): ToneRecipe => ({
  id,
  wave,
  freq,
  dur,
  gain,
  slide,
  noise,
  filter,
});

export const RECIPES: Record<string, ToneRecipe> = {};

function add(recipe: ToneRecipe): void {
  RECIPES[recipe.id] = recipe;
}

add(tone("weapon.twinblades", "triangle", 620, 0.09, 0.045, 180, 0.03, 1800));
add(tone("weapon.glaive", "sawtooth", 240, 0.16, 0.04, -90, 0.045, 700));
add(tone("weapon.chakrams", "square", 480, 0.14, 0.035, 260, 0.02, 2200));
add(tone("weapon.aegis", "square", 180, 0.11, 0.05, -70, 0.06, 900));
add(tone("weapon.greathammer", "sine", 70, 0.28, 0.07, -28, 0.08, 240));
add(tone("weapon.halberd", "triangle", 310, 0.12, 0.042, 40, 0.025, 1400));

const ENEMY_KINDS = [
  "ashWretch",
  "kilnSpitter",
  "shieldedRusher",
  "mortarSplitter",
  "riftStalker",
  "ironPhalanx",
  "hexWeaver",
  "cinderMortar",
  "chainBinder",
  "kilnHeart",
  "ossuaryHeart",
  "sovereign",
  "cinderWarden",
  "solis",
  "umbra",
] as const;

const ENEMY_TIMBRE: Record<string, { freq: number; wave: OscillatorType; filter: number }> = {
  ashWretch: { freq: 260, wave: "square", filter: 1200 },
  kilnSpitter: { freq: 340, wave: "sawtooth", filter: 1600 },
  shieldedRusher: { freq: 150, wave: "square", filter: 700 },
  mortarSplitter: { freq: 120, wave: "sawtooth", filter: 500 },
  riftStalker: { freq: 190, wave: "triangle", filter: 900 },
  ironPhalanx: { freq: 110, wave: "square", filter: 600 },
  hexWeaver: { freq: 420, wave: "sine", filter: 1800 },
  cinderMortar: { freq: 90, wave: "sawtooth", filter: 400 },
  chainBinder: { freq: 200, wave: "triangle", filter: 1400 },
  kilnHeart: { freq: 80, wave: "sawtooth", filter: 320 },
  ossuaryHeart: { freq: 520, wave: "sine", filter: 2400 },
  sovereign: { freq: 140, wave: "square", filter: 700 },
  cinderWarden: { freq: 95, wave: "sawtooth", filter: 360 },
  solis: { freq: 360, wave: "triangle", filter: 1600 },
  umbra: { freq: 180, wave: "sine", filter: 800 },
};

for (const kind of ENEMY_KINDS) {
  const timbre = ENEMY_TIMBRE[kind]!;
  add(tone(`enemy.${kind}.telegraph`, timbre.wave, timbre.freq * 1.4, 0.16, 0.03, 80, 0.02, timbre.filter));
  add(tone(`enemy.${kind}.attack`, timbre.wave, timbre.freq, 0.2, 0.05, -60, 0.05, timbre.filter * 0.7));
  add(tone(`enemy.${kind}.phase`, "sawtooth", Math.max(50, timbre.freq * 0.6), 0.42, 0.06, -40, 0.07, 500));
}

add(tone("ability.dash", "sine", 440, 0.1, 0.034, 260, 0.01, 2000));
add(tone("ability.guard", "triangle", 220, 0.08, 0.03, 30, 0.02, 800));
add(tone("ability.parry", "square", 880, 0.1, 0.04, -220, 0.03, 2400));
add(tone("ability.shatterSpark", "sawtooth", 160, 0.22, 0.055, 220, 0.06, 900));
add(tone("ability.tetherRicochet", "triangle", 540, 0.16, 0.04, 300, 0.02, 1800));
add(tone("ability.bulwark", "sine", 200, 0.2, 0.045, 140, 0.03, 700));
add(tone("ability.evolution", "triangle", 660, 0.36, 0.05, 220, 0, 1600));
add(tone("ability.detonate", "sawtooth", 100, 0.26, 0.06, -30, 0.08, 480));
add(tone("ability.flask", "sine", 520, 0.16, 0.04, 160, 0, 1200));
add(tone("ability.hurt", "square", 140, 0.12, 0.04, -50, 0.03, 500));
add(tone("ability.mark", "triangle", 740, 0.09, 0.035, 180, 0, 2000));
add(tone("ability.shatter", "sawtooth", 90, 0.24, 0.055, -36, 0.07, 360));
add(tone("ability.beam", "sawtooth", 220, 0.2, 0.04, 480, 0.02, 1400));
add(tone("ability.seismic", "sine", 60, 0.22, 0.05, -16, 0.06, 220));
add(tone("ui.draftOpen", "triangle", 480, 0.08, 0.03, 60, 0, 1400));
add(tone("ui.draftPick", "sine", 720, 0.12, 0.035, 120, 0, 1800));
add(tone("ui.puzzle", "triangle", 640, 0.2, 0.04, 200, 0, 1600));
add(tone("ui.room", "sine", 300, 0.18, 0.028, 40, 0.01, 900));
add(tone("ui.click", "triangle", 360, 0.06, 0.028, 40, 0, 1400));
add(tone("ui.boom", "sawtooth", 70, 0.24, 0.05, -20, 0.08, 280));

export const FLOOR_GROOVES: FloorGroove[] = [
  { id: "sanctuary", floor: 0, name: "Sanctuary", bpm: 68, notes: [220, 261.63, 329.63, 246.94], bass: 110, gain: 0.03 },
  { id: "kiln", floor: 1, name: "Sunken Kiln", bpm: 86, notes: [146.83, 174.61, 196, 164.81], bass: 73.42, gain: 0.034 },
  { id: "ossuary", floor: 2, name: "Glass Ossuary", bpm: 76, notes: [196, 233.08, 293.66, 246.94], bass: 98, gain: 0.03 },
  { id: "vault", floor: 3, name: "Crown Vault", bpm: 94, notes: [164.81, 196, 246.94, 220], bass: 82.41, gain: 0.034 },
  { id: "spire", floor: 4, name: "Astral Spire", bpm: 102, notes: [220, 277.18, 329.63, 369.99], bass: 110, gain: 0.036 },
];

export const MASTER_CHAIN = ["gain", "compressor", "limiter"] as const;

export function grooveFor(floor: number, sanctuary: boolean): FloorGroove {
  if (sanctuary) return FLOOR_GROOVES[0]!;
  return FLOOR_GROOVES.find((g) => g.floor === floor) ?? FLOOR_GROOVES[1]!;
}

export function pitched(freq: number, rng: () => number = Math.random): number {
  const jitter = (rng() - 0.5) * 0.07;
  return Math.max(28, freq * (1 + jitter));
}

const BY_TYPE: Record<string, string> = {
  hit: "weapon.twinblades",
  mark: "ability.mark",
  shatter: "ability.shatter",
  dash: "ability.dash",
  beam: "ability.beam",
  parry: "ability.parry",
  flask: "ability.flask",
  hurt: "ability.hurt",
  boom: "ui.boom",
  down: "ability.hurt",
};

export function cueForEvent(ev: { type: string; cue?: string }): string | null {
  if (ev.cue && RECIPES[ev.cue]) return ev.cue;
  if (ev.type === "cue") return null;
  return BY_TYPE[ev.type] ?? null;
}

export function weaponCue(id: string): string {
  return `weapon.${id}`;
}

export function telegraphCue(kind: string): string {
  return `enemy.${kind}.telegraph`;
}

export function attackCue(kind: string): string {
  return `enemy.${kind}.attack`;
}

export function phaseCue(kind: string): string {
  return `enemy.${kind}.phase`;
}
