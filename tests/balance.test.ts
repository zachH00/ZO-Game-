import { describe, expect, it } from "vitest";
import { WEAPONS, type WeaponId } from "../src/sim/weapons";
import { GUN_TIERS, SWORD_TIERS, applyUpgrade, freshProgress, gunGear, levelChoices, swordGear, weaponDps } from "../src/sim/progress";
import { foePose, heroPose, swingDuration } from "../src/render/motion";
import { isShortCopy } from "../src/ux";

describe("weapon and gear balance", () => {
  it("keeps each weapon in a readable DPS band with a distinct role", () => {
    const ids: WeaponId[] = ["sword", "twinblades", "glaive", "chakrams", "rifle", "aegis", "greathammer", "halberd"];
    const dps = Object.fromEntries(ids.map((id) => [id, weaponDps(WEAPONS[id].damage, WEAPONS[id].attackCd)]));
    for (const id of ids) {
      expect(dps[id]).toBeGreaterThan(id === "chakrams" ? 26 : 28);
      expect(dps[id]).toBeLessThan(52);
    }
    expect(WEAPONS.twinblades.attackCd).toBeLessThan(WEAPONS.sword.attackCd);
    expect(WEAPONS.glaive.range).toBeGreaterThan(WEAPONS.twinblades.range);
    expect(WEAPONS.chakrams.range).toBeGreaterThan(WEAPONS.glaive.range);
    expect(WEAPONS.rifle.range).toBeGreaterThan(WEAPONS.chakrams.range);
    expect(WEAPONS.greathammer.damage).toBeGreaterThan(WEAPONS.aegis.damage);
    expect(WEAPONS.greathammer.attackCd).toBeGreaterThan(WEAPONS.halberd.attackCd);
    expect(WEAPONS.rifle.damage).toBeGreaterThanOrEqual(13);
  });

  it("ramps gear damage without a late-run spike", () => {
    for (let i = 1; i < SWORD_TIERS.length; i++) {
      expect(swordGear(i + 1).damage).toBeGreaterThan(swordGear(i).damage);
      expect(swordGear(i + 1).reach).toBeGreaterThan(swordGear(i).reach);
    }
    for (let i = 1; i < GUN_TIERS.length; i++) {
      expect(gunGear(i + 1).damage).toBeGreaterThan(gunGear(i).damage);
    }
    expect(swordGear(5).damage / swordGear(1).damage).toBeLessThan(3.1);
    expect(gunGear(5).damage / gunGear(1).damage).toBeLessThan(3.1);
    expect(swordGear(5).damage).toBeLessThan(40);
    expect(gunGear(5).damage).toBeLessThan(40);
  });

  it("offers one gear card plus two different stats on level-up", () => {
    let state = freshProgress();
    state = { ...state, level: 2, pending: 1 };
    const first = levelChoices(state);
    expect(first).toHaveLength(3);
    expect(first.filter((p) => p.id === "sword" || p.id === "gun")).toHaveLength(1);
    expect(new Set(first.map((p) => p.id)).size).toBe(3);
    for (const pick of first) {
      expect(pick.name.length).toBeLessThanOrEqual(16);
      expect(isShortCopy(pick.stat)).toBe(true);
    }
    state = applyUpgrade(state, first[0]!.id);
    state = { ...state, level: 3, pending: 1 };
    const second = levelChoices(state);
    expect(second.filter((p) => p.id === "sword" || p.id === "gun")).toHaveLength(1);
    expect(second[0]!.id).not.toBe(first[0]!.id);
  });
});

describe("readable combat animation", () => {
  const moving = { moving: true, speed: 220, dashing: false, guarding: false, swingT: 0, swinging: false, combo: 1, time: 0.4 };

  it("gives the default sword and rifle their own swing shapes", () => {
    const slash = heroPose({ id: "vex", weapon: "sword", ...moving, swinging: true, swingT: 0.45, combo: 0 });
    const shot = heroPose({ id: "bram", weapon: "rifle", ...moving, swinging: true, swingT: 0.45, combo: 1 });
    expect(slash.style).toBe("sword-slash");
    expect(shot.style).toBe("rifle-shot");
    expect(slash.slash).toBeGreaterThan(shot.slash);
    expect(swingDuration("sword")).toBeGreaterThan(swingDuration("twinblades"));
    expect(heroPose({ id: "vex", weapon: "sword", ...moving, hurt: true }).drop).toBeGreaterThan(0);
    expect(heroPose({ id: "bram", weapon: "rifle", ...moving, downed: true }).style).toBe("bram-bleed");
  });

  it("winds a sword up, smears the cut, then recovers", () => {
    const wind = heroPose({ id: "vex", weapon: "sword", ...moving, swinging: true, swingT: 0.08, combo: 0 });
    const cut = heroPose({ id: "vex", weapon: "sword", ...moving, swinging: true, swingT: 0.36, combo: 0 });
    const recover = heroPose({ id: "vex", weapon: "sword", ...moving, swinging: true, swingT: 0.92, combo: 0 });
    expect(wind.armRX).toBeLessThan(cut.armRX);
    expect(cut.slash).toBeGreaterThan(wind.slash);
    expect(cut.slash).toBeGreaterThan(recover.slash);
    const planted = heroPose({ id: "vex", weapon: "sword", ...moving, time: 0 });
    const footfall = heroPose({ id: "vex", weapon: "sword", ...moving, time: Math.PI / 22 });
    expect(footfall.bob).toBeGreaterThan(planted.bob);
  });

  it("telegraphs elite and boss attacks in the body pose", () => {
    expect(foePose("kilnSpitter", 1, 0.4, 1).style).toBe("kilnSpitter-telegraph");
    expect(foePose("solis", 1, 0.4, 1).hop).toBeGreaterThan(foePose("solis", 1, 0, 1).hop);
    expect(foePose("umbra", 1, 0.4, 1).lantern).toBeGreaterThan(0);
    expect(foePose("cinderWarden", 1, 0.5, 1).lean).toBeGreaterThan(foePose("cinderWarden", 1, 0, 1).lean);
  });
});
