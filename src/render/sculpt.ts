import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function lathe(profile: [number, number][], segments = 18): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(Math.max(0.04, x), y)),
    segments,
  );
}

export function clothSheet(width: number, height: number, segsX = 8, segsY = 10, fold = 0.18): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segsX, segsY);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = x / width + 0.5;
    const v = y / height + 0.5;
    const hang = 1 - v;
    pos.setZ(i, Math.sin(u * Math.PI * 3) * fold * hang + Math.sin(v * Math.PI * 2) * fold * 0.35);
    pos.setX(i, x * (1 - hang * 0.08));
  }
  geo.computeVertexNormals();
  paintVertexAo(geo, 0.7);
  return geo;
}

export function paintVertexAo(geo: THREE.BufferGeometry, floor = 0.62): void {
  const pos = geo.getAttribute("position");
  if (!pos) return;
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return;
  const colors = new Float32Array(pos.count * 3);
  const span = Math.max(0.001, box.max.y - box.min.y);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - box.min.y) / span;
    const ao = floor + (1 - floor) * t;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

export function mergeStaticMeshes(root: THREE.Object3D, skip: THREE.Object3D[] = []): void {
  const skipSet = new Set(skip);
  const groups = new Map<string, THREE.Mesh[]>();
  for (const child of [...root.children]) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || skipSet.has(mesh) || mesh.userData.dynamic || mesh.userData.inkHull) continue;
    if (Array.isArray(mesh.material) || !mesh.material) continue;
    const key = `${mesh.material.uuid}|${mesh.castShadow ? 1 : 0}`;
    const list = groups.get(key) ?? [];
    list.push(mesh);
    groups.set(key, list);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const baked = list.map((mesh) => {
      mesh.updateMatrix();
      const cloned = mesh.geometry.clone();
      const geo = cloned.index ? cloned.toNonIndexed() : cloned;
      if (geo !== cloned) cloned.dispose();
      geo.applyMatrix4(mesh.matrix);
      if (!geo.getAttribute("normal")) geo.computeVertexNormals();
      if (!geo.getAttribute("uv")) {
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.getAttribute("position").count * 2), 2));
      }
      if (!geo.getAttribute("color")) {
        const count = geo.getAttribute("position").count;
        const colors = new Float32Array(count * 3);
        colors.fill(1);
        geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      }
      return geo;
    });
    const merged = mergeGeometries(baked, false);
    for (const geo of baked) geo.dispose();
    if (!merged) continue;
    const proto = list[0]!;
    const mesh = new THREE.Mesh(merged, proto.material);
    mesh.castShadow = proto.castShadow;
    mesh.receiveShadow = proto.receiveShadow;
    root.add(mesh);
    for (const src of list) root.remove(src);
  }
}

export const SCULPT = {
  vexTorso: lathe(
    [
      [0.2, 0],
      [2.4, 0.4],
      [2.8, 3.2],
      [2.2, 6.4],
      [2.6, 9.2],
      [3.4, 12.4],
      [3.1, 14.6],
      [1.6, 16.2],
      [0.3, 16.6],
    ],
    16,
  ),
  bramTorso: lathe(
    [
      [0.3, 0],
      [5.4, 0.5],
      [6.2, 3.4],
      [5.8, 6.8],
      [6.6, 10.2],
      [7.1, 13.4],
      [6.4, 15.6],
      [3.2, 17.2],
      [0.4, 17.6],
    ],
    16,
  ),
  vexHead: lathe(
    [
      [0.2, 0],
      [2.6, 0.6],
      [3.5, 2.4],
      [3.7, 4.4],
      [3.2, 6.2],
      [1.8, 7.4],
      [0.2, 7.8],
    ],
    16,
  ),
  bramHelm: lathe(
    [
      [0.3, 0],
      [4.6, 0.4],
      [5.2, 2.2],
      [5.0, 4.4],
      [4.2, 6.2],
      [2.4, 7.4],
      [0.3, 7.8],
    ],
    14,
  ),
  limb: lathe(
    [
      [0.15, 0],
      [0.72, 0.3],
      [0.82, 1.6],
      [0.7, 3.4],
      [0.78, 5.2],
      [0.55, 6.4],
      [0.18, 6.7],
    ],
    12,
  ),
  pauldron: lathe(
    [
      [0.2, 0],
      [1.8, 0.3],
      [2.2, 1.1],
      [1.6, 1.8],
      [0.3, 2.1],
    ],
    12,
  ),
  boot: lathe(
    [
      [0.2, 0],
      [1.1, 0.2],
      [1.25, 1.1],
      [1.05, 2.2],
      [0.4, 2.8],
    ],
    12,
  ),
  foeHunch: lathe(
    [
      [0.3, 0],
      [3.4, 0.6],
      [4.2, 3.4],
      [3.6, 6.8],
      [4.4, 9.6],
      [3.2, 12.2],
      [1.4, 13.6],
      [0.3, 14.0],
    ],
    14,
  ),
  foePot: lathe(
    [
      [0.3, 0],
      [5.6, 0.5],
      [7.2, 3.2],
      [7.6, 6.4],
      [6.4, 9.2],
      [4.2, 11.4],
      [1.6, 12.6],
      [0.3, 13.0],
    ],
    14,
  ),
  foeArmor: lathe(
    [
      [0.3, 0],
      [4.4, 0.4],
      [5.2, 4.2],
      [5.0, 8.6],
      [5.6, 12.4],
      [4.6, 15.6],
      [2.2, 17.4],
      [0.3, 17.8],
    ],
    14,
  ),
  foeWisp: lathe(
    [
      [0.2, 0],
      [2.2, 0.5],
      [2.8, 4.4],
      [2.4, 9.2],
      [2.9, 13.6],
      [1.8, 16.8],
      [0.3, 17.4],
    ],
    12,
  ),
  bossBulk: lathe(
    [
      [0.4, 0],
      [10.4, 0.8],
      [13.2, 4.6],
      [12.4, 9.2],
      [13.8, 13.6],
      [11.2, 17.4],
      [6.4, 20.2],
      [0.5, 21.0],
    ],
    16,
  ),
};
