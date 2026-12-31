import type { StorageLike } from "./meta";

export const SETTINGS_KEY = "vex-bram-settings";

export interface GameSettings {
  music: number;
  sfx: number;
  ui: number;
  screenShake: boolean;
  damageNumbers: boolean;
  reducedMotion: boolean;
  colorblind: boolean;
  holdGuard: boolean;
  deadzone: number;
  haptics: boolean;
  keys: Record<string, string>;
}

export function defaultSettings(): GameSettings {
  return {
    music: 0.8,
    sfx: 1,
    ui: 0.9,
    screenShake: true,
    damageNumbers: true,
    reducedMotion: false,
    colorblind: false,
    holdGuard: true,
    deadzone: 0.18,
    haptics: true,
    keys: {
      attack: "KeyJ",
      dash: "KeyK",
      ability: "KeyL",
      flask: "Space",
      pulse: "KeyR",
      ping: "KeyG",
    },
  };
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function loadSettings(storage: StorageLike | null | undefined): GameSettings {
  const base = defaultSettings();
  if (!storage) return base;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...base,
      ...parsed,
      music: clamp01(typeof parsed.music === "number" ? parsed.music : base.music),
      sfx: clamp01(typeof parsed.sfx === "number" ? parsed.sfx : base.sfx),
      ui: clamp01(typeof parsed.ui === "number" ? parsed.ui : base.ui),
      deadzone: Math.max(0.05, Math.min(0.45, typeof parsed.deadzone === "number" ? parsed.deadzone : base.deadzone)),
      keys: { ...base.keys, ...(parsed.keys ?? {}) },
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: GameSettings, storage: StorageLike | null | undefined): void {
  if (!storage) return;
  storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
