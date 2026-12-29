import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { addXp, applyUpgrade, difficultyMul, freshProgress, gunGear, levelChoices, swordGear, xpToNext } from "../src/sim/progress";
import { CombatWorld } from "../src/sim/world";
import { RECIPES } from "../src/audio/catalog";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

describe("XP and gear progression", () => {
  it("levels up when XP fills and offers sword or gun upgrades", () => {
    let state = freshProgress();
    expect(xpToNext(1)).toBe(28);
    state = addXp(state, 28);
    expect(state.level).toBe(2);
    expect(state.pending).toBe(1);
    const picks = levelChoices(state);
    expect(picks).toHaveLength(3);
    expect(picks.some((p) => p.id === "sword" || p.id === "gun")).toBe(true);
    expect(new Set(picks.map((p) => p.id)).size).toBe(3);
    const gearId = picks.find((p) => p.id === "sword" || p.id === "gun")!.id;
    state = applyUpgrade(state, gearId);
    if (gearId === "sword") expect(state.swordTier).toBe(2);
    else expect(state.gunTier).toBe(2);
    expect(swordGear(2).damage).toBeGreaterThan(swordGear(1).damage);
    expect(gunGear(3).damage).toBeGreaterThan(gunGear(1).damage);
  });

  it("drops XP orbs on kill and scales later floors", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.enemies = [];
    const foe = world.spawn("ashWretch", 540, 360, 8);
    world.players.vex.x = 500;
    world.players.vex.y = 360;
    world.players.vex.facing = 0;
    world.equipWeapon("vex", "sword");
    world.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    expect(foe.hp).toBeLessThanOrEqual(0);
    world.step(0.05, intents());
    expect(world.xpOrbs.length + world.progress.xp).toBeGreaterThan(0);

    const early = difficultyMul(1, 1, 1);
    const late = difficultyMul(4, 3, 6);
    expect(late.hp).toBeGreaterThan(early.hp);
    expect(late.speed).toBeGreaterThan(early.speed);
    expect(late.count).toBeGreaterThan(early.count);
  });

  it("makes a rifle shot and a sword cleave hit hard", () => {
    const gun = new CombatWorld();
    gun.startRoom(1, 1, false, ["ashWretch"]);
    gun.enemies = [];
    gun.equipWeapon("bram", "rifle");
    gun.players.bram.x = 500;
    gun.players.bram.y = 360;
    gun.players.bram.facing = 0;
    const prey = gun.spawn("ashWretch", 620, 360, 80);
    gun.step(0.016, intents({ bram: { attack: true, ax: 1, ay: 0 } }));
    for (let i = 0; i < 12; i++) gun.step(0.03, intents());
    expect(prey.hp).toBeLessThan(80);

    const blade = new CombatWorld();
    blade.startRoom(1, 1, false, ["ashWretch"]);
    blade.enemies = [];
    blade.equipWeapon("vex", "sword");
    blade.players.vex.x = 500;
    blade.players.vex.y = 360;
    blade.players.vex.facing = 0;
    const marked = blade.spawn("ashWretch", 546, 360, 80);
    blade.step(0.016, intents({ vex: { ability: true, ax: 1, ay: 0 } }));
    expect(marked.hp).toBeLessThan(80);
    expect(blade.floaters.some((f) => f.text.includes("CLEAVE"))).toBe(true);
  });

  it("keeps punchy combat and level-up audio cues", () => {
    expect(RECIPES["weapon.sword"]).toBeTruthy();
    expect(RECIPES["weapon.rifle"]).toBeTruthy();
    expect(RECIPES["ui.xp"]).toBeTruthy();
    expect(RECIPES["ui.levelup"]).toBeTruthy();
    expect(RECIPES["ui.unlock"]).toBeTruthy();
    expect(RECIPES["weapon.rifle"]!.gain).toBeGreaterThan(0.2);
  });
});
