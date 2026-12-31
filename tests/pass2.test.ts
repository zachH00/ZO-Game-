import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { BOONS, draftChoices, duoEligible, duoNeedLine } from "../src/content";
import {
  acceptDraftPick,
  applySnapshot,
  buildSnapshot,
  encodeNetMessage,
  parseNetMessage,
} from "../src/net/protocol";
import { GuestPressLog, HostPressBuffer } from "../src/net/pressQueue";
import { SnapshotBuffer, lerpAngle } from "../src/net/interp";
import { CombatWorld } from "../src/sim/world";
import { tokenPools } from "../src/sim/tokens";
import { loadSettings, saveSettings, defaultSettings } from "../src/settings";
import { duoReady } from "../src/content";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

function arena(): CombatWorld {
  const world = new CombatWorld();
  world.startRoom(1, 1, false, ["ashWretch"]);
  world.enemies = [];
  world.projectiles = [];
  world.players.vex.x = 500;
  world.players.vex.y = 360;
  world.players.vex.facing = 0;
  world.players.bram.x = 700;
  world.players.bram.y = 360;
  world.players.bram.facing = 0;
  return world;
}

describe("online guest press queue", () => {
  it("keeps a dash press when a later release packet arrives before the host steps", () => {
    const guest = new GuestPressLog();
    const host = new HostPressBuffer();
    const pressed = guest.pack({ ...emptyIntent(), dash: true, mx: 1 });
    const released = guest.pack({ ...emptyIntent(), dash: false, mx: 1 });
    host.ingest(1, pressed.intent, pressed.presses);
    host.ingest(2, released.intent, released.presses);
    const step = host.take();
    expect(step.dash).toBe(true);
    expect(step.mx).toBe(1);
    expect(host.lastSeq).toBe(2);

    const world = arena();
    world.step(0.016, intents({ bram: step }));
    expect(world.players.bram.dashTimer).toBeGreaterThan(0);
  });

  it("turns each press-counter bump into exactly one edge", () => {
    const guest = new GuestPressLog();
    const host = new HostPressBuffer();
    const firstPack = guest.pack({ ...emptyIntent(), ability: true });
    host.ingest(1, firstPack.intent, firstPack.presses);
    const first = host.take();
    const held = guest.pack({ ...emptyIntent(), ability: true });
    host.ingest(2, held.intent, held.presses);
    const second = host.take();
    expect(first.ability).toBe(true);
    expect(second.ability).toBe(false);
  });
});

describe("online draft pick protocol", () => {
  it("parses draftOffer and draftPick and rejects malformed picks", () => {
    const offer = parseNetMessage(
      encodeNetMessage({
        t: "draftOffer",
        owner: "bram",
        kind: "boon",
        picks: [{ id: "bram-slam", name: "Wide Shatter", desc: "Bigger faster Shatter" }],
      }),
    );
    expect(offer?.t).toBe("draftOffer");
    const pick = parseNetMessage(encodeNetMessage({ t: "draftPick", owner: "bram", id: "bram-slam" }));
    expect(pick?.t).toBe("draftPick");
    expect(parseNetMessage(JSON.stringify({ t: "draftPick", owner: "bram" }))).toBeNull();
    expect(parseNetMessage(JSON.stringify({ t: "draftOffer", owner: "vex", kind: "boon", picks: "nope" }))).toBeNull();
    expect(parseNetMessage(JSON.stringify({ t: "draftOffer", owner: "bram", kind: "boon", picks: [{ id: "bram-slam", name: "Wide Shatter" }] }))).toBeNull();
  });

  it("rejects a pick that was not offered or is not Bram's turn", () => {
    const offered = ["bram-slam", "bram-burst", "bram-beam"];
    expect(acceptDraftPick({ owner: "bram", turn: "bram", offered, id: "bram-slam" })).toBe(true);
    expect(acceptDraftPick({ owner: "bram", turn: "bram", offered, id: "vex-mark" })).toBe(false);
    expect(acceptDraftPick({ owner: "bram", turn: "vex", offered, id: "bram-slam" })).toBe(false);
    expect(acceptDraftPick({ owner: "vex", turn: "bram", offered, id: "bram-slam" })).toBe(false);
  });
});

describe("guest snapshot interpolation", () => {
  it("lerps positions about 100 ms behind the newest snapshot and snaps on room change", () => {
    const buf = new SnapshotBuffer();
    const world = arena();
    const a = buildSnapshot(world, "combat");
    a.players.bram.x = 100;
    a.players.bram.facing = 0;
    buf.push(a, 1000);
    const b = buildSnapshot(world, "combat");
    b.players.bram.x = 200;
    b.players.bram.facing = Math.PI / 2;
    b.time = a.time + 0.05;
    buf.push(b, 1050);
    const mid = buf.sample(1125);
    expect(mid).not.toBeNull();
    expect(mid!.players.bram.x).toBeGreaterThan(140);
    expect(mid!.players.bram.x).toBeLessThan(180);
    expect(Math.abs(lerpAngle(0, Math.PI / 2, 0.5) - Math.PI / 4)).toBeLessThan(0.001);

    const c = buildSnapshot(world, "combat");
    c.room = 2;
    c.players.bram.x = 760;
    buf.push(c, 1200);
    const snapped = buf.sample(1200);
    expect(snapped!.players.bram.x).toBe(760);
  });

  it("holds the last pose when a snapshot is late instead of extrapolating far", () => {
    const buf = new SnapshotBuffer();
    const world = arena();
    const a = buildSnapshot(world, "combat");
    a.players.vex.x = 400;
    buf.push(a, 0);
    const b = buildSnapshot(world, "combat");
    b.players.vex.x = 500;
    buf.push(b, 50);
    const late = buf.sample(400);
    expect(late!.players.vex.x).toBeLessThanOrEqual(500);
    expect(late!.players.vex.x).toBeGreaterThanOrEqual(490);
  });
});

describe("attack tokens", () => {
  it("never lets more ashWretches telegraph than the hero token pool", () => {
    const world = arena();
    world.players.bram.state = "dead";
    world.players.bram.hp = 0;
    for (let i = 0; i < 6; i++) {
      const foe = world.spawn("ashWretch", 520 + i * 8, 360, 80);
      foe.attackCd = 0;
    }
    const pool = tokenPools(1);
    let peak = 0;
    for (let i = 0; i < 90; i++) {
      world.step(0.05, intents());
      const winding = world.enemies.filter((e) => e.telegraph > 0).length;
      peak = Math.max(peak, winding);
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(pool.melee);
  });
});

describe("enemy spacing", () => {
  it("parks five melee enemies in distinct surround slots around one hero", () => {
    const world = arena();
    world.players.bram.state = "dead";
    world.players.bram.hp = 0;
    world.players.vex.x = 640;
    world.players.vex.y = 360;
    for (let i = 0; i < 5; i++) world.spawn("ashWretch", 640, 360, 80);
    for (let i = 0; i < 80; i++) world.step(0.05, intents());
    const slots = world.enemies.map((e) => e.surroundSlot);
    expect(world.enemies.length).toBe(5);
    expect(new Set(slots.filter((s) => s !== undefined && s >= 0)).size).toBe(5);
    const positions = world.enemies.map((e) => `${Math.round(e.x / 8)}:${Math.round(e.y / 8)}`);
    expect(new Set(positions).size).toBe(5);
  });
});

describe("input buffering", () => {
  it("fires a dash pressed 0.1 s before dashCd ends", () => {
    const world = arena();
    world.players.vex.dashCd = 0.1;
    world.step(0.016, intents({ vex: { dash: true, mx: 1 } }));
    expect(world.players.vex.dashTimer).toBe(0);
    for (let i = 0; i < 8; i++) world.step(0.016, intents());
    expect(world.players.vex.dashTimer).toBeGreaterThan(0);
  });

  it("drops a dash pressed 0.3 s early", () => {
    const world = arena();
    world.players.vex.dashCd = 0.3;
    world.step(0.016, intents({ vex: { dash: true, mx: 1 } }));
    for (let i = 0; i < 10; i++) world.step(0.016, intents());
    expect(world.players.vex.dashTimer).toBe(0);
    expect(world.players.vex.dashCd).toBeGreaterThan(0.1);
  });
});

describe("duo prerequisites", () => {
  it("never offers a duo before both heroes hold a qualifying boon", () => {
    const owned = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const picks = draftChoices("vex", new Set(), { vex: "sword", bram: "rifle" }, owned, () => 0.01);
      expect(picks.some((b) => b.tag === "duo")).toBe(false);
    }
    owned.add("vex-mark");
    expect(duoEligible(BOONS.find((b) => b.id === "duo-ricochet")!, owned)).toBe(false);
    owned.add("bram-beam");
    expect(duoEligible(BOONS.find((b) => b.id === "duo-ricochet")!, owned)).toBe(true);
    expect(duoNeedLine(BOONS.find((b) => b.id === "duo-ricochet")!)).toMatch(/Lasting Brand/);
    expect(duoReady(owned)).toBe(true);
  });

  it("includes the four new bond duos with short copy", () => {
    for (const id of ["duo-tempo", "duo-ember", "duo-crossfire", "duo-step"]) {
      const boon = BOONS.find((b) => b.id === id);
      expect(boon?.tag).toBe("duo");
      expect(boon!.requiresVex?.length).toBeGreaterThan(0);
      expect(boon!.requiresBram?.length).toBeGreaterThan(0);
    }
  });
});

describe("boss openings and co-op hooks", () => {
  it("winds Twin Sweep for at least 500 ms before damage", () => {
    const world = new CombatWorld();
    world.startRoom(4, 4, true, ["ashWretch"]);
    world.enemies = world.enemies.filter((e) => e.kind === "solis" || e.kind === "umbra");
    for (const twin of world.enemies) {
      twin.hp = twin.maxHp * 0.4;
      twin.phase = 2;
    }
    world.twinSweep = 0.01;
    world.players.vex.x = 400;
    world.players.bram.x = 900;
    const hp = world.players.vex.hp;
    world.step(0.05, intents());
    expect(world.players.vex.hp).toBe(hp);
    expect(world.twinSweepWindup).toBeGreaterThan(0.5);
    for (let i = 0; i < 30; i++) world.step(0.05, intents());
    expect(world.players.vex.hp).toBeLessThan(hp);
  });

  it("places a ping marker that the partner AI can walk toward", () => {
    const world = arena();
    world.step(0.016, intents({ vex: { ping: true, ax: 1, ay: 0 } }));
    expect(world.ping).not.toBeNull();
    expect(world.ping!.life).toBeGreaterThan(2);
  });
});

describe("charged attacks and settings", () => {
  it("spends a charge on a 0.45 s held attack and ignores a short tap", () => {
    const world = arena();
    world.equipWeapon("bram", "rifle");
    world.chargeMeter = 3;
    world.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    world.step(0.016, intents({ bram: { attack: false } }));
    expect(world.chargeMeter).toBe(3);
    for (let i = 0; i < 40; i++) {
      world.hitstop = 0;
      world.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    }
    expect(world.players.bram.chargeHold).toBeGreaterThanOrEqual(0.45);
    world.step(0.016, intents({ bram: { attack: false, ax: 1, ay: 0 } }));
    expect(world.chargeMeter).toBe(2);
  });

  it("round-trips settings through storage", () => {
    const mem = {
      data: new Map<string, string>(),
      getItem(key: string) {
        return this.data.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        this.data.set(key, value);
      },
    };
    const next = { ...defaultSettings(), music: 0.4, haptics: false, reducedMotion: true };
    saveSettings(next, mem);
    expect(loadSettings(mem).music).toBe(0.4);
    expect(loadSettings(mem).haptics).toBe(false);
    expect(loadSettings(mem).reducedMotion).toBe(true);
  });
});

describe("snapshot extras", () => {
  it("echoes the last processed guest seq", () => {
    const world = arena();
    world.guestSeq = 17;
    const snap = buildSnapshot(world, "combat");
    expect(snap.guestSeq).toBe(17);
    const guest = arena();
    applySnapshot(guest, snap);
    expect(guest.guestSeq).toBe(17);
  });
});
