import type { Intent } from "../input/input";
import type { Player } from "../sim/types";
import { WEAPONS } from "../sim/weapons";

export interface PendingInput {
  seq: number;
  intent: Intent;
  dt: number;
}

export interface HostPose {
  x: number;
  y: number;
  dashCd?: number;
  attackCd?: number;
  dashTimer?: number;
  iframe?: number;
}

const ARENA = { minX: 70, maxX: 1210, minY: 90, maxY: 640 };

export function predictStep(player: Player, intent: Intent, dt: number): void {
  if (player.state !== "alive") return;
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.dashTimer = Math.max(0, player.dashTimer - dt);
  player.iframe = Math.max(0, player.iframe - dt);
  const speed = player.id === "vex" ? 228 : 168;
  const len = Math.hypot(intent.mx, intent.my) || 1;
  const mx = Math.abs(intent.mx) + Math.abs(intent.my) > 0 ? intent.mx / len : 0;
  const my = Math.abs(intent.mx) + Math.abs(intent.my) > 0 ? intent.my / len : 0;
  if (intent.dash && player.dashCd <= 0 && player.dashTimer <= 0) {
    const dashSpeed = player.id === "vex" ? 620 : 340;
    player.x += (mx || Math.cos(player.facing)) * dashSpeed * (player.id === "vex" ? 0.13 : 0.16);
    player.y += (my || Math.sin(player.facing)) * dashSpeed * (player.id === "vex" ? 0.13 : 0.16);
    player.dashTimer = player.id === "vex" ? 0.13 : 0.16;
    player.dashCd = player.id === "vex" ? 0.68 : 0.82;
    player.iframe = player.id === "vex" ? 0.18 : 0.12;
  } else if (player.dashTimer > 0) {
    player.x += player.vx * dt;
    player.y += player.vy * dt;
  } else {
    player.x += mx * speed * dt;
    player.y += my * speed * dt;
  }
  if (intent.attack && player.attackCd <= 0) {
    const weapon = WEAPONS[player.id === "vex" ? "twinblades" : "aegis"];
    player.attackCd = weapon.attackCd;
  }
  player.x = Math.max(ARENA.minX, Math.min(ARENA.maxX, player.x));
  player.y = Math.max(ARENA.minY, Math.min(ARENA.maxY, player.y));
}

export function reconcile(player: Player, host: HostPose, pending: PendingInput[], ackSeq: number): PendingInput[] {
  player.x = host.x;
  player.y = host.y;
  if (host.dashCd !== undefined) player.dashCd = host.dashCd;
  if (host.attackCd !== undefined) player.attackCd = host.attackCd;
  if (host.dashTimer !== undefined) player.dashTimer = host.dashTimer;
  if (host.iframe !== undefined) player.iframe = host.iframe;
  const left = pending.filter((item) => item.seq > ackSeq);
  for (const item of left) predictStep(player, item.intent, item.dt);
  return left;
}

export function simulateGuestLink(opts: { latencyMs: number; loss: number; steps: number; seed: number }): { maxError: number; acked: number } {
  const host = { x: 200, y: 240, dashCd: 0, attackCd: 0, dashTimer: 0, iframe: 0 };
  const guest = {
    ...host,
    id: "bram" as const,
    vx: 0,
    vy: 0,
    hp: 100,
    maxHp: 100,
    radius: 18,
    facing: 0,
    state: "alive" as const,
    bleedTimer: 0,
    reviveProgress: 0,
    combo: 0,
    abilityCd: 0,
    pulseCd: 0,
    shieldUp: false,
    parryWindow: 0,
    hurtFlash: 0,
    dashBuf: 0,
    abilityBuf: 0,
    attackBuf: 0,
    chargeHold: 0,
    attackHeld: false,
  };
  let rng = opts.seed || 1;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };
  const delay = Math.max(1, Math.round(opts.latencyMs / 50));
  const inbox: { seq: number; intent: Intent; dt: number }[] = [];
  const pending: PendingInput[] = [];
  const snaps: { at: number; pose: HostPose; ack: number }[] = [];
  let acked = 0;
  let maxError = 0;
  const dt = 0.05;
  for (let seq = 1; seq <= opts.steps; seq++) {
    const intent = {
      mx: seq % 7 === 0 ? -1 : 1,
      my: seq % 5 === 0 ? 1 : 0,
      ax: 1,
      ay: 0,
      attack: seq % 6 === 0,
      dash: seq % 11 === 0,
      ability: false,
      flask: false,
      shield: false,
      pulse: false,
      ping: false,
    };
    predictStep(guest, intent, dt);
    pending.push({ seq, intent, dt });
    if (rand() >= opts.loss) inbox.push({ seq, intent, dt });
    if (seq > delay) {
      const arrived = inbox.shift();
      if (arrived) {
        host.dashCd = Math.max(0, host.dashCd - arrived.dt);
        host.attackCd = Math.max(0, host.attackCd - arrived.dt);
        const proxy = guest;
        const saved = { x: proxy.x, y: proxy.y, dashCd: proxy.dashCd, attackCd: proxy.attackCd, dashTimer: proxy.dashTimer, iframe: proxy.iframe };
        proxy.x = host.x;
        proxy.y = host.y;
        proxy.dashCd = host.dashCd;
        proxy.attackCd = host.attackCd;
        proxy.dashTimer = host.dashTimer;
        proxy.iframe = host.iframe;
        predictStep(proxy, arrived.intent, arrived.dt);
        host.x = proxy.x;
        host.y = proxy.y;
        host.dashCd = proxy.dashCd;
        host.attackCd = proxy.attackCd;
        host.dashTimer = proxy.dashTimer;
        host.iframe = proxy.iframe;
        proxy.x = saved.x;
        proxy.y = saved.y;
        proxy.dashCd = saved.dashCd;
        proxy.attackCd = saved.attackCd;
        proxy.dashTimer = saved.dashTimer;
        proxy.iframe = saved.iframe;
      }
      if (rand() >= opts.loss) snaps.push({ at: seq + delay, pose: { ...host }, ack: arrived?.seq ?? 0 });
    }
    const ready = snaps.filter((snap) => snap.at <= seq);
    const snap = ready[ready.length - 1];
    if (snap) {
      const left = reconcile(guest, snap.pose, pending, snap.ack);
      pending.length = 0;
      pending.push(...left);
      acked += 1;
      maxError = Math.max(maxError, Math.hypot(guest.x - host.x, guest.y - host.y));
    }
  }
  return { maxError, acked };
}
