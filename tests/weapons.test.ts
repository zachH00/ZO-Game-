import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { BOONS, draftChoices } from "../src/content";
import { WEAPONS, type WeaponId } from "../src/sim/weapons";
import { CombatWorld } from "../src/sim/world";
import { SANCTUARY_SPOTS } from "../src/sim/sanctuary";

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

describe("weapon catalog", () => {
  it("defines three fighting styles for each hero", () => {
    const vex = Object.values(WEAPONS).filter((w) => w.owner === "vex");
    const bram = Object.values(WEAPONS).filter((w) => w.owner === "bram");
    expect(vex.map((w) => w.id).sort()).toEqual(["chakrams", "glaive", "sword", "twinblades"]);
    expect(bram.map((w) => w.id).sort()).toEqual(["aegis", "greathammer", "halberd", "rifle"]);
    for (const weapon of Object.values(WEAPONS)) {
      expect(weapon.name.length).toBeGreaterThan(3);
      expect(weapon.style.length).toBeGreaterThan(8);
      expect(weapon.dash.length).toBeGreaterThan(8);
      expect(weapon.special.length).toBeGreaterThan(8);
    }
  });

  it("starts on the default weapons and rejects the other hero's kit", () => {
    const world = arena();
    expect(world.weapons.vex).toBe("twinblades");
    expect(world.weapons.bram).toBe("aegis");
    expect(world.equipWeapon("vex", "aegis")).toBe(false);
    expect(world.weapons.vex).toBe("twinblades");
    expect(world.equipWeapon("bram", "greathammer")).toBe(true);
    expect(world.weapons.bram).toBe("greathammer");
  });
});

describe("distinct weapon attacks", () => {
  it("gives each weapon its own reach, damage, and recovery", () => {
    const ids: WeaponId[] = ["twinblades", "glaive", "chakrams", "sword", "aegis", "greathammer", "halberd", "rifle"];
    const samples = ids.map((id) => {
      const world = arena();
      const owner = WEAPONS[id].owner;
      world.equipWeapon(owner, id);
      const foe = world.spawn("ashWretch", world.players[owner].x + 46, world.players[owner].y, 400);
      world.step(0.016, intents(owner === "vex" ? { vex: { attack: true, ax: 1, ay: 0 } } : { bram: { attack: true, ax: 1, ay: 0 } }));
      return { id, cd: world.players[owner].attackCd, hp: foe.hp, projectiles: world.projectiles.length };
    });
    const cds = new Set(samples.map((s) => s.cd.toFixed(3)));
    expect(cds.size).toBeGreaterThanOrEqual(4);
    const glaive = samples.find((s) => s.id === "glaive")!;
    const blades = samples.find((s) => s.id === "twinblades")!;
    expect(glaive.hp).toBeLessThan(400);
    expect(samples.find((s) => s.id === "chakrams")!.projectiles).toBeGreaterThan(0);
    expect(samples.find((s) => s.id === "greathammer")!.cd).toBeGreaterThan(samples.find((s) => s.id === "aegis")!.cd);
    expect(samples.find((s) => s.id === "halberd")!.hp).toBeLessThan(400);
    expect(blades.cd).toBeLessThan(samples.find((s) => s.id === "glaive")!.cd);
  });

  it("lets the Sunfire Glaive hit farther than the Ember Twinblades", () => {
    const blades = arena();
    const far = blades.spawn("ashWretch", 500 + 70, 360, 200);
    blades.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(far.hp).toBe(200);

    const glaive = arena();
    glaive.equipWeapon("vex", "glaive");
    const target = glaive.spawn("ashWretch", 500 + 70, 360, 200);
    glaive.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(target.hp).toBeLessThan(200);
  });

  it("sends Cinder Chakrams out and back", () => {
    const world = arena();
    world.equipWeapon("vex", "chakrams");
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(world.projectiles.some((p) => p.kind === "chakram" && !p.hostile)).toBe(true);
    const startX = world.projectiles[0]!.x;
    for (let i = 0; i < 18; i++) world.step(0.03, intents());
    const returning = world.projectiles.find((p) => p.kind === "chakram");
    expect(returning).toBeTruthy();
    expect(returning!.returning || returning!.x < startX + 80).toBe(true);
  });
});

describe("weapon-modified abilities", () => {
  it("makes a Twinblade dash cut and a Special cross-rend", () => {
    const world = arena();
    const cut = world.spawn("ashWretch", 548, 360, 200);
    world.players.vex.vx = 0;
    world.step(0.016, intents({ vex: { dash: true, mx: 1, my: 0, ax: 1, ay: 0 } }));
    expect(cut.hp).toBeLessThan(200);

    const rend = arena();
    const marked = rend.spawn("ashWretch", 540, 360, 200);
    rend.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(marked.hp).toBeLessThan(200);
    expect(rend.floaters.some((f) => f.text.includes("CROSS-REND"))).toBe(true);
  });

  it("ends a Glaive dash in a fire ring and Special in a shock-arc", () => {
    const dash = arena();
    dash.equipWeapon("vex", "glaive");
    const ringed = dash.spawn("ashWretch", 560, 360, 240);
    dash.step(0.016, intents({ vex: { dash: true, mx: 1, ax: 1, ay: 0 } }));
    for (let i = 0; i < 8; i++) dash.step(0.03, intents());
    expect(ringed.hp).toBeLessThan(240);
    expect(dash.floaters.some((f) => f.text.includes("FIRE RING"))).toBe(true);

    const special = arena();
    special.equipWeapon("vex", "glaive");
    const swept = special.spawn("ashWretch", 560, 390, 240);
    special.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(swept.hp).toBeLessThan(240);
    expect(special.floaters.some((f) => f.text.includes("SHOCK-ARC"))).toBe(true);
  });

  it("recalls chakrams on dash and fans a ricochet volley on Special", () => {
    const world = arena();
    world.equipWeapon("vex", "chakrams");
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(world.projectiles.length).toBeGreaterThan(0);
    world.players.vex.dashCd = 0;
    world.step(0.016, intents({ vex: { dash: true, mx: -1, ax: 1, ay: 0 } }));
    expect(world.projectiles.every((p) => p.kind !== "chakram" || p.returning)).toBe(true);
    expect(world.floaters.some((f) => f.text.includes("RECALL"))).toBe(true);

    const volley = arena();
    volley.equipWeapon("vex", "chakrams");
    volley.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(volley.projectiles.filter((p) => p.kind === "chakram").length).toBeGreaterThanOrEqual(3);
  });

  it("projects an Aegis dome that bounces bolts and a golden slam shockwave", () => {
    const world = arena();
    world.projectiles.push({
      x: 700,
      y: 300,
      vx: 0,
      vy: 180,
      r: 7,
      damage: 12,
      life: 2,
      from: "enemy",
      hostile: true,
    });
    world.step(0.2, intents({ bram: { shield: true, ax: 0, ay: -1 } }));
    const bolt = world.projectiles.find((p) => p.from === "enemy" || p.from === "parry");
    expect(world.players.bram.hp).toBe(130);
    expect(!bolt || bolt.hostile === false || bolt.vy < 0).toBe(true);

    const slam = arena();
    const foe = slam.spawn("ashWretch", 760, 360, 200);
    slam.step(0.016, intents({ bram: { ability: true } }));
    expect(foe.hp).toBeLessThan(200);
    expect(slam.floaters.some((f) => f.text.includes("SHOCKWAVE") || f.text === "SHATTER")).toBe(true);
  });

  it("gives the Greathammer poise, a frost nova, and a chilling fissure slam", () => {
    const guard = arena();
    guard.equipWeapon("bram", "greathammer");
    guard.step(0.016, intents({ bram: { shield: true } }));
    const before = guard.players.bram.hp;
    guard.hurtPlayer(guard.players.bram, 20, "ashWretch");
    expect(guard.players.bram.hp).toBeGreaterThan(before - 20);
    const chilled = guard.spawn("ashWretch", 730, 360, 200);
    guard.players.bram.iframe = 0;
    guard.hurtPlayer(guard.players.bram, 12, "ashWretch");
    expect(chilled.chilled).toBeGreaterThan(0);

    const slam = arena();
    slam.equipWeapon("bram", "greathammer");
    const frozen = slam.spawn("ashWretch", 740, 360, 220);
    slam.step(0.016, intents({ bram: { ability: true } }));
    expect(frozen.chilled).toBeGreaterThan(0);
    expect(slam.zones.some((z) => z.kind === "fissure")).toBe(true);
  });

  it("sweeps and marks with the Halberd guard, and lances along the Tether", () => {
    const guard = arena();
    guard.equipWeapon("bram", "halberd");
    const foe = guard.spawn("ashWretch", 740, 360, 200);
    const start = foe.x;
    guard.step(0.016, intents({ bram: { shield: true, ax: 1, ay: 0 } }));
    expect(foe.marked).toBe(true);
    expect(foe.x).toBeGreaterThan(start);

    const lance = arena();
    lance.equipWeapon("bram", "halberd");
    lance.players.vex.x = 500;
    lance.players.bram.x = 700;
    const mid = lance.spawn("ashWretch", 600, 360, 240);
    lance.step(0.016, intents({ bram: { pulse: true } }));
    expect(mid.hp).toBeLessThan(240);
    expect(lance.floaters.some((f) => f.text.includes("LANCE"))).toBe(true);
  });
});

describe("co-op weapon combos", () => {
  it("triggers Shatter-Spark when Vex strikes a Greathammer-chilled foe", () => {
    const world = arena();
    world.equipWeapon("bram", "greathammer");
    const foe = world.spawn("ashWretch", 546, 360, 300);
    foe.chilled = 2.4;
    const hp = foe.hp;
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(foe.hp).toBeLessThan(hp - 10);
    expect(world.floaters.some((f) => f.text.includes("SHATTER-SPARK"))).toBe(true);
  });

  it("triggers Tether Ricochet when a chakram crosses the beam", () => {
    const world = arena();
    world.equipWeapon("vex", "chakrams");
    world.players.vex.x = 500;
    world.players.bram.x = 700;
    world.players.vex.y = 360;
    world.players.bram.y = 360;
    const foe = world.spawn("ashWretch", 600, 400, 300);
    world.step(0.016, intents({ bram: { pulse: true } }));
    world.hitstop = 0;
    world.beamTimer = 0.4;
    world.projectiles.push({
      x: 600,
      y: 360,
      vx: 0,
      vy: 40,
      r: 8,
      damage: 8,
      life: 1,
      from: "vex",
      hostile: false,
      kind: "chakram",
      returning: false,
    });
    world.step(0.05, intents());
    expect(foe.hp).toBeLessThan(300);
    expect(world.floaters.some((f) => f.text.includes("TETHER RICOCHET"))).toBe(true);
  });

  it("ignites Sunfire Bulwark when Vex strikes inside the Aegis dome", () => {
    const world = arena();
    world.players.vex.x = 680;
    world.players.bram.x = 700;
    world.players.vex.y = 360;
    world.players.bram.y = 360;
    const foe = world.spawn("ashWretch", 710, 360, 300);
    world.step(0.016, intents({ bram: { shield: true }, vex: { attack: true, ax: 1, ay: 0 } }));
    expect(foe.hp).toBeLessThan(300);
    expect(world.floaters.some((f) => f.text.includes("SUNFIRE BULWARK"))).toBe(true);
  });
});

describe("weapon synergy boons and sanctuary spots", () => {
  it("adds at least six duo or weapon-synergy boons to the draft pool", () => {
    const synergy = BOONS.filter((b) => b.tag === "duo" || b.tag === "weapon");
    expect(synergy.length).toBeGreaterThanOrEqual(6);
    const picks = draftChoices("vex", new Set(), { vex: "glaive", bram: "greathammer" });
    expect(picks.length).toBe(3);
    expect(picks.some((b) => b.tag === "duo" || b.tag === "weapon" || b.weapon)).toBe(true);
  });

  it("keeps Vex on the left hero circle, clear of the Keeper dais", () => {
    const vex = SANCTUARY_SPOTS.vex;
    const keeper = SANCTUARY_SPOTS.keeper;
    const dist = Math.hypot(vex.x - keeper.x, vex.y - keeper.y);
    expect(vex.x).toBeLessThan(keeper.x);
    expect(dist).toBeGreaterThan(70);
    expect(SANCTUARY_SPOTS.vexArmory.x).toBeLessThan(SANCTUARY_SPOTS.bramArmory.x);
  });
});
