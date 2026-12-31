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
