import { describe, expect, it } from "vitest";
import { createPlayer } from "../src/sim/combat";
import { createFlask, drinkFlask } from "../src/sim/flask";

describe("shared Soul Flask scarcity", () => {
  it("heals a wounded player and spends one shared charge", () => {
    const flask = createFlask(2);
    const vex = createPlayer("vex", { x: 0, y: 0, hp: 40, maxHp: 100 });
    const result = drinkFlask(flask, vex);
    expect(result.ok).toBe(true);
    expect(result.healed).toBe(35);
    expect(vex.hp).toBe(75);
    expect(flask.charges).toBe(1);
  });

  it("is shared: Bram drinking leaves fewer charges for Vex", () => {
    const flask = createFlask(1);
    const vex = createPlayer("vex", { x: 0, y: 0, hp: 20, maxHp: 100 });
    const bram = createPlayer("bram", { x: 10, y: 0, hp: 20, maxHp: 120 });
    expect(drinkFlask(flask, bram).ok).toBe(true);
    const second = drinkFlask(flask, vex);
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("empty");
    expect(vex.hp).toBe(20);
    expect(flask.charges).toBe(0);
  });

  it("refuses to drink at full HP without spending a charge", () => {
    const flask = createFlask(3);
    const vex = createPlayer("vex", { x: 0, y: 0, hp: 100, maxHp: 100 });
    const result = drinkFlask(flask, vex);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("full");
    expect(flask.charges).toBe(3);
  });

  it("cannot be used by a downed player", () => {
    const flask = createFlask(2);
    const vex = createPlayer("vex", { x: 0, y: 0, hp: 0, maxHp: 100 });
    vex.state = "soulBleed";
    const result = drinkFlask(flask, vex);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("downed");
    expect(flask.charges).toBe(2);
  });
});
