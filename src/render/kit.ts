import * as THREE from "three";
import { detailMaps } from "./textures";

let DETAIL: ReturnType<typeof detailMaps> | null = null;

function details(): ReturnType<typeof detailMaps> | null {
  if (typeof document === "undefined") return null;
  if (!DETAIL) {
    DETAIL = detailMaps();
    DETAIL.normalMap.userData.shared = true;
    DETAIL.roughnessMap.userData.shared = true;
  }
  return DETAIL;
}

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 16, 12),
  sphereHi: new THREE.SphereGeometry(1, 24, 18),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.12, 8, 24),
  crescent: new THREE.TorusGeometry(1, 0.16, 8, 18, Math.PI * 1.2),
  ring: new THREE.RingGeometry(0.72, 1, 32),
  circle: new THREE.CircleGeometry(1, 32),
  plane: new THREE.PlaneGeometry(1, 1),
  octa: new THREE.OctahedronGeometry(1, 0),
  icosa: new THREE.IcosahedronGeometry(1, 0),
  capsule: new THREE.CapsuleGeometry(0.45, 0.7, 4, 10),
  hex: new THREE.CylinderGeometry(1, 1, 0.12, 6),
};

for (const g of Object.values(GEO)) g.userData.shared = true;

export function std(opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const d = details();
  return new THREE.MeshStandardMaterial({
    roughness: 0.72,
    metalness: 0.12,
    envMapIntensity: 0.92,
    normalMap: opts.normalMap ?? d?.normalMap,
    roughnessMap: opts.roughnessMap ?? d?.roughnessMap,
    normalScale: opts.normalScale ?? new THREE.Vector2(0.42, 0.42),
    ...opts,
  });
}

export function glow(color: string, intensity = 1.4, opacity = 1): THREE.MeshStandardMaterial {
  const sheer = opacity < 0.95;
  const emissiveIntensity = sheer
    ? Math.min(2.35, Math.max(1.45, intensity * 1.05))
    : Math.min(4, Math.max(2.5, intensity * 1.35));
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity,
    roughness: 0.28,
    metalness: 0.2,
    envMapIntensity: 0.55,
    transparent: sheer,
    opacity: sheer ? Math.min(opacity, 0.78) : opacity,
  });
  mat.userData.bloomSource = true;
  return mat;
}

export function put(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  cast = true,
): THREE.Mesh {
  if (!geo.getAttribute("color")) {
    const count = geo.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    colors.fill(1);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function disposeTree(root: THREE.Object3D, disposeShared = false): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.Points).isPoints && !(obj as THREE.Line).isLine && !(obj as THREE.Sprite).isSprite) return;
    const geom = (mesh as THREE.Mesh).geometry;
    if (geom && (disposeShared || !geom.userData.shared)) geom.dispose();
    const mat = (mesh as THREE.Mesh).material;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      if (!m) continue;
      if (!disposeShared && m.userData.shared) continue;
      const stdMat = m as THREE.MeshStandardMaterial;
      if (stdMat.map && (disposeShared || !stdMat.map.userData.shared)) stdMat.map.dispose();
      if (stdMat.normalMap && (disposeShared || !stdMat.normalMap.userData.shared)) stdMat.normalMap.dispose();
      if (stdMat.roughnessMap && (disposeShared || !stdMat.roughnessMap.userData.shared)) stdMat.roughnessMap.dispose();
      m.dispose();
    }
  });
}

export function clearGroup(group: THREE.Group): void {
  while (group.children.length) {
    const child = group.children[0]!;
    group.remove(child);
    disposeTree(child);
  }
}
