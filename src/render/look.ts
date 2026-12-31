export interface LookTune {
  exposure: number;
  bloom: number;
  grade: number;
  fog: number;
  rim: number;
  shake: number;
}

export const DEFAULT_TUNE: LookTune = {
  exposure: 1,
  bloom: 1,
  grade: 1,
  fog: 1,
  rim: 1,
  shake: 1,
};

export const SHAKE_KEY = "zo-shake";

export function loadShakeScale(storage: Pick<Storage, "getItem"> | null | undefined): number {
  try {
    const raw = storage?.getItem(SHAKE_KEY);
    if (raw == null || raw === "") return 1;
    const value = Number(raw);
    return Number.isFinite(value) ? clamp(value, 0, 1.5) : 1;
  } catch {
    return 1;
  }
}

export function saveShakeScale(value: number, storage: Pick<Storage, "setItem"> | null | undefined): void {
  try {
    storage?.setItem(SHAKE_KEY, String(clamp(value, 0, 1.5)));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clampTune(tune: LookTune): LookTune {
  return {
    exposure: clamp(tune.exposure, 0.4, 2.2),
    bloom: clamp(tune.bloom, 0, 2.5),
    grade: clamp(tune.grade, 0, 2),
    fog: clamp(tune.fog, 0, 2.5),
    rim: clamp(tune.rim, 0, 3),
    shake: clamp(tune.shake, 0, 1.5),
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
