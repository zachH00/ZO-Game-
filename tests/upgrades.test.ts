import { describe, expect, it } from "vitest";
import { MASTER_CHAIN, RECIPES, cueForEvent, grooveFor, pitched } from "../src/audio/catalog";
import { emptyIntent } from "../src/input/input";
import { impactJuice, juiceKindFor } from "../src/juice";
import {
  META_KEY,
  buyBond,
  choosePerk,
  favorDraft,
  forgeMods,
  freshMeta,
  grantPayout,
  loadMeta,
  payoutMultiplier,
  saveMeta,
  toggleTrial,
  trialHeat,
  type StorageLike,
} from "../src/meta";
import { BOONS } from "../src/content";
import { applySnapshot, buildSnapshot, encodeNetMessage, makeRoomCode, normalizeRoomCode, parseNetMessage, partnerDriver } from "../src/net/protocol";
import { expDamp, foePose, heroPose, swingDuration } from "../src/render/motion";
import { CombatWorld } from "../src/sim/world";

function memory(): StorageLike {
  const bag = new Map<string, string>();
  return {
    getItem: (key) => bag.get(key) ?? null,
    setItem: (key, value) => {
      bag.set(key, value);
    },
  };
}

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
  world.players.bram.x = 700;
  world.players.bram.y = 360;
  return world;
}

describe("Bond Forge perks", () => {
  it("unlocks a perk pair, flips the choice, and persists it", () => {
    const store = memory();
    const cost = 40;
    let state = freshMeta();
    const first = choosePerk(state, "vex-dash", "a");
    expect(first.ok).toBe(true);
    expect(first.state.embers).toBe(state.embers - cost);
    expect(first.state.choice["vex-dash"]).toBe("a");
    const flipped = choosePerk(first.state, "vex-dash", "b");
    expect(flipped.ok).toBe(true);
    expect(flipped.state.embers).toBe(first.state.embers);
    expect(flipped.state.choice["vex-dash"]).toBe("b");
    expect(forgeMods(flipped.state).afterimage).toBe(true);
    expect(forgeMods(first.state).dashCdMul).toBeLessThan(1);
    saveMeta(flipped.state, store);
    expect(store.getItem(META_KEY)).toContain("vex-dash");
    const loaded = loadMeta(store);
    expect(loaded.choice["vex-dash"]).toBe("b");
    expect(loaded.unlocked).toContain("vex-dash");
    state = choosePerk(freshMeta(), "vex-dash", "a").state;
    state.embers = 0;
    state.crowns = 0;
    state.unlocked = [];
    expect(choosePerk(state, "shared-favor", "a").ok).toBe(false);
  });
});

describe("Shared Bond upgrades", () => {
  it("buys permanent bonds and deepens the shared flask and tether", () => {
    let state = { ...freshMeta(), embers: 400, crowns: 4 };
    state = buyBond(state, "extraSoulFlask").state;
    state = buyBond(state, "soulFlaskSurge").state;
    state = buyBond(state, "tetherConduit").state;
    state = buyBond(state, "twinMomentum").state;
    const mods = forgeMods(state);
    expect(mods.extraFlask).toBe(true);
    expect(mods.flaskSurge).toBe(true);
    expect(mods.tetherHeal).toBeGreaterThan(0);
    expect(mods.twinMomentum).toBe(true);
    expect(buyBond(state, "extraSoulFlask").state.embers).toBe(state.embers);

    const flask = arena();
    flask.applyForge(mods);
    expect(flask.flask.maxCharges).toBe(4);

    const surge = arena();
    surge.applyForge(forgeMods({ ...freshMeta(), bonds: ["soulFlaskSurge"], unlocked: [], choice: {}, trials: [], embers: 0, crowns: 0 }));
    surge.players.vex.hp = 40;
    surge.step(0.016, intents({ vex: { flask: true } }));
    const foeA = surge.spawn("ashWretch", 546, 360, 400);
    surge.players.vex.attackCd = 0;
    surge.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const surged = 400 - foeA.hp;

    const plain = arena();
    plain.players.vex.hp = 40;
    plain.step(0.016, intents({ vex: { flask: true } }));
    const foeB = plain.spawn("ashWretch", 546, 360, 400);
    plain.players.vex.attackCd = 0;
    plain.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(surged).toBeGreaterThan(400 - foeB.hp);

    const heal = arena();
    heal.applyForge(forgeMods({ ...freshMeta(), bonds: ["tetherConduit"], unlocked: [], choice: {}, trials: [], embers: 0, crowns: 0 }));
    heal.players.vex.hp = 80;
    heal.players.bram.hp = 90;
    heal.players.bram.pulseCd = 0;
    heal.step(0.016, intents({ bram: { pulse: true } }));
    expect(heal.players.vex.hp).toBeGreaterThan(80);
    expect(heal.players.bram.hp).toBeGreaterThan(90);
  });
});

describe("Kiln Trials heat", () => {
  it("scales heat, payout, speed, armor, flask, bosses, and damage", () => {
    let state = freshMeta();
    state = toggleTrial(state, "swiftFoes");
    state = toggleTrial(state, "armoredElites");
    state = toggleTrial(state, "scarceFlask");
    state = toggleTrial(state, "bossFrenzy");
    state = toggleTrial(state, "glassCannon");
    expect(trialHeat(state)).toBe(1 + 2 + 2 + 3 + 4);
    expect(payoutMultiplier(trialHeat(state))).toBeCloseTo(4);
    const rich = grantPayout(state, "boss");
    const calm = grantPayout(freshMeta(), "boss");
    expect(rich.embers - state.embers).toBeGreaterThan(calm.embers - freshMeta().embers);
    expect(rich.crowns - state.crowns).toBeGreaterThan(calm.crowns - freshMeta().crowns);
    state = toggleTrial(state, "glassCannon");
    expect(trialHeat(state)).toBe(8);

    const mods = forgeMods(toggleTrial(toggleTrial(freshMeta(), "swiftFoes"), "armoredElites"));
    const slow = arena();
    const fast = arena();
    fast.applyForge({ ...mods, eliteHp: 1 });
    slow.spawn("ashWretch", 900, 360, 80);
    fast.spawn("ashWretch", 900, 360, 80);
    for (let i = 0; i < 20; i++) {
      slow.step(0.05, intents());
      fast.step(0.05, intents());
    }
    expect(fast.enemies[0]!.x).toBeLessThan(slow.enemies[0]!.x);

    const elite = arena();
    elite.applyForge(forgeMods(toggleTrial(freshMeta(), "armoredElites")));
    expect(elite.spawn("ironPhalanx", 400, 200, 100).maxHp).toBeCloseTo(140);
    expect(elite.spawn("ashWretch", 420, 200, 100).maxHp).toBe(100);

    const thin = arena();
    thin.applyForge(forgeMods(toggleTrial(freshMeta(), "scarceFlask")));
    expect(thin.flask.maxCharges).toBe(2);

    const calmBoss = arena();
    const frenzy = arena();
    frenzy.applyForge(forgeMods(toggleTrial(freshMeta(), "bossFrenzy")));
    const a = calmBoss.spawn("kilnHeart", 400, 200, 500);
    const b = frenzy.spawn("kilnHeart", 400, 200, 500);
    a.attackCd = 1.2;
    b.attackCd = 1.2;
    calmBoss.step(0.5, intents());
    frenzy.step(0.5, intents());
    expect(b.attackCd).toBeLessThan(a.attackCd);

    const soft = arena();
    const glass = arena();
    glass.applyForge(forgeMods(toggleTrial(freshMeta(), "glassCannon")));
    const foeSoft = soft.spawn("ashWretch", 546, 360, 400);
    const foeGlass = glass.spawn("ashWretch", 546, 360, 400);
    soft.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    glass.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(400 - foeGlass.hp).toBeGreaterThan(400 - foeSoft.hp);
    soft.players.vex.iframe = 0;
    glass.players.vex.iframe = 0;
    soft.hurtPlayer(soft.players.vex, 10, "ashWretch");
    glass.hurtPlayer(glass.players.vex, 10, "ashWretch");
    expect(glass.players.vex.hp).toBeLessThan(soft.players.vex.hp);
  });
});

describe("animation states", () => {
  it("separates Vex and Bram and each weapon swing", () => {
    const moving = { moving: true, speed: 220, dashing: false, guarding: false, swingT: 0, swinging: false, combo: 1, time: 0.4 };
    const vex = heroPose({ id: "vex", weapon: "twinblades", ...moving });
    const bram = heroPose({ id: "bram", weapon: "aegis", ...moving });
    expect(vex.lean).toBeGreaterThan(bram.lean);
    expect(vex.style).toBe("agile-run");
    expect(bram.style).toBe("grounded-march");
    expect(Math.max(...vex.scarf)).toBeGreaterThan(Math.max(...bram.scarf));

    expect(heroPose({ id: "vex", weapon: "twinblades", ...moving, swinging: true, swingT: 0.4, combo: 1 }).style).toBe("x-left");
    expect(heroPose({ id: "vex", weapon: "twinblades", ...moving, swinging: true, swingT: 0.4, combo: 2 }).style).toBe("x-right");
    expect(heroPose({ id: "vex", weapon: "twinblades", ...moving, swinging: true, swingT: 0.5, combo: 0 }).style).toBe("cross-rend");
    expect(heroPose({ id: "vex", weapon: "glaive", ...moving, swinging: true, swingT: 0.4, combo: 1 }).style).toBe("glaive-arc");
    expect(heroPose({ id: "vex", weapon: "glaive", ...moving, swinging: true, swingT: 0.5, combo: 0 }).style).toBe("whirlwind");
    expect(heroPose({ id: "vex", weapon: "chakrams", ...moving, swinging: true, swingT: 0.2, combo: 1 }).style).toBe("discus-throw");
    expect(heroPose({ id: "vex", weapon: "chakrams", ...moving, swinging: true, swingT: 0.8, combo: 1 }).style).toBe("chakram-recall");
    expect(heroPose({ id: "bram", weapon: "aegis", ...moving, guarding: true }).style).toBe("aegis-brace");
    expect(heroPose({ id: "bram", weapon: "aegis", ...moving, guarding: true }).brace).toBeGreaterThan(0.8);
    const wind = heroPose({ id: "bram", weapon: "greathammer", ...moving, swinging: true, swingT: 0.2, combo: 1 });
    const smash = heroPose({ id: "bram", weapon: "greathammer", ...moving, swinging: true, swingT: 0.8, combo: 1 });
    expect(wind.style).toBe("hammer-windup");
    expect(smash.style).toBe("hammer-smash");
    expect(wind.armRX).toBeLessThan(smash.armRX);
    expect(swingDuration("greathammer")).toBeGreaterThan(swingDuration("twinblades"));
    expect(heroPose({ id: "bram", weapon: "halberd", ...moving, swinging: true, swingT: 0.45, combo: 1 }).style).toBe("halberd-thrust");
    expect(heroPose({ id: "bram", weapon: "halberd", ...moving, swinging: true, swingT: 0.45, combo: 0 }).style).toBe("halberd-ward");

    expect(foePose("ironPhalanx", 1, 0, 1).shield).toBeGreaterThan(foePose("ironPhalanx", 1, 0.4, 1).shield);
    expect(foePose("hexWeaver", 1, 0.5, 1).bob).toBeGreaterThan(foePose("hexWeaver", 1, 0, 1).bob);
    expect(foePose("cinderMortar", 1, 0.5, 1).squat).toBeGreaterThan(0);
    expect(foePose("cinderMortar", 1, 0.1, 1).hop).toBeGreaterThan(0);
    expect(foePose("chainBinder", 1, 0.4, 1).lantern).toBeGreaterThan(foePose("chainBinder", 1, 0, 1).lantern);
    expect(foePose("kilnHeart", 1, 0.4, 2).style).toContain("telegraph");
    expect(foePose("ashWretch", 1, 0.2, 1).style).toBe("imp-lunge");

    let value = 0;
    let prev = 0;
    for (let i = 0; i < 8; i++) {
      value = expDamp(value, 10, 8, 0.016);
      expect(value).toBeGreaterThan(prev);
      expect(value).toBeLessThan(10);
      prev = value;
    }
  });
});

describe("audio and combat juice", () => {
  it("names a distinct cue for every weapon, foe, and system hit", () => {
    for (const weapon of ["twinblades", "glaive", "chakrams", "sword", "aegis", "greathammer", "halberd", "rifle"]) {
      expect(RECIPES[`weapon.${weapon}`]).toBeTruthy();
    }
    for (const kind of ["ironPhalanx", "hexWeaver", "cinderMortar", "chainBinder", "ashWretch", "kilnHeart", "ossuaryHeart", "sovereign", "cinderWarden", "solis", "umbra"]) {
      expect(RECIPES[`enemy.${kind}.telegraph`]?.freq).not.toBe(RECIPES[`enemy.${kind}.attack`]?.freq);
      expect(RECIPES[`enemy.${kind}.phase`]).toBeTruthy();
    }
    for (const id of ["ability.dash", "ability.guard", "ability.parry", "ability.shatterSpark", "ability.tetherRicochet", "ability.bulwark", "ability.evolution", "ability.detonate", "ui.draftOpen", "ui.draftPick", "ui.puzzle", "ui.room"]) {
      expect(RECIPES[id]).toBeTruthy();
    }
    expect(MASTER_CHAIN).toEqual(["gain", "compressor", "limiter"]);
    const notes = [0, 1, 2, 3, 4].map((floor) => grooveFor(floor, floor === 0).notes.join(","));
    expect(new Set(notes).size).toBe(5);
    expect(grooveFor(2, false).bpm).not.toBe(grooveFor(1, false).bpm);
    expect(cueForEvent({ type: "hit", cue: "weapon.glaive" })).toBe("weapon.glaive");
    const samples = [0, 0.25, 0.5, 0.75, 1].map((n) => pitched(440, () => n));
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(8);
    expect(Math.max(...samples)).toBeLessThan(440 * 1.05);

    const heavy = impactJuice("heavy", 1, 0);
    const shatter = impactJuice("shatter", 0, 1);
    const phase = impactJuice("phase", -1, 0);
    const light = impactJuice("light", 1, 0);
    expect(light.hitstop).toBeGreaterThanOrEqual(0.03);
    expect(light.hitstop).toBeLessThanOrEqual(0.04);
    expect(heavy.hitstop).toBeGreaterThanOrEqual(0.065);
    expect(heavy.hitstop).toBeLessThanOrEqual(0.075);
    expect(shatter.hitstop).toBeGreaterThan(heavy.hitstop);
    expect(shatter.hitstop).toBeLessThanOrEqual(0.12);
    expect(phase.hitstop).toBeGreaterThanOrEqual(0.09);
    expect(phase.hitstop).toBeLessThanOrEqual(0.12);
    expect(phase.shake).toBeGreaterThan(shatter.shake);
    expect(juiceKindFor({ type: "hit", cue: "weapon.greathammer" })).toBe("heavy");
    expect(juiceKindFor({ type: "shatter", cue: "ability.shatterSpark" })).toBe("shatter");
    expect(juiceKindFor({ type: "phase" })).toBe("phase");

    const world = arena();
    world.equipWeapon("bram", "greathammer");
    const foe = world.spawn("ashWretch", 746, 360, 80);
    world.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    expect(foe.hp).toBeLessThan(80);
    expect(world.hitstop).toBeGreaterThanOrEqual(0.03);
    expect(world.hitstop).toBeLessThanOrEqual(0.12);
    expect(Math.abs(world.shakeX) + Math.abs(world.shakeY)).toBeGreaterThan(0);
  });
});

describe("online co-op protocol", () => {
  it("serializes snapshots and falls back to the AI partner", () => {
    expect(makeRoomCode(() => 0)).toHaveLength(6);
    expect(normalizeRoomCode(" kiln42 ")).toBe("KILN42");
    expect(normalizeRoomCode("NOPE")).toBeNull();
    const world = arena();
    world.spawn("hexWeaver", 640, 300, 90);
    world.players.vex.hp = 77;
    world.events.push({ type: "dash", cue: "ability.dash" });
    const snap = buildSnapshot(world, "combat");
    const raw = encodeNetMessage({ t: "snap", snap });
    const parsed = parseNetMessage(raw);
    expect(parsed?.t).toBe("snap");
    const guest = arena();
    guest.enemies = [];
    if (parsed?.t === "snap") applySnapshot(guest, parsed.snap);
    expect(guest.players.vex.hp).toBe(77);
    expect(guest.enemies.map((e) => e.kind)).toEqual(["hexWeaver"]);
    expect(guest.events[0]?.cue).toBe("ability.dash");
    const input = encodeNetMessage({ t: "input", seq: 3, intent: { ...emptyIntent(), mx: 1, attack: true } });
    const back = parseNetMessage(input);
    expect(back?.t).toBe("input");
    if (back?.t === "input") expect(back.intent.attack).toBe(true);
    expect(parseNetMessage("{")).toBeNull();
    expect(partnerDriver({ mode: "online", connected: true })).toBe("remote");
    expect(partnerDriver({ mode: "online", connected: false })).toBe("ai");
    expect(partnerDriver({ mode: "coop", connected: false })).toBe("human");
    expect(partnerDriver({ mode: "solo", connected: false })).toBe("ai");
  });
});

describe("draft favor", () => {
  it("swaps a relic or a hammer into the offered cards", () => {
    const plain = BOONS.filter((boon) => boon.owner === "vex").slice(0, 3);
    const relic = favorDraft(plain, "relic");
    expect(relic.some((boon) => boon.id === "risk-glass" || boon.id.startsWith("duo-"))).toBe(true);
    const hammer = favorDraft(plain, "hammer", "glaive");
    expect(hammer.some((boon) => boon.id === "hammer-glaive")).toBe(true);
  });
});
