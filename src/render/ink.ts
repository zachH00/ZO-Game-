import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

let RAMP: THREE.DataTexture | null = null;

/** Three-band painterly ramp: ink shadow, mid, warm light. */
export function toonRamp(): THREE.DataTexture {
  if (RAMP) return RAMP;
  const data = new Uint8Array([
    8, 6, 10, 255,
    8, 6, 10, 255,
    96, 72, 68, 255,
    96, 72, 68, 255,
    228, 204, 180, 255,
    255, 248, 232, 255,
  ]);
  const tex = new THREE.DataTexture(data, 6, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  RAMP = tex;
  return tex;
}

const HULL_MAT = new THREE.MeshBasicMaterial({
  color: 0x050308,
  side: THREE.BackSide,
});
HULL_MAT.userData.shared = true;
HULL_MAT.userData.inkHull = true;

export function applyToonShading(root: THREE.Object3D): void {
  const ramp = toonRamp();
  const converted = new Map<THREE.Material, THREE.MeshToonMaterial>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
    if (mesh.userData.inkHull) return;
    const current = mesh.material;
    if ((current as THREE.MeshToonMaterial).isMeshToonMaterial) {
      (current as THREE.MeshToonMaterial).gradientMap = ramp;
      return;
    }
    const std = current as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) return;
    let toon = converted.get(std);
    if (!toon) {
      toon = new THREE.MeshToonMaterial({
        color: std.color,
        map: std.map,
        emissive: std.emissive,
        emissiveIntensity: std.emissiveIntensity,
        emissiveMap: std.emissiveMap,
        gradientMap: ramp,
        transparent: std.transparent,
        opacity: std.opacity,
        side: std.side,
        depthWrite: std.depthWrite,
        alphaTest: std.alphaTest,
      });
      toon.userData = { ...std.userData, toon: true };
      converted.set(std, toon);
    }
    mesh.material = toon;
  });
}

function bakeHull(mesh: THREE.Mesh, inverseRoot: THREE.Matrix4, thickness: number): THREE.BufferGeometry | null {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  if (!src.getAttribute("normal")) src.computeVertexNormals();
  const pos = src.getAttribute("position");
  const nrm = src.getAttribute("normal");
  if (!pos || !nrm) {
    src.dispose();
    return null;
  }
  const rel = new THREE.Matrix4().copy(inverseRoot).multiply(mesh.matrixWorld);
  const normalMat = new THREE.Matrix3().getNormalMatrix(rel);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(rel);
    n.fromBufferAttribute(nrm, i).applyMatrix3(normalMat).normalize();
    v.addScaledVector(n, thickness);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", pos.clone());
  geo.setAttribute("normal", nrm.clone());
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  src.dispose();
  return geo;
}

function addMergedHull(root: THREE.Object3D, thickness: number, skip: THREE.Object3D[] = []): void {
  if (root.userData.inkMerged) return;
  const skipSet = new Set(skip);
  root.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const baked: THREE.BufferGeometry[] = [];
  root.traverse((obj) => {
    if (obj !== root) {
      let node: THREE.Object3D | null = obj;
      while (node && node !== root) {
        if (skipSet.has(node) || node.userData.dynamic) return;
        node = node.parent;
      }
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.inkHull || mesh.userData.noInk || mesh.userData.dynamic) return;
    if (mesh instanceof THREE.InstancedMesh) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || mat.transparent) return;
    const hull = bakeHull(mesh, inverseRoot, thickness);
    if (hull) baked.push(hull);
  });
  if (!baked.length) return;
  const merged = baked.length === 1 ? baked[0]! : mergeGeometries(baked, false);
  if (baked.length > 1) for (const geo of baked) geo.dispose();
  if (!merged) return;
  const hull = new THREE.Mesh(merged, HULL_MAT);
  hull.userData.inkHull = true;
  hull.userData.noInk = true;
  hull.castShadow = false;
  hull.receiveShadow = false;
  root.add(hull);
  root.userData.inkMerged = true;
}

export function inkHero(rig: {
  root: THREE.Object3D;
  body: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  cloak: THREE.Object3D;
  weaponL: THREE.Object3D;
  weaponR: THREE.Object3D;
}): void {
  applyToonShading(rig.root);
  const held = [rig.cloak, rig.legL, rig.legR];
  for (const part of held) part.userData.dynamic = false;
  addMergedHull(rig.body, 0.78, [rig.weaponL, rig.weaponR, rig.armL, rig.armR]);
  for (const part of held) part.userData.dynamic = true;
  addMergedHull(rig.armL, 0.58, [rig.weaponL]);
  addMergedHull(rig.armR, 0.58, [rig.weaponR]);
  refreshWeaponInk(rig);
  rig.root.userData.inked = true;
}

export function inkFoe(root: THREE.Object3D, core?: THREE.Object3D): void {
  applyToonShading(root);
  const skip: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj === root || obj === core) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) {
      if ((obj as THREE.Sprite).isSprite) skip.push(obj);
      return;
    }
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (mat?.transparent || mesh.userData.noInk) skip.push(mesh);
  });
  addMergedHull(root, 0.72, skip);
}

export function refreshWeaponInk(rig: { weaponL: THREE.Object3D; weaponR: THREE.Object3D }): void {
  for (const weapon of [rig.weaponL, rig.weaponR]) {
    for (const child of [...weapon.children]) {
      if (!child.userData.inkHull) continue;
      weapon.remove(child);
      (child as THREE.Mesh).geometry?.dispose();
    }
    weapon.userData.inkMerged = false;
    const visibleKids = weapon.children.filter((child) => child.visible);
    if (!visibleKids.length) continue;
    addMergedHull(weapon, 0.42);
  }
}
