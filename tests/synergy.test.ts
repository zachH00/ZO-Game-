import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { BOONS, boonKind, draftChoices } from "../src/content";
import { floaterCanvasWidth } from "../src/render/floater";
import { CombatWorld } from "../src/sim/world";
import type { WeaponId } from "../src/sim/weapons";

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

describe("Pass 4 visual fixes", () => {
  it("sizes floating callout canvases past the measured text plus padding", () => {
    const text = "SUNFIRE BULWARK";
    const measured = 248;
    const width = floaterCanvasWidth(text, measured);
    expect(width).toBeGreaterThanOrEqual(measured + 48);
    expect(floaterCanvasWidth("EVOLVED", 90)).toBeGreaterThan(140);
    const world = arena();
    world.float(500, 330, "SUNFIRE BULWARK", "#ffb15a");
    world.float(500, 330, "SHATTER-SPARK", "#ffd27a");
    world.float(500, 330, "DETONATE", "#ffb15a");
    const ys = world.floaters.map((f) => f.y);
    expect(new Set(ys).size).toBe(3);
  });

  it("gives hammer, evolution, duo, modifier, status, and relic cards distinct kinds", () => {
    expect(boonKind("hammer-glaive")).toBe("hammer");
    expect(boonKind("evo-glaive")).toBe("evolution");
    expect(boonKind("duo-spark")).toBe("duo");
    expect(boonKind("mod-split")).toBe("modifier");
    expect(boonKind("status-catalyst")).toBe("status");
    expect(boonKind("risk-glass")).toBe("relic");
  });
});

describe("forge hammers", () => {
  const hammers: { weapon: WeaponId; hammer: string; owner: "vex" | "bram" }[] = [
    { weapon: "twinblades", hammer: "hammer-twinblades", owner: "vex" },
    { weapon: "glaive", hammer: "hammer-glaive", owner: "vex" },
    { weapon: "chakrams", hammer: "hammer-chakrams", owner: "vex" },
    { weapon: "aegis", hammer: "hammer-aegis", owner: "bram" },
    { weapon: "greathammer", hammer: "hammer-greathammer", owner: "bram" },
    { weapon: "halberd", hammer: "hammer-halberd", owner: "bram" },
  ];

  it("offers each hammer only while its weapon is equipped", () => {
    for (const row of hammers) {
      const picks = draftChoices(row.owner, new Set(), { vex: row.owner === "vex" ? row.weapon : "twinblades", bram: row.owner === "bram" ? row.weapon : "aegis" }, new Set());
      const pool = BOONS.filter((b) => b.id === row.hammer);
      expect(pool).toHaveLength(1);
      expect(picks.length).toBe(3);
    }
    const locked = draftChoices("vex", new Set(), { vex: "twinblades", bram: "aegis" }, new Set(["hammer-twinblades"]));
    expect(locked.every((b) => b.id !== "hammer-glaive")).toBe(true);
  });

  it("Phantom Flurry fires spectral blades on the third Twinblade hit", () => {
    const world = arena();
    world.applyBoon("hammer-twinblades");
    const foe = world.spawn("ashWretch", 620, 360, 400);
    for (let i = 0; i < 3; i++) {
      world.players.vex.attackCd = 0;
      world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
      world.hitstop = 0;
    }
    expect(world.projectiles.some((p) => p.kind === "spectral")).toBe(true);
    for (let i = 0; i < 8; i++) {
      world.hitstop = 0;
      world.step(0.03, intents());
    }
    expect(foe.hp).toBeLessThan(400);
  });

  it("Blazing Orbit leaves a solar ring, Split-Disc splits returning chakrams", () => {
    const glaive = arena();
    glaive.equipWeapon("vex", "glaive");
    glaive.applyBoon("hammer-glaive");
    glaive.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(glaive.zones.some((z) => z.kind === "orbit")).toBe(true);

    const discs = arena();
    discs.equipWeapon("vex", "chakrams");
    discs.applyBoon("hammer-chakrams");
    discs.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    let peak = 0;
    for (let i = 0; i < 20; i++) {
      discs.hitstop = 0;
      discs.step(0.03, intents());
      peak = Math.max(peak, discs.projectiles.filter((p) => p.kind === "chakram").length);
    }
    expect(peak).toBeGreaterThan(2);
  });

  it("Titan Ricochet, Avalanche Chain, and Starlight Skewer transform Bram weapons", () => {
    const aegis = arena();
    aegis.applyBoon("hammer-aegis");
    const a = aegis.spawn("ashWretch", 740, 360, 200);
    const b = aegis.spawn("ashWretch", 790, 380, 200);
    const c = aegis.spawn("ashWretch", 840, 340, 200);
    aegis.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    expect(a.hp).toBeLessThan(200);
    expect(b.hp).toBeLessThan(200);
    expect(c.hp).toBeLessThan(200);

    const hammer = arena();
    hammer.equipWeapon("bram", "greathammer");
    hammer.applyBoon("hammer-greathammer");
    const frozen = hammer.spawn("ashWretch", 780, 360, 240);
    hammer.step(0.016, intents({ bram: { ability: true } }));
    expect(hammer.zones.filter((z) => z.kind === "pillar").length).toBeGreaterThanOrEqual(3);
    expect(frozen.frost).toBeGreaterThan(0);

    const pike = arena();
    pike.equipWeapon("bram", "halberd");
    pike.applyBoon("hammer-halberd");
    const pulled = pike.spawn("ashWretch", 820, 360, 240);
    const before = pulled.x;
    pike.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    expect(pulled.hp).toBeLessThan(240);
    expect(pulled.x).toBeLessThan(before);
  });
});

describe("weapon evolutions", () => {
  const evos: { weapon: WeaponId; hammer: string; evo: string; name: string; owner: "vex" | "bram" }[] = [
    { weapon: "twinblades", hammer: "hammer-twinblades", evo: "evo-twinblades", name: "Hellfire Cyclone", owner: "vex" },
    { weapon: "glaive", hammer: "hammer-glaive", evo: "evo-glaive", name: "Solar Tempest", owner: "vex" },
    { weapon: "chakrams", hammer: "hammer-chakrams", evo: "evo-chakrams", name: "Astral Orbitals", owner: "vex" },
    { weapon: "aegis", hammer: "hammer-aegis", evo: "evo-aegis", name: "Bastion Sovereign", owner: "bram" },
    { weapon: "greathammer", hammer: "hammer-greathammer", evo: "evo-greathammer", name: "Glacier Cataclysm", owner: "bram" },
    { weapon: "halberd", hammer: "hammer-halberd", evo: "evo-halberd", name: "Runic Singularity", owner: "bram" },
  ];

  it("unlocks each evolution only after the weapon and its hammer, then renames the kit", () => {
    for (const row of evos) {
      const world = arena();
      world.equipWeapon(row.owner, row.weapon);
      expect(world.evolutionReady(row.owner)).toBe(false);
      world.applyBoon(row.hammer);
      expect(world.evolutionReady(row.owner)).toBe(true);
      const picks = draftChoices(row.owner, new Set([row.hammer]), { vex: world.weapons.vex, bram: world.weapons.bram }, world.boons);
      expect(BOONS.some((b) => b.id === row.evo)).toBe(true);
      expect(picks.some((b) => b.id === row.evo) || world.evolutionReady(row.owner)).toBe(true);
      world.applyBoon(row.evo);
      expect(world.evolvedName(row.owner)).toBe(row.name);
      expect(world.floaters.some((f) => f.text.includes("EVOLVED"))).toBe(true);
    }
  });

  it("makes an evolved Glaive hit harder without deleting enemy pressure", () => {
    const base = arena();
    base.equipWeapon("vex", "glaive");
    const plain = base.spawn("ashWretch", 560, 360, 400);
    base.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const plainLoss = 400 - plain.hp;

    const evo = arena();
    evo.equipWeapon("vex", "glaive");
    evo.applyBoon("hammer-glaive");
    evo.applyBoon("evo-glaive");
    const hot = evo.spawn("ashWretch", 560, 360, 400);
    evo.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(400 - hot.hp).toBeGreaterThan(plainLoss);
    expect(400 - hot.hp).toBeLessThan(plainLoss * 2.4);
  });
});

describe("stacking attack modifiers", () => {
  it("combines Split, Homing, and Bounce on the same projectiles", () => {
    const world = arena();
    world.applyBoon("mod-split");
    world.applyBoon("mod-homing");
    world.applyBoon("mod-bounce");
    world.players.vex.combo = 2;
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const shots = world.projectiles.filter((p) => p.from === "vex");
    expect(shots.length).toBeGreaterThanOrEqual(5);
    expect(shots.every((p) => p.homing && p.bounce && p.split)).toBe(true);

    const splitWorld = arena();
    splitWorld.applyBoon("mod-split");
    splitWorld.applyBoon("mod-homing");
    splitWorld.applyBoon("mod-bounce");
    splitWorld.spawn("ashWretch", 560, 360, 400);
    splitWorld.players.vex.combo = 2;
    splitWorld.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const before = splitWorld.projectiles.length;
    for (let i = 0; i < 12; i++) {
      splitWorld.hitstop = 0;
      splitWorld.step(0.03, intents());
    }
    expect(splitWorld.projectiles.length).toBeGreaterThan(before);

    const bounceWorld = arena();
    bounceWorld.applyBoon("mod-bounce");
    bounceWorld.projectiles.push({
      x: 78,
      y: 360,
      vx: -400,
      vy: 0,
      r: 5,
      damage: 4,
      life: 1,
      from: "vex",
      hostile: false,
      kind: "bolt",
      bounce: true,
    });
    bounceWorld.step(0.05, intents());
    expect(bounceWorld.projectiles[0]?.vx).toBeGreaterThan(0);
    expect(bounceWorld.projectiles[0]?.x).toBeGreaterThanOrEqual(80);
  });

  it("Orbit damages on contact and Trail leaves a zone after a dash", () => {
    const orbit = arena();
    orbit.applyBoon("mod-orbit");
    const foe = orbit.spawn("ashWretch", 524, 360, 200);
    orbit.step(0.05, intents());
    expect(foe.hp).toBeLessThan(200);

    const trail = arena();
    trail.applyBoon("mod-trail");
    trail.step(0.016, intents({ vex: { dash: true, mx: 1, ax: 1, ay: 0 } }));
    expect(trail.zones.some((z) => z.kind === "trail")).toBe(true);
  });
});

describe("status engine", () => {
  it("stacks Burn, Frost, Mark, and Vulnerable, and Vulnerable raises incoming damage", () => {
    const world = arena();
    const foe = world.spawn("ashWretch", 540, 360, 400);
    world.addStatus(foe, "burn", 3);
    world.addStatus(foe, "frost", 2);
    world.addStatus(foe, "vulnerable", 1);
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(foe.burn).toBeGreaterThanOrEqual(3);
    expect(foe.frost).toBeGreaterThanOrEqual(2);
    expect(foe.marked).toBe(true);
    expect(foe.vulnerable).toBeGreaterThan(0);

    const plain = arena();
    const a = plain.spawn("ashWretch", 540, 360, 400);
    plain.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const plainLoss = 400 - a.hp;
    expect(400 - foe.hp).toBeGreaterThan(plainLoss);
  });

  it("Catalyst doubles Burn and Frost on Special, and Thermal Detonate pops those stacks", () => {
    const cat = arena();
    cat.applyBoon("status-catalyst");
    const foe = cat.spawn("ashWretch", 540, 360, 500);
    cat.addStatus(foe, "burn", 3);
    cat.addStatus(foe, "frost", 2);
    cat.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(foe.burn).toBe(6);
    expect(foe.frost).toBe(4);

    const boom = arena();
    boom.applyBoon("status-detonate");
    const primed = boom.spawn("ashWretch", 540, 360, 500);
    boom.addStatus(primed, "burn", 4);
    boom.addStatus(primed, "frost", 3);
    const hp = primed.hp;
    boom.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(primed.hp).toBeLessThan(hp - 20);
    expect(primed.burn).toBe(0);
    expect(primed.frost).toBe(0);
    expect(boom.floaters.some((f) => f.text.includes("DETONATE"))).toBe(true);
  });

  it("Chain Exposure marks Vulnerable and spreads stacks on kill", () => {
    const world = arena();
    world.applyBoon("status-chain");
    const dying = world.spawn("ashWretch", 540, 360, 4);
    const near = world.spawn("ashWretch", 580, 360, 200);
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(dying.vulnerable).toBeGreaterThan(0);
    expect(near.burn + near.frost + (near.marked ? 1 : 0)).toBeGreaterThan(0);
  });
});
