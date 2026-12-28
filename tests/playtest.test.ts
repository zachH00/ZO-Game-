import { describe, expect, it } from "vitest";
import { emptyIntent } from "../src/input/input";
import { CombatWorld } from "../src/sim/world";

function intents(partial?: { vex?: Partial<ReturnType<typeof emptyIntent>>; bram?: Partial<ReturnType<typeof emptyIntent>> }) {
  return {
    vex: { ...emptyIntent(), ...partial?.vex },
    bram: { ...emptyIntent(), ...partial?.bram },
  };
}

describe("playtest combat kits", () => {
  it("spawns distinct floor bosses instead of basic enemy kits", () => {
    const world = new CombatWorld();
    world.startRoom(1, 4, true, ["ashWretch", "kilnSpitter"]);
    expect(world.enemies.some((e) => e.kind === "kilnHeart")).toBe(true);
    expect(world.enemies.some((e) => e.kind === "ashWretch" && e.maxHp >= 200)).toBe(false);

    world.startRoom(2, 4, true, ["ashWretch", "kilnSpitter"]);
    expect(world.enemies.some((e) => e.kind === "ossuaryHeart")).toBe(true);
    expect(world.enemies.some((e) => e.kind === "kilnSpitter" && e.maxHp >= 200)).toBe(false);

    world.startRoom(3, 4, true, ["ashWretch", "kilnSpitter"]);
    expect(world.enemies.some((e) => e.kind === "sovereign")).toBe(true);
  });

  it("keeps Link Pulse on its own cooldown from Shatter Slam", () => {
    const world = new CombatWorld();
    world.startRoom(1, 1, false, ["ashWretch"]);
    world.step(0.016, intents({ bram: { ability: true } }));
    expect(world.players.bram.abilityCd).toBeGreaterThan(0);
    expect(world.players.bram.pulseCd).toBe(0);

    world.step(0.016, intents({ bram: { pulse: true } }));
    expect(world.players.bram.pulseCd).toBeGreaterThan(0);
    expect(world.beamTimer).toBeGreaterThan(0);
  });

  it("makes Glass Vow hit harder while thinning the flask", () => {
    const baseline = new CombatWorld();
    baseline.startRoom(1, 1, false, ["ashWretch"]);
    const prey = baseline.enemies[0]!;
    prey.x = baseline.players.vex.x + 20;
    prey.y = baseline.players.vex.y;
    prey.hp = 80;
    prey.maxHp = 80;
    baseline.players.vex.facing = 0;
    baseline.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const normalHit = 80 - prey.hp;

    const vowed = new CombatWorld();
    vowed.startRoom(1, 1, false, ["ashWretch"]);
    vowed.applyBoon("risk-glass");
    vowed.flask.charges = Math.max(0, vowed.flask.charges - 1);
    const marked = vowed.enemies[0]!;
    marked.x = vowed.players.vex.x + 20;
    marked.y = vowed.players.vex.y;
    marked.hp = 80;
    marked.maxHp = 80;
    vowed.players.vex.facing = 0;
    vowed.step(0.016, intents({ vex: { attack: true, ax: 1, ay: 0 } }));
    const vowedHit = 80 - marked.hp;

    expect(vowedHit).toBeGreaterThan(normalHit);
    expect(vowed.flask.charges).toBe(2);
  });
});
