import { dist, norm } from "./combat";
import { emptyIntent, type Intent } from "../input/input";
import { EXIT_PORTAL, type CombatWorld } from "./world";
import type { CharId } from "./types";

export function thinkPartner(world: CombatWorld, id: CharId): Intent {
  const intent = emptyIntent();
  const me = world.players[id];
  const ally = world.players[id === "vex" ? "bram" : "vex"];

  if (ally.state === "soulBleed") {
    const n = norm(ally.x - me.x, ally.y - me.y);
    intent.mx = n.x;
    intent.my = n.y;
    intent.ax = n.x;
    intent.ay = n.y;
    return intent;
  }

  if (me.state !== "alive") return intent;

  if (world.onboard && !world.onboard.done) {
    if (world.onboard.need === "move") steer(intent, me, 860, 360, 16);
    else if (world.onboard.need === "attack") {
      const dummy = world.enemies.find((e) => e.hp > 0);
      if (dummy) {
        steer(intent, me, dummy.x, dummy.y, 28);
        intent.attack = true;
      }
    } else if (world.onboard.need === "dash") {
      steer(intent, me, 640, 240, 16);
      intent.dash = me.dashCd <= 0;
    } else if (world.onboard.need === "revive") {
      steer(intent, me, ally.x, ally.y, 12);
    }
    return intent;
  }

  const hazard = world.hazards.find((h) => h.telegraph > 0 && Math.hypot(h.x - me.x, h.y - me.y) < h.r + 64);
  if (hazard) {
    const side = id === "vex" ? -1 : 1;
    let nx = me.x - hazard.x + side * 40;
    let ny = me.y - hazard.y;
    if (me.x < 140) nx = Math.abs(nx) + 40;
    if (me.x > 1140) nx = -Math.abs(nx) - 40;
    if (me.y < 150) ny = Math.abs(ny) + 40;
    if (me.y > 580) ny = -Math.abs(ny) - 40;
    const n = norm(nx, ny);
    intent.mx = n.x || side;
    intent.my = n.y;
    intent.dash = me.dashCd <= 0 || hazard.telegraph < 0.28;
    return intent;
  }

  if (world.cleared) {
    const door = world.doors[0];
    if (door) steer(intent, me, door.x, door.y, 18);
    else steer(intent, me, EXIT_PORTAL.x, EXIT_PORTAL.y, 18);
    return intent;
  }

  if (world.ping && world.ping.life > 0) {
    steer(intent, me, world.ping.x, world.ping.y, 22);
    return intent;
  }

  const puzzleIntent = thinkPuzzle(world, id);
  if (puzzleIntent) return puzzleIntent;

  if (world.boss && world.bossCoopNeed) {
    const spot = world.ritualSpots()[id];
    steer(intent, me, spot.x, spot.y, 18);
    if (world.bossRitual === "plates" || world.bossRitual === "mirror") intent.shield = id === "bram";
    if (world.bossRitual === "bones" && id === "bram") intent.pulse = true;
    if (world.bossRitual === "valve" && id === "bram") {
      const core = world.enemies.find((e) => e.hp > 0);
      if (core && Math.hypot(me.x - core.x, me.y - core.y) < 80) intent.attack = true;
    }
    return intent;
  }

  const enemies = world.enemies.filter((e) => e.hp > 0);
  const nearest = enemies.slice().sort((a, b) => dist(me, a) - dist(me, b))[0];
  const marked = enemies.filter((e) => e.marked).sort((a, b) => dist(me, a) - dist(me, b))[0];

  if (id === "vex") {
    const prey = nearest;
    if (prey) {
      const d = dist(me, prey);
      const n = norm(prey.x - me.x, prey.y - me.y);
      intent.ax = n.x;
      intent.ay = n.y;
      if (d > 70) {
        intent.mx = n.x;
        intent.my = n.y;
        if (d > 120) intent.dash = me.dashCd <= 0;
      } else if (d < 42) {
        intent.mx = -n.x;
        intent.my = -n.y;
      }
      if (d < 78) intent.attack = true;
      const threat = world.projectiles.find((p) => p.hostile && dist(p, me) < 70);
      if (threat || d < 30) intent.dash = me.dashCd <= 0;
      if (world.players.bram.abilityCd <= 0.2 && d < 180) intent.ability = true;
    }
    if (me.hp < me.maxHp * 0.35 && world.flask.charges > 1) intent.flask = true;
  } else {
    const prey = marked ?? nearest;
    if (prey) {
      const d = dist(me, prey);
      const n = norm(prey.x - me.x, prey.y - me.y);
      intent.ax = n.x;
      intent.ay = n.y;
      if (d > 48) {
        intent.mx = n.x;
        intent.my = n.y;
        if (d > 130) intent.dash = me.dashCd <= 0;
      }
      if (d < 72) intent.attack = true;
      const incoming = world.projectiles.find((p) => p.hostile && dist(p, me) < 120);
      if (incoming) {
        intent.ax = incoming.x - me.x;
        intent.ay = incoming.y - me.y;
        intent.shield = true;
        intent.dash = me.parryWindow <= 0 && dist(incoming, me) < 50;
      }
      if (marked && dist(me, marked) < 80) intent.ability = true;
    }
    const between = enemies.filter((e) => {
      const vx = world.players.vex;
      const br = world.players.bram;
      const abx = br.x - vx.x;
      const aby = br.y - vx.y;
      const t = ((e.x - vx.x) * abx + (e.y - vx.y) * aby) / (abx * abx + aby * aby + 0.001);
      return t > 0.15 && t < 0.85;
    });
    if (between.length >= 2 && dist(world.players.vex, world.players.bram) > 90 && me.pulseCd <= 0) {
      intent.pulse = true;
    } else if (marked && dist(me, marked) < 86) {
      intent.ability = true;
    }
    if (me.hp < me.maxHp * 0.32 && world.flask.charges > 1) intent.flask = true;
  }

  if (ally.state === "alive" && dist(me, ally) > 260) {
    const n = norm(ally.x - me.x, ally.y - me.y);
    intent.mx = n.x * 0.7 + intent.mx * 0.3;
    intent.my = n.y * 0.7 + intent.my * 0.3;
  }

  const block = world.pillars.find((pillar) => Math.hypot(pillar.x - me.x, pillar.y - me.y) < pillar.r + 36);
  if (block && (intent.mx !== 0 || intent.my !== 0)) {
    const side = id === "vex" ? 1 : -1;
    intent.mx += side * 0.8;
    intent.my += (me.y < block.y ? -1 : 1) * 0.9;
  }

  return intent;
}

function steer(intent: Intent, me: { x: number; y: number }, x: number, y: number, stop = 18): void {
  const n = norm(x - me.x, y - me.y);
  intent.ax = n.x;
  intent.ay = n.y;
  if (Math.hypot(x - me.x, y - me.y) > stop) {
    intent.mx = n.x;
    intent.my = n.y;
  }
}

function thinkPuzzle(world: CombatWorld, id: CharId): Intent | null {
  const puzzle = world.puzzle;
  if (!puzzle || puzzle.solved) return null;
  const intent = emptyIntent();
  const me = world.players[id];

  if (puzzle.kind === "prism") {
    if (id === "bram") {
      steer(intent, me, puzzle.reflector.x, puzzle.reflector.y, 16);
      if (dist(me, puzzle.reflector) < 40) intent.shield = true;
    } else {
      steer(intent, me, puzzle.vault.x, puzzle.vault.y, 20);
      if (puzzle.beamLinked && dist(me, puzzle.vault) < 46) intent.attack = true;
    }
    return intent;
  }

  if (puzzle.kind === "dualLane") {
    steer(intent, me, id === "vex" ? 300 : 980, 360, 16);
    return intent;
  }
  if (puzzle.kind === "gapChain") {
    if (id === "bram") {
      steer(intent, me, 640, 360, 16);
      intent.shield = true;
    } else steer(intent, me, 980, 360, 16);
    return intent;
  }
  if (puzzle.kind === "abilityGate") {
    if (id === "vex") intent.attack = true;
    else if (world.players.bram.pulseCd <= 0) intent.pulse = true;
    return intent;
  }
  if (puzzle.kind === "chainLink") {
    const spots = id === "vex" ? [{ x: 320, y: 360 }, { x: 960, y: 360 }] : [{ x: 640, y: 280 }];
    const spot = spots[Math.min(spots.length - 1, puzzle.step)] ?? spots[0]!;
    steer(intent, me, spot.x, spot.y, 14);
    return intent;
  }
  if (puzzle.kind === "coopBoost") {
    if (id === "bram") {
      steer(intent, me, world.players.vex.x, world.players.vex.y, 20);
      intent.shield = true;
    } else steer(intent, me, me.x, 220, 12);
    return intent;
  }
  if (puzzle.kind === "rotateArena") {
    const safe = Math.floor(puzzle.spin) % 2 === 0;
    const x = id === "vex" ? (safe ? 400 : 880) : safe ? 880 : 400;
    steer(intent, me, x, 360, 16);
    return intent;
  }

  if (puzzle.kind === "conduit") {
    const relay = puzzle.relays.find((r) => !r.lit) ?? puzzle.relays[puzzle.relays.length - 1]!;
    const side = id === "vex" ? -78 : 78;
    steer(intent, me, relay.x + side, relay.y, 16);
    const vexReady = Math.hypot(world.players.vex.x - (relay.x - 78), world.players.vex.y - relay.y) < 36;
    const bramReady = Math.hypot(world.players.bram.x - (relay.x + 78), world.players.bram.y - relay.y) < 36;
    if (id === "bram" && vexReady && bramReady && world.players.bram.pulseCd <= 0) intent.pulse = true;
    return intent;
  }

  const plate = id === "vex" ? puzzle.plates.vex : puzzle.plates.bram;
  const threat = world.enemies.filter((e) => e.hp > 0).sort((a, b) => dist(me, a) - dist(me, b))[0];
  if (threat && dist(me, plate) < 28 && dist(me, threat) < 70) {
    const n = norm(threat.x - me.x, threat.y - me.y);
    intent.ax = n.x;
    intent.ay = n.y;
    intent.attack = true;
    if (id === "bram") intent.shield = true;
    return intent;
  }
  steer(intent, me, plate.x, plate.y, 12);
  if (id === "bram" && dist(me, plate) < 30) intent.shield = true;
  return intent;
}
