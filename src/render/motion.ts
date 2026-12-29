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
  let lean = input.dashing ? (vex ? 0.5 : 0.2) : input.moving ? (vex ? 0.28 : 0.07) * Math.min(1, input.speed / 180) : vex ? 0.05 : 0.012;
  const bob = input.moving ? Math.abs(stride) * (vex ? 1.4 : 0.5) : Math.sin(input.time * (vex ? 2.6 : 1.5)) * (vex ? 0.38 : 0.1);
  const shoulder = vex ? Math.sin(input.time * 3.2) * 0.03 : Math.sin(input.time * 1.65) * (input.moving ? 0.1 : 0.04);
  const scarf = [0, 1, 2, 3, 4, 5].map((n) => {
    const flutter = Math.sin(input.time * (vex ? 4.6 : 1.7) + n * 0.72) * (vex ? 0.24 : 0.05);
    const drag = (input.moving ? 0.24 : 0.05) + (input.dashing ? 0.3 : 0);
    return 0.32 + n * (vex ? 0.09 : 0.04) + flutter + drag * (vex ? 1 : 0.35);
  });

  let armLX = -stride * (vex ? 0.48 : 0.22);
  let armLY = 0;
  let armRX = stride * (vex ? 0.4 : 0.18);
  let armRY = 0;
  let slash = 0;
  let brace = 0;
  let drop = 0;
  let style = input.moving ? (vex ? "agile-run" : "grounded-march") : vex ? "agile-idle" : "grounded-idle";
  const rawT = input.swinging ? Math.max(0, Math.min(1, input.swingT)) : -1;
  const t = rawT >= 0 ? easeInOut(rawT) : -1;
  const swingBlend = rawT >= 0 ? Math.sin(Math.min(1, rawT) * Math.PI) : 0;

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
    if (weapon === "twinblades") {
      if (input.combo === 0) {
        style = "cross-rend";
        armLX = 1.25 - t * 2.5;
        armRX = -1.25 + t * 2.5;
        armLY = 0.85 - t * 1.7;
        armRY = -0.85 + t * 1.7;
        slash = 1.45;
      } else if (input.combo % 2 === 1) {
        style = "x-left";
        armLX = -1.35 + t * 2.6;
        armLY = 0.65 - t * 1.3;
        slash = 1;
      } else {
        style = "x-right";
        armRX = -1.35 + t * 2.6;
        armRY = -0.65 + t * 1.3;
        slash = 1;
      }
    } else if (weapon === "glaive") {
      if (input.combo === 0) {
        style = "whirlwind";
        armRX = -0.35 + Math.sin(t * Math.PI * 2) * 1.5;
        armRY = t * 3.2;
        armLX = 0.7 - t * 1.3;
        slash = 1.65;
      } else {
        style = "glaive-arc";
        armRX = -1.65 + t * 2.9;
        armRY = -1.15 + t * 2.3;
        slash = 1.15;
      }
    } else if (weapon === "chakrams") {
      style = rawT < 0.55 ? "discus-throw" : "chakram-recall";
      armRX = rawT < 0.55 ? -0.35 - t * 1.7 : -1.35 + (t - 0.55) * 2.5;
      armRY = rawT < 0.55 ? -0.85 : 0.45;
      armLX = rawT < 0.55 ? 0.55 : -0.25;
      slash = rawT < 0.55 ? 0.35 : 0.95;
    } else if (weapon === "aegis") {
      style = "aegis-bash";
      armLX = -0.15 - Math.sin(t * Math.PI) * 0.85;
      armLY = Math.sin(t * Math.PI) * 0.35;
      slash = 0.5;
    } else if (weapon === "greathammer") {
      style = rawT < 0.42 ? "hammer-windup" : "hammer-smash";
      armRX = rawT < 0.42 ? -0.35 - (t / 0.42) * 2.05 : -2.4 + ((t - 0.42) / 0.58) * 3.2;
      armRY = rawT < 0.42 ? -0.15 : 0.4;
      slash = rawT < 0.42 ? 0.12 : 1.35;
    } else if (weapon === "halberd") {
      if (input.combo === 0) {
        style = "halberd-ward";
        armRX = -0.45 + t * 1.9;
        armRY = -1.45 + t * 2.7;
        slash = 1.2;
      } else {
        style = "halberd-thrust";
        armRX = -0.55 - Math.sin(t * Math.PI) * 0.35;
        armRY = 0.1;
        slash = 0.72;
      }
    } else if (weapon === "sword") {
      style = input.combo % 2 === 0 ? "sword-slash" : "sword-return";
      const dir = input.combo % 2 === 0 ? 1 : -1;
      armRX = -1.55 * dir + t * 2.9 * dir;
      armRY = -0.55 * dir + t * 1.2 * dir;
      armLX = 0.25 - t * 0.4;
      slash = 1.2;
      lean += 0.08 * swingBlend;
    } else if (weapon === "rifle") {
      style = "rifle-shot";
      const kick = Math.sin(easeOutCubic(rawT) * Math.PI);
      armRX = -0.15 - kick * 0.72;
      armRY = 0.08;
      armLX = 0.42 + kick * 0.18;
      slash = kick * 0.55;
      lean -= kick * 0.12;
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
