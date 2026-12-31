export type GraphicsMode = "auto" | "low" | "medium" | "high";
export type QualityTier = "low" | "medium" | "high";

export const GRAPHICS_KEY = "zo-graphics";
export const GRAPHICS_MODES: GraphicsMode[] = ["auto", "low", "medium", "high"];

export interface QualitySettings {
  tier: QualityTier;
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  shadowSoft: boolean;
  bloom: boolean;
  bloomScale: number;
  postScale: number;
  maxPointLights: number;
  particleDensity: number;
  antialias: boolean;
  smaa: boolean;
  pruneSmallShadows: boolean;
  cheapMaterials: boolean;
  blobShadows: boolean;
  envIbl: boolean;
  ssao: boolean;
  foliage: number;
  gpuParticles: boolean;
  godRays: boolean;
  decals: boolean;
  rim: boolean;
  actorShadows: boolean;
}

export interface AutoScaleState {
  tier: QualityTier;
  slowMs: number;
  fastMs: number;
}

const SETTINGS: Record<QualityTier, Omit<QualitySettings, "tier">> = {
  high: {
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 2048,
    shadowSoft: true,
    bloom: true,
    bloomScale: 0.5,
    postScale: 1,
    maxPointLights: 6,
    particleDensity: 1,
    antialias: true,
    smaa: true,
    pruneSmallShadows: true,
    cheapMaterials: false,
    blobShadows: false,
    envIbl: true,
    ssao: true,
    foliage: 1,
    gpuParticles: true,
    godRays: true,
    decals: true,
    rim: true,
    actorShadows: false,
  },
  medium: {
    pixelRatioCap: 1,
    shadows: true,
    shadowMapSize: 1024,
    shadowSoft: true,
    bloom: true,
    bloomScale: 0.5,
    postScale: 0.5,
    maxPointLights: 5,
    particleDensity: 0.7,
    antialias: false,
    smaa: true,
    pruneSmallShadows: true,
    cheapMaterials: true,
    blobShadows: false,
    envIbl: true,
    ssao: false,
    foliage: 0.55,
    gpuParticles: true,
    godRays: true,
    decals: true,
    rim: true,
    actorShadows: false,
  },
  low: {
    pixelRatioCap: 0.7,
    shadows: false,
    shadowMapSize: 256,
    shadowSoft: false,
    bloom: false,
    bloomScale: 0.5,
    postScale: 1,
    maxPointLights: 3,
    particleDensity: 0.4,
    antialias: false,
    smaa: false,
    pruneSmallShadows: true,
    cheapMaterials: true,
    blobShadows: true,
    envIbl: false,
    ssao: false,
    foliage: 0.22,
    gpuParticles: true,
    godRays: false,
    decals: true,
    rim: true,
    actorShadows: false,
  },
};

export function settingsFor(tier: QualityTier): QualitySettings {
  return { tier, ...SETTINGS[tier] };
}

export function isGraphicsMode(value: string | null | undefined): value is GraphicsMode {
  return value === "auto" || value === "low" || value === "medium" || value === "high";
}

export function loadGraphicsMode(storage: Pick<Storage, "getItem"> | null | undefined): GraphicsMode {
  try {
    const raw = storage?.getItem(GRAPHICS_KEY);
    return isGraphicsMode(raw) ? raw : "auto";
  } catch {
    return "auto";
  }
}

export function saveGraphicsMode(mode: GraphicsMode, storage: Pick<Storage, "setItem"> | null | undefined): void {
  try {
    storage?.setItem(GRAPHICS_KEY, mode);
  } catch {
    /* ignore quota / private mode */
  }
}

export function nextGraphicsMode(mode: GraphicsMode): GraphicsMode {
  const i = GRAPHICS_MODES.indexOf(mode);
  return GRAPHICS_MODES[(i + 1) % GRAPHICS_MODES.length]!;
}

export function graphicsLabel(mode: GraphicsMode): string {
  if (mode === "medium") return "Med";
  if (mode === "high") return "High";
  if (mode === "low") return "Low";
  return "Auto";
}

export function tierForMode(mode: GraphicsMode, autoTier: QualityTier): QualityTier {
  return mode === "auto" ? autoTier : mode;
}

export function freshAutoScale(tier: QualityTier = "medium"): AutoScaleState {
  return { tier, slowMs: 0, fastMs: 0 };
}

export function tierFromBenchmark(avgFrameMs: number): QualityTier {
  if (avgFrameMs <= 17.5) return "high";
  if (avgFrameMs <= 28) return "medium";
  return "low";
}

export function stepAutoQuality(state: AutoScaleState, frameMs: number, dtMs: number): AutoScaleState {
  const next = { ...state };
  if (frameMs > 20) {
    next.slowMs += dtMs;
    next.fastMs = 0;
  } else if (frameMs < 14.5) {
    next.fastMs += dtMs;
    next.slowMs = 0;
  } else {
    next.slowMs = Math.max(0, next.slowMs - dtMs * 0.5);
    next.fastMs = Math.max(0, next.fastMs - dtMs * 0.5);
  }

  if (next.slowMs >= 900) {
    next.tier = next.tier === "high" ? "medium" : "low";
    next.slowMs = 0;
    next.fastMs = 0;
  } else if (next.fastMs >= 3500 && next.tier !== "high") {
    next.tier = next.tier === "low" ? "medium" : "high";
    next.slowMs = 0;
    next.fastMs = 0;
  }
  return next;
}
