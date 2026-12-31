export type ImpactKind = "light" | "heavy" | "shatter" | "phase";

export interface ImpactJuice {
  kind: ImpactKind;
  /** Seconds of simulation freeze. Never exceeds 120ms. */
  hitstop: number;
  /** Trauma added to the 0–1 camera shake budget. */
  trauma: number;
  shake: number;
  dirX: number;
  dirY: number;
}

export function impactJuice(kind: ImpactKind, dirX = 1, dirY = 0): ImpactJuice {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  if (kind === "light") return { kind, hitstop: 0.035, trauma: 0.22, shake: 2.6, dirX: nx, dirY: ny };
  if (kind === "heavy") return { kind, hitstop: 0.07, trauma: 0.46, shake: 7.4, dirX: nx, dirY: ny };
  if (kind === "shatter") return { kind, hitstop: 0.09, trauma: 0.64, shake: 10.4, dirX: nx, dirY: ny };
  return { kind, hitstop: 0.1, trauma: 0.82, shake: 13.2, dirX: nx, dirY: ny };
}

export function juiceKindFor(ev: { type: string; cue?: string; weight?: number }): ImpactKind | null {
  const cue = ev.cue ?? "";
  if (ev.type === "phase" || cue.endsWith(".phase")) return "phase";
  if (ev.type === "shatter" || cue === "ability.shatterSpark" || cue === "ability.detonate") return "shatter";
  if ((ev.weight ?? 0) >= 0.85 || cue === "weapon.greathammer" || cue === "weapon.sword" || cue === "weapon.rifle") return "heavy";
  if (ev.type === "hit" || ev.type === "boom" || ev.type === "parry" || ev.type === "hurt") return "light";
  return null;
}

export function traumaShake(trauma: number): number {
  const t = Math.max(0, Math.min(1, trauma));
  return t * t;
}
