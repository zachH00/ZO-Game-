export function expDamp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0 || lambda <= 0) return current;
  const k = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * k;
}

export function easeInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function easeOutCubic(t: number): number {
  const x = 1 - Math.max(0, Math.min(1, t));
  return 1 - x * x * x;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0 || lambda <= 0) return current;
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

/** Anticipation, strike, held impact, then follow-through. */
export function swingPhases(rawT: number): { wind: number; strike: number; hold: number; recover: number; smear: number } {
  const t = Math.max(0, Math.min(1, rawT));
  const wind = t < 0.22 ? easeInOut(t / 0.22) : 1;
  const strike = t < 0.22 ? 0 : t < 0.46 ? easeOutCubic((t - 0.22) / 0.24) : 1;
  const hold = t < 0.46 ? 0 : t < 0.62 ? 1 : 1 - easeInOut((t - 0.62) / 0.1);
  const recover = t < 0.62 ? 0 : easeInOut((t - 0.62) / 0.38);
  const smear = t < 0.22 ? 0 : t < 0.62 ? Math.max(strike, hold) : Math.max(0, 1 - recover);
  return { wind, strike, hold, recover, smear };
}

export interface HeroPoseInput {
  id: "vex" | "bram";
  weapon: string;
  moving: boolean;
  speed: number;
  dashing: boolean;
  guarding: boolean;
  /** 0 at the start of a swing, 1 at the end. 0 with no attack means idle. */
  swingT: number;
  swinging: boolean;
  combo: number;
  time: number;
  hurt?: boolean;
  downed?: boolean;
}

export interface HeroPose {
  style: string;
  lean: number;
  bob: number;
  stride: number;
  shoulder: number;
  scarf: number[];
  armLX: number;
  armLY: number;
  armRX: number;
  armRY: number;
  slash: number;
  brace: number;
  drop: number;
}

export function swingDuration(weapon: string): number {
  if (weapon === "greathammer") return 0.46;
  if (weapon === "glaive" || weapon === "sword") return 0.34;
  if (weapon === "halberd") return 0.32;
  if (weapon === "chakrams" || weapon === "rifle") return 0.3;
  if (weapon === "aegis") return 0.22;
  return 0.24;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function heroPose(input: HeroPoseInput): HeroPose {
  const vex = input.id === "vex";
  const rate = vex ? 11 : 7.2;
  const stride = input.moving || input.dashing ? Math.sin(input.time * rate * (input.dashing ? 1.35 : 1)) : 0;
  const idle = !input.moving && !input.dashing && !input.swinging;
  let lean = input.dashing ? (vex ? 0.5 : 0.2) : input.moving ? (vex ? 0.28 : 0.07) * Math.min(1, input.speed / 180) : vex ? 0.08 : 0.01;
  if (idle) lean += vex ? Math.sin(input.time * 1.7) * 0.055 : Math.sin(input.time * 0.9) * 0.022;
  const footfall = input.moving || input.dashing ? Math.pow(Math.abs(stride), 1.55) : 0;
  const bob = input.moving || input.dashing ? footfall * (vex ? 1.85 : 0.72) : Math.sin(input.time * (vex ? 2.8 : 1.15)) * (vex ? 0.52 : 0.16);
  const shoulder = idle
    ? vex
      ? Math.sin(input.time * 2.4) * 0.07
      : Math.sin(input.time * 1.05) * 0.025
    : vex
      ? Math.sin(input.time * 3.2) * 0.03
      : Math.sin(input.time * 1.65) * (input.moving ? 0.1 : 0.04);
  const scarf = [0, 1, 2, 3, 4, 5].map((n) => {
    const flutter = Math.sin(input.time * (vex ? 4.6 : 1.7) + n * 0.72) * (vex ? 0.24 : 0.05);
    const drag = (input.moving ? 0.24 : 0.05) + (input.dashing ? 0.3 : 0);
    return 0.38 + n * (vex ? 0.12 : 0.07) + flutter * 1.25 + drag * (vex ? 1.15 : 0.55);
  });

  let armLX = -stride * (vex ? 0.48 : 0.22);
  let armLY = 0;
  let armRX = stride * (vex ? 0.4 : 0.18);
  let armRY = 0;
  if (idle) {
    if (vex) {
      armLX = -0.18 + Math.sin(input.time * 2.2) * 0.08;
      armRX = 0.22 + Math.sin(input.time * 2.2 + 0.8) * 0.06;
      armLY = 0.12;
    } else {
      const check = Math.sin(input.time * 0.85);
      armLX = -0.12 + check * 0.04;
      armRX = 0.18 + Math.max(0, check) * 0.42;
      armRY = 0.08 + Math.max(0, check) * 0.22;
    }
  }
  let slash = 0;
  let brace = 0;
  let drop = 0;
  let style = input.moving ? (vex ? "agile-run" : "grounded-march") : vex ? "agile-idle" : "grounded-idle";
  const rawT = input.swinging ? Math.max(0, Math.min(1, input.swingT)) : -1;
  const phase = rawT >= 0 ? swingPhases(rawT) : null;
  const t = phase ? phase.strike * (1 - phase.recover) + phase.recover * 0.15 : -1;
  const swingBlend = phase ? phase.smear : 0;

  if (input.guarding && input.weapon === "aegis") {
    style = "aegis-brace";
    brace = 1;
    armLX = -0.42;
    armLY = -0.15;
    armRX = 0.35;
  } else if (t >= 0) {
    const weapon = input.weapon;
    const locoLX = armLX;
    const locoRX = armRX;
    const wind = phase?.wind ?? 0;
    const strike = phase?.strike ?? 0;
    const recover = phase?.recover ?? 0;
    const smear = phase?.smear ?? 0;
    const hold = phase?.hold ?? 0;
    const arc = Math.max(strike * (1 - recover), hold);
    if (weapon === "twinblades") {
      if (input.combo === 0) {
        style = "cross-rend";
        armLX = mix(0.2, 1.35, wind) + mix(0, -2.6, arc) + recover * 0.4;
        armRX = mix(-0.2, -1.35, wind) + mix(0, 2.6, arc) - recover * 0.4;
        armLY = mix(0, 0.9, wind) - arc * 1.6;
        armRY = mix(0, -0.9, wind) + arc * 1.6;
        slash = 0.25 + smear * 1.35;
      } else if (input.combo % 2 === 1) {
        style = "x-left";
        armLX = mix(-0.2, -1.45, wind) + arc * 2.7 - recover * 0.5;
        armLY = mix(0, 0.7, wind) - arc * 1.25;
        slash = smear * 1.15;
      } else {
        style = "x-right";
        armRX = mix(0.2, -1.45, wind) + arc * 2.7 - recover * 0.5;
        armRY = mix(0, -0.7, wind) + arc * 1.25;
        slash = smear * 1.15;
      }
    } else if (weapon === "glaive") {
      if (input.combo === 0) {
        style = "whirlwind";
        armRX = -0.35 - wind * 0.8 + Math.sin(arc * Math.PI * 2) * 1.55;
        armRY = wind * -0.6 + arc * 3.2;
        armLX = 0.7 - arc * 1.3;
        slash = 0.2 + smear * 1.55;
      } else {
        style = "glaive-arc";
        armRX = mix(-0.3, -1.75, wind) + arc * 3.05 - recover * 0.45;
        armRY = mix(0, -1.2, wind) + arc * 2.35;
        slash = smear * 1.25;
      }
    } else if (weapon === "chakrams") {
      style = rawT < 0.48 ? "discus-throw" : "chakram-recall";
      armRX = rawT < 0.48 ? mix(-0.2, -0.55, wind) - arc * 1.55 : -1.4 + recover * 1.5;
      armRY = rawT < 0.48 ? -0.35 - wind * 0.55 : 0.2 + recover * 0.3;
      armLX = rawT < 0.48 ? 0.35 + wind * 0.25 : -0.15;
      slash = rawT < 0.48 ? 0.15 + smear * 0.45 : 0.35 + recover * 0.4;
    } else if (weapon === "aegis") {
      style = "aegis-bash";
      armLX = -0.15 - wind * 0.25 - smear * 0.85;
      armLY = smear * 0.35;
      slash = smear * 0.55;
    } else if (weapon === "greathammer") {
      style = strike < 0.35 ? "hammer-windup" : "hammer-smash";
      armRX = mix(-0.25, -2.35, wind) + arc * 3.15 - recover * 0.4;
      armRY = wind * -0.2 + arc * 0.45;
      slash = wind * 0.08 + smear * 1.35;
      lean += wind * 0.12 - smear * 0.08;
    } else if (weapon === "halberd") {
      if (input.combo === 0) {
        style = "halberd-ward";
        armRX = mix(-0.2, -0.7, wind) + arc * 2.05 - recover * 0.35;
        armRY = mix(0, -1.5, wind) + arc * 2.7;
        slash = smear * 1.25;
      } else {
        style = "halberd-thrust";
        armRX = -0.35 - wind * 0.45 - smear * 0.4;
        armRY = 0.1;
        slash = smear * 0.78;
      }
    } else if (weapon === "sword") {
      style = input.combo % 2 === 0 ? "sword-slash" : "sword-return";
      const dir = input.combo % 2 === 0 ? 1 : -1;
      armRX = mix(-0.25 * dir, -1.7 * dir, wind) + arc * 3.05 * dir - recover * 0.35 * dir;
      armRY = mix(0, -0.7 * dir, wind) + arc * 1.35 * dir;
      armLX = 0.2 - arc * 0.45;
      slash = 0.12 + smear * 1.25;
      lean += wind * 0.04 + smear * 0.1;
    } else if (weapon === "rifle") {
      style = "rifle-shot";
      const kick = wind * 0.18 + smear * 0.85;
      armRX = -0.12 - kick * 0.78;
      armRY = 0.08;
      armLX = 0.38 + kick * 0.2;
      slash = smear * 0.62;
      lean -= kick * 0.14;
    }
    armLX = mix(locoLX, armLX, 0.72 + swingBlend * 0.28);
    armRX = mix(locoRX, armRX, 0.72 + swingBlend * 0.28);
  }

  if (input.hurt) {
    lean -= 0.18;
    armLX -= 0.2;
    armRX += 0.15;
    drop = 1.4;
  }
  if (input.downed) {
    style = vex ? "vex-bleed" : "bram-bleed";
    lean = 0.55;
    drop = 6.5;
    armLX = 0.7;
    armRX = 0.55;
    brace = 0.4;
  }

  return { style, lean, bob, stride, shoulder, scarf, armLX, armLY, armRX, armRY, slash, brace, drop };
}

export interface FoePose {
  style: string;
  bob: number;
  lean: number;
  shield: number;
  spin: number;
  hop: number;
  squat: number;
  lantern: number;
}

export function foePose(kind: string, time: number, telegraph: number, phase: number, id = 0): FoePose {
  const channel = telegraph > 0;
  const pulse = channel ? 0.55 + 0.45 * Math.sin(time * 14) : 0;
  if (kind === "ironPhalanx") {
    return {
      style: channel ? "phalanx-charge" : "phalanx-march",
      bob: Math.abs(Math.sin(time * 2.1 + id)) * 0.32,
      lean: channel ? 0.42 + pulse * 0.08 : 0.04,
      shield: channel ? 2.6 : 9.5,
      spin: 0,
      hop: 0,
      squat: channel ? 0.7 : 0,
      lantern: 0,
    };
  }
  if (kind === "hexWeaver") {
    return {
      style: channel ? "hex-channel" : "hex-float",
      bob: 8 + Math.sin(time * 2.05 + id) * 1.5 + (channel ? 4.4 : 0),
      lean: channel ? -0.28 : 0,
      shield: 0,
      spin: channel ? time * 4.4 : time * 0.7,
      hop: 0,
      squat: 0,
      lantern: 0,
    };
  }
  if (kind === "cinderMortar") {
    const firing = channel && telegraph < 0.18;
    return {
      style: firing ? "mortar-hop" : channel ? "mortar-squat" : "mortar-idle",
      bob: firing ? 2.4 : 0,
      lean: channel ? 0.28 : 0.04,
      shield: 0,
      spin: 0,
      hop: firing ? 3.4 : 0,
      squat: channel && !firing ? 1.8 : 0,
      lantern: 0,
    };
  }
  if (kind === "chainBinder") {
    return {
      style: channel ? "binder-cast" : "binder-drift",
      bob: 6 + Math.sin(time * 1.55 + id) * 1.3,
      lean: channel ? 0.38 : 0.05,
      shield: 0,
      spin: time * 0.55,
      hop: 0,
      squat: 0,
      lantern: channel ? 7.6 : 1.1,
    };
  }
  if (kind === "ashWretch" || kind === "kilnSpitter" || kind === "shieldedRusher" || kind === "mortarSplitter" || kind === "riftStalker") {
    const hopRate = kind === "kilnSpitter" ? 6.2 : kind === "riftStalker" ? 5.4 : 8;
    return {
      style: channel ? (kind === "ashWretch" ? "imp-lunge" : `${kind}-telegraph`) : kind === "ashWretch" ? "imp-skitter" : `${kind}-idle`,
      bob: Math.abs(Math.sin(time * hopRate + id)) * (channel ? 0.25 : 1.05),
      lean: channel ? 0.52 : 0.12,
      shield: kind === "shieldedRusher" ? (channel ? 4.4 : 7.6) : 0,
      spin: kind === "riftStalker" ? time * 1.6 : kind === "mortarSplitter" ? time * 1.2 : 0,
      hop: channel ? 0.7 : Math.abs(Math.sin(time * hopRate + id)) * 0.7,
      squat: channel && kind === "kilnSpitter" ? 0.6 : 0,
      lantern: 0,
    };
  }
  const name =
    kind === "kilnHeart" ? "kiln-heart" : kind === "ossuaryHeart" ? "ossuary" : kind === "sovereign" ? "sovereign" : kind === "cinderWarden" ? "warden" : kind === "solis" ? "solis" : kind === "umbra" ? "umbra" : kind;
  return {
    style: channel ? `${name}-telegraph` : `${name}-phase-${Math.max(1, phase)}`,
    bob: Math.sin(time * 1.7 + id) * 0.7 + (kind === "ossuaryHeart" ? 5 : 0),
    lean: channel ? 0.42 + phase * 0.05 + pulse * 0.06 : phase * 0.05,
    shield: 0,
    spin: time * (0.35 + phase * 0.18),
    hop: channel && kind === "solis" ? 1.2 : 0,
    squat: channel ? 0.55 : 0,
    lantern: channel && kind === "umbra" ? 2.4 : 0,
  };
}
