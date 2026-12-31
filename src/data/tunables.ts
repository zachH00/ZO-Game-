/** Central gameplay tunables for pass 2. Keep new numbers here. */

export const FEATURES = {
  pressQueue: true,
  guestDraft: true,
  interpolation: true,
  attackTokens: true,
  enemySpacing: true,
  inputBuffer: true,
  menuNav: true,
  duoPrereqs: true,
  bossPass: true,
  coopBoss: true,
  ping: true,
  encounters: true,
  aspects: true,
  charged: true,
  damageNumbers: true,
  audioBuses: true,
  settings: true,
  invite: true,
  banter: true,
  rooms: true,
  prediction: true,
  unreliableSnap: true,
  telemetry: true,
  doors: true,
  onboard: true,
  godMode: true,
  voiceHook: true,
  longFloors: true,
  shop: true,
  fountain: true,
  keepsakes: true,
  mirror: true,
  crits: true,
  coopCombo: true,
  adaptiveMusic: true,
} as const;

export const NET = {
  interpDelayMs: 100,
  snapInterval: 0.05,
  draftTimeout: 45,
  lateHoldMs: 80,
};

export const INPUT_BUFFER = {
  dash: 0.15,
  ability: 0.15,
  attack: 0.12,
};

export const TOKENS = {
  meleeCost: 1,
  rangedCost: 1,
  heavyCost: 2,
  behindExtra: 1,
};

export function tokenPoolFor(floor: number): { melee: number; ranged: number } {
  if (floor >= 3) return { melee: 3, ranged: 2 };
  return { melee: 2, ranged: 1 };
}

export const SPACING = {
  slots: 8,
  meleeRadius: 70,
  rangedRadius: 230,
  arriveSlow: 28,
  separatePad: 10,
};

export const BOSS = {
  twinSweepWindup: 1.2,
  twinSweepSafeRadius: 110,
  recoverMin: 0.8,
  recoverMax: 1.4,
  recoverBonus: 1.25,
  phaseLock: 1,
  attackGap: 0.3,
  kilnGuardNeed: 1,
  anchorWindow: 4,
};

export const CHARGE = {
  hold: 0.45,
  meterMax: 3,
  refill: 6,
};

export const PING = {
  life: 3,
};

export const ENCOUNTER = {
  eliteChance: 0.2,
  reinforceFrac: 0.35,
  reinforceTelegraph: 1,
  duoOfferChance: 0.6,
};

export const DAMAGE_NUMBERS = {
  mergeWindow: 0.6,
  bigHit: 25,
};

export const AUDIO = {
  duckDb: 4,
  duckRelease: 0.3,
  panClamp: 0.7,
};

export const MENU = {
  deadzone: 0.18,
  repeatDelay: 0.4,
  repeatRate: 0.12,
};

export const HAPTICS = {
  hurtMs: 80,
  parryMs: 50,
  phaseMs: 140,
};

export const MORTAR = {
  groundTelegraph: 0.72,
  splitterTelegraph: 0.82,
  splitterCooldown: 3.4,
  splitterDamage: 9,
  cinderCooldown: 3.1,
  cinderDamage: 9,
  landTelegraph: 0.58,
};

export const GOD_MODE = {
  start: 0.2,
  perFail: 0.02,
  max: 0.8,
};

export const ONBOARD = {
  maxSeconds: 30,
  movePad: { x: 860, y: 360 },
  dashRing: { x: 640, y: 240 },
};

export const RUN = {
  targetWinSeconds: 24 * 60,
  doorWait: 1.4,
  roomsPerFloor: 11,
  bossRoom: 12,
};

export const SHOP = {
  healCost: 18,
  boonCost: 28,
  upgradeCost: 36,
};

export const CRIT = {
  chance: 0.14,
  mul: 1.65,
};

export const COMBO = {
  window: 1.15,
};
