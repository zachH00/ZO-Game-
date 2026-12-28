import { describe, expect, it } from "vitest";
import { createEnemy } from "../src/sim/combat";
import {
  beamHitsEnemy,
  distToSegment,
  enemiesOnBeam,
  applyTetherBeam,
} from "../src/sim/tether";

describe("Tether Beam intersection", () => {
  it("measures distance from a point to a finite segment", () => {
    expect(distToSegment({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(5);
    expect(distToSegment({ x: -4, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(4);
    expect(distToSegment({ x: 5, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0);
  });

  it("hits enemies whose bodies overlap the beam between Vex and Bram", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const onBeam = createEnemy({ id: 1, x: 50, y: 6, hp: 20, radius: 10 });
    const offBeam = createEnemy({ id: 2, x: 50, y: 40, hp: 20, radius: 10 });
    const beyond = createEnemy({ id: 3, x: 140, y: 0, hp: 20, radius: 10 });

    expect(beamHitsEnemy(a, b, onBeam, 8)).toBe(true);
    expect(beamHitsEnemy(a, b, offBeam, 8)).toBe(false);
    expect(beamHitsEnemy(a, b, beyond, 8)).toBe(false);
    expect(enemiesOnBeam(a, b, [onBeam, offBeam, beyond], 8).map((e) => e.id)).toEqual([1]);
  });

  it("slices every enemy caught on the beam and ignores the rest", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 80, y: 80 };
    const hitA = createEnemy({ id: 1, x: 20, y: 20, hp: 50, radius: 12 });
    const hitB = createEnemy({ id: 2, x: 55, y: 50, hp: 50, radius: 12 });
    const miss = createEnemy({ id: 3, x: 10, y: 70, hp: 50, radius: 12 });

    const result = applyTetherBeam(a, b, [hitA, hitB, miss], 18, 10);
    expect(result.hitIds.sort()).toEqual([1, 2]);
    expect(hitA.hp).toBe(32);
    expect(hitB.hp).toBe(32);
    expect(miss.hp).toBe(50);
  });
});
