export type ImpactKind = "light" | "heavy" | "shatter" | "phase";

export interface ImpactJuice {
  kind: ImpactKind;
  /** Seconds of simulation freeze. Heavy impacts sit in the 40–90ms window. */
  hitstop: number;
  shake: number;
  dirX: number;
  dirY: number;
}

export function impactJuice(kind: ImpactKind, dirX = 1, dirY = 0): ImpactJuice {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  if (kind === "light") return { kind, hitstop: 0, shake: 2.6, dirX: nx, dirY: ny };
  if (kind === "heavy") return { kind, hitstop: 0.048, shake: 7.4, dirX: nx, dirY: ny };
  if (kind === "shatter") return { kind, hitstop: 0.068, shake: 10.4, dirX: nx, dirY: ny };
  return { kind, hitstop: 0.088, shake: 13.2, dirX: nx, dirY: ny };
}

export function juiceKindFor(ev: { type: string; cue?: string; weight?: number }): ImpactKind | null {
  const cue = ev.cue ?? "";
  if (ev.type === "phase" || cue.endsWith(".phase")) return "phase";
  if (ev.type === "shatter" || cue === "ability.shatterSpark" || cue === "ability.detonate") return "shatter";
  if ((ev.weight ?? 0) >= 0.85 || cue === "weapon.greathammer" || cue === "weapon.sword" || cue === "weapon.rifle") return "heavy";
  if (ev.type === "hit" || ev.type === "boom" || ev.type === "parry" || ev.type === "hurt") return "light";
  return null;
}
