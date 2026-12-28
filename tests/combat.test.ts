import { describe, expect, it } from "vitest";
import {
  applyMark,
  createEnemy,
  shatterSlam,
  tickMarks,
} from "../src/sim/combat";

describe("Mark + Shatter", () => {
  it("applies Marked and expires it after the duration", () => {
    const enemy = createEnemy({ id: 1, x: 0, y: 0, hp: 40 });
    applyMark(enemy, 2);
    expect(enemy.marked).toBe(true);
    tickMarks([enemy], 1.5);
    expect(enemy.marked).toBe(true);
    tickMarks([enemy], 0.6);
    expect(enemy.marked).toBe(false);
  });

  it("Shatter Slam deals burst damage and stun only to Marked enemies in radius", () => {
    const marked = createEnemy({ id: 1, x: 10, y: 0, hp: 80 });
    const unmarked = createEnemy({ id: 2, x: 12, y: 0, hp: 80 });
    const farMarked = createEnemy({ id: 3, x: 200, y: 0, hp: 80 });
    applyMark(marked, 4);
    applyMark(farMarked, 4);

    const result = shatterSlam({ x: 0, y: 0 }, 40, [marked, unmarked, farMarked], {
      baseDamage: 12,
      markedBurst: 36,
      stunSeconds: 1.2,
    });

    expect(result.detonatedIds).toEqual([1]);
    expect(marked.hp).toBe(80 - 12 - 36);
    expect(marked.stunned).toBeGreaterThan(1);
    expect(marked.marked).toBe(false);
    expect(unmarked.hp).toBe(80 - 12);
    expect(unmarked.stunned).toBe(0);
    expect(farMarked.hp).toBe(80);
    expect(farMarked.marked).toBe(true);
  });

  it("does not detonate unmarked enemies even when slam hits them", () => {
    const enemy = createEnemy({ id: 7, x: 5, y: 5, hp: 30 });
    const result = shatterSlam({ x: 0, y: 0 }, 50, [enemy], {
      baseDamage: 10,
      markedBurst: 40,
      stunSeconds: 1,
    });
    expect(result.detonatedIds).toEqual([]);
    expect(enemy.hp).toBe(20);
    expect(enemy.stunned).toBe(0);
  });
});
