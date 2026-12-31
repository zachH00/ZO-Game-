import { HAPTICS } from "../data/tunables";

export function rumble(pad: Gamepad | null, ms: number, strong = 0.4, weak = 0.2): void {
  const actuator = pad && "vibrationActuator" in pad ? (pad as Gamepad & { vibrationActuator?: { playEffect?: (type: string, opts: object) => Promise<unknown> } }).vibrationActuator : null;
  if (!actuator?.playEffect) return;
  void actuator.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
}

export function rumbleHurt(pad: Gamepad | null): void {
  rumble(pad, HAPTICS.hurtMs, 0.7, 0.4);
}

export function rumbleParry(pad: Gamepad | null): void {
  rumble(pad, HAPTICS.parryMs, 0.35, 0.55);
}

export function rumblePhase(pad: Gamepad | null): void {
  rumble(pad, HAPTICS.phaseMs, 0.85, 0.5);
}
