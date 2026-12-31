export type CharId = "vex" | "bram";
export type PlayerState = "alive" | "soulBleed" | "dead";
export type EnemyKind =
  | "ashWretch"
  | "kilnSpitter"
  | "shieldedRusher"
  | "mortarSplitter"
  | "riftStalker"
  | "kilnHeart"
  | "ossuaryHeart"
  | "sovereign"
  | "ironPhalanx"
  | "hexWeaver"
  | "cinderMortar"
  | "chainBinder"
  | "cinderWarden"
  | "solis"
  | "umbra";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  marked: boolean;
  markTimer: number;
  chilled: number;
  brittle: number;
  burn: number;
  frost: number;
  vulnerable: number;
  stunned: number;
  attackCd: number;
  telegraph: number;
  facing: number;
  shielded: boolean;
  phase: number;
  pattern: number;
  surroundSlot?: number;
  surroundHero?: CharId | null;
  tokenHero?: CharId | null;
  tokenKind?: "melee" | "ranged" | null;
  tokenCost?: number;
  elite?: string | null;
  recover?: number;
}

export interface Player {
  id: CharId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  facing: number;
  state: PlayerState;
  bleedTimer: number;
  reviveProgress: number;
  dashTimer: number;
  dashCd: number;
  iframe: number;
  attackCd: number;
  combo: number;
  abilityCd: number;
  pulseCd: number;
  shieldUp: boolean;
  parryWindow: number;
  hurtFlash: number;
  dashBuf: number;
  abilityBuf: number;
  attackBuf: number;
  chargeHold: number;
  attackHeld: boolean;
}

export interface SoulFlask {
  charges: number;
  maxCharges: number;
  healAmount: number;
}
