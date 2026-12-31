import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { glow } from "../src/render/kit";
import { capGlow } from "../src/render/polish";
import { loadShakeScale, saveShakeScale } from "../src/render/look";

describe("renderer polish", () => {
  it("caps bright glow without darkening the same material every call", () => {
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 2.6 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    capGlow(mesh);
    const once = mat.emissiveIntensity;
    capGlow(mesh);
    expect(once).toBeLessThanOrEqual(1.12);
    expect(mat.emissiveIntensity).toBe(once);
  });

  it("leaves marked light sources and abilities bright enough to bloom", () => {
    const mat = new THREE.MeshStandardMaterial({ color: "#ffb060", emissive: "#ffb060", emissiveIntensity: 3.2 });
    mat.userData.bloomSource = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    capGlow(mesh);
    expect(mat.emissiveIntensity).toBe(3.2);
  });

  it("marks glow materials as bloom sources and keeps sheer VFX from blowing out", () => {
    const lamp = glow("#ffb060", 2.1);
    const ring = glow("#ff5a78", 1.8, 0.85);
    expect(lamp.userData.bloomSource).toBe(true);
    expect(lamp.emissiveIntensity).toBeGreaterThanOrEqual(2.5);
    expect(lamp.emissiveIntensity).toBeLessThanOrEqual(4);
    expect(ring.userData.bloomSource).toBe(true);
    expect(ring.emissiveIntensity).toBeLessThan(2.4);
    expect(ring.opacity).toBeLessThanOrEqual(0.78);
  });

  it("persists the player shake scale", () => {
    const data: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => {
        data[key] = value;
      },
    };
    expect(loadShakeScale(storage)).toBe(1);
    saveShakeScale(0.4, storage);
    expect(loadShakeScale(storage)).toBe(0.4);
  });
});
