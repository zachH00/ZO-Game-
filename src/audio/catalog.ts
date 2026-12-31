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
  wave: OscillatorType;
  boss?: boolean;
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

add(tone("weapon.twinblades", "triangle", 620, 0.09, 0.22, 180, 0.16, 1800));
add(tone("weapon.sword", "sawtooth", 280, 0.14, 0.28, -120, 0.22, 900));
add(tone("weapon.glaive", "sawtooth", 240, 0.16, 0.22, -90, 0.2, 700));
add(tone("weapon.chakrams", "square", 480, 0.14, 0.2, 260, 0.12, 2200));
add(tone("weapon.aegis", "square", 180, 0.11, 0.24, -70, 0.22, 900));
add(tone("weapon.greathammer", "sine", 70, 0.28, 0.3, -28, 0.28, 240));
add(tone("weapon.halberd", "triangle", 310, 0.12, 0.22, 40, 0.14, 1400));
add(tone("weapon.rifle", "square", 140, 0.16, 0.32, -80, 0.34, 700));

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
  add(tone(`enemy.${kind}.telegraph`, timbre.wave, timbre.freq * 1.4, 0.16, 0.16, 80, 0.12, timbre.filter));
  add(tone(`enemy.${kind}.attack`, timbre.wave, timbre.freq, 0.2, 0.24, -60, 0.22, timbre.filter * 0.7));
  add(tone(`enemy.${kind}.phase`, "sawtooth", Math.max(50, timbre.freq * 0.6), 0.42, 0.28, -40, 0.26, 500));
}

add(tone("ability.dash", "sine", 440, 0.1, 0.2, 260, 0.08, 2000));
add(tone("ability.guard", "triangle", 220, 0.08, 0.18, 30, 0.1, 800));
add(tone("ability.parry", "square", 880, 0.1, 0.22, -220, 0.14, 2400));
add(tone("ability.shatterSpark", "sawtooth", 160, 0.22, 0.26, 220, 0.22, 900));
add(tone("ability.tetherRicochet", "triangle", 540, 0.16, 0.2, 300, 0.1, 1800));
add(tone("ability.bulwark", "sine", 200, 0.2, 0.22, 140, 0.12, 700));
add(tone("ability.evolution", "triangle", 660, 0.36, 0.24, 220, 0, 1600));
add(tone("ability.detonate", "sawtooth", 100, 0.26, 0.28, -30, 0.28, 480));
add(tone("ability.flask", "sine", 520, 0.16, 0.2, 160, 0, 1200));
add(tone("ability.hurt", "square", 140, 0.12, 0.22, -50, 0.14, 500));
add(tone("ability.mark", "triangle", 740, 0.09, 0.18, 180, 0, 2000));
add(tone("ability.shatter", "sawtooth", 90, 0.24, 0.28, -36, 0.26, 360));
add(tone("ability.cleave", "sawtooth", 180, 0.22, 0.3, -70, 0.24, 800));
add(tone("ability.blast", "square", 90, 0.26, 0.34, -40, 0.36, 420));
add(tone("ability.beam", "sawtooth", 220, 0.2, 0.22, 480, 0.12, 1400));
add(tone("ability.seismic", "sine", 60, 0.22, 0.24, -16, 0.22, 220));
add(tone("ui.draftOpen", "triangle", 480, 0.08, 0.18, 60, 0, 1400));
add(tone("ui.draftPick", "sine", 720, 0.12, 0.2, 120, 0, 1800));
add(tone("ui.puzzle", "triangle", 640, 0.2, 0.22, 200, 0, 1600));
add(tone("ui.room", "sine", 300, 0.18, 0.16, 40, 0.06, 900));
add(tone("ui.click", "triangle", 360, 0.06, 0.18, 40, 0, 1400));
add(tone("ui.boom", "sawtooth", 70, 0.24, 0.26, -20, 0.28, 280));
add(tone("ui.xp", "sine", 880, 0.1, 0.2, 220, 0, 2200));
add(tone("ui.levelup", "triangle", 523, 0.42, 0.28, 260, 0, 1800));
add(tone("ui.unlock", "sine", 660, 0.18, 0.26, 180, 0, 2000));

export const FLOOR_GROOVES: FloorGroove[] = [
  { id: "sanctuary", floor: 0, name: "Sanctuary", bpm: 68, notes: [220, 261.63, 329.63, 246.94], bass: 110, gain: 0.12, wave: "sine" },
  { id: "kiln", floor: 1, name: "Sunken Kiln", bpm: 92, notes: [146.83, 155.56, 174.61, 196], bass: 73.42, gain: 0.15, wave: "sawtooth" },
  { id: "ossuary", floor: 2, name: "Glass Ossuary", bpm: 72, notes: [207.65, 246.94, 311.13, 277.18], bass: 103.83, gain: 0.12, wave: "sine" },
  { id: "vault", floor: 3, name: "Crown Vault", bpm: 84, notes: [130.81, 164.81, 196, 246.94], bass: 65.41, gain: 0.14, wave: "square" },
  { id: "spire", floor: 4, name: "Astral Spire", bpm: 108, notes: [233.08, 293.66, 349.23, 415.3], bass: 116.54, gain: 0.13, wave: "triangle" },
  { id: "kiln-boss", floor: 1, name: "Kiln Heart", bpm: 118, notes: [110, 130.81, 146.83, 164.81], bass: 55, gain: 0.16, wave: "sawtooth", boss: true },
  { id: "ossuary-boss", floor: 2, name: "Ossuary Heart", bpm: 96, notes: [185, 220, 277.18, 329.63], bass: 92.5, gain: 0.15, wave: "triangle", boss: true },
  { id: "vault-boss", floor: 3, name: "Sovereign", bpm: 104, notes: [98, 123.47, 146.83, 185], bass: 49, gain: 0.16, wave: "square", boss: true },
  { id: "spire-boss", floor: 4, name: "Mirror Twins", bpm: 124, notes: [261.63, 311.13, 392, 466.16], bass: 130.81, gain: 0.15, wave: "sawtooth", boss: true },
];

export const MASTER_CHAIN = ["gain", "compressor", "limiter"] as const;

export function grooveFor(floor: number, sanctuary: boolean, boss = false): FloorGroove {
  if (sanctuary) return FLOOR_GROOVES[0]!;
  if (boss) return FLOOR_GROOVES.find((g) => g.boss && g.floor === floor) ?? FLOOR_GROOVES.find((g) => g.boss)!;
  return FLOOR_GROOVES.find((g) => !g.boss && g.floor === floor) ?? FLOOR_GROOVES[1]!;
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
  xp: "ui.xp",
  level: "ui.levelup",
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
