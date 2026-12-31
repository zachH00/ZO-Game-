import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { capGlow } from "../src/render/polish";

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
});
