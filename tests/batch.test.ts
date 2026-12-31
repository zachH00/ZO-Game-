import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { materialFingerprint, pillarSignature, sceneCacheKey } from "../src/render/batch";

describe("scene cache keys", () => {
  it("reuses the same floor layout across rooms with identical pillars", () => {
    const pillars = [
      { x: 340, y: 240, r: 28, h: 70 },
      { x: 940, y: 250, r: 28, h: 70 },
    ];
    expect(sceneCacheKey("kiln", false, pillars)).toBe(sceneCacheKey("kiln", false, pillars.map((p) => ({ ...p }))));
    expect(sceneCacheKey("kiln", false, pillars)).not.toBe(sceneCacheKey("kiln", false, []));
    expect(sceneCacheKey("sanctuary", true, pillars)).not.toBe(sceneCacheKey("kiln", false, pillars));
    expect(pillarSignature([])).toBe("");
  });

  it("treats matching standard materials as shareable", () => {
    const a = new THREE.MeshStandardMaterial({ color: "#c45a28", roughness: 0.7, metalness: 0.1 });
    const b = new THREE.MeshStandardMaterial({ color: "#c45a28", roughness: 0.7, metalness: 0.1 });
    const c = new THREE.MeshStandardMaterial({ color: "#224466", roughness: 0.7, metalness: 0.1 });
    expect(materialFingerprint(a)).toBe(materialFingerprint(b));
    expect(materialFingerprint(a)).not.toBe(materialFingerprint(c));
  });
});
