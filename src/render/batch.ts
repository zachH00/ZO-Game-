import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const MIN_INSTANCE = 2;

export function pillarSignature(pillars: { x: number; y: number; r: number; h: number }[]): string {
  return pillars.map((p) => `${p.x},${p.y},${p.r},${p.h}`).join("|");
}

export function sceneCacheKey(biome: string, sanctuary: boolean, pillars: { x: number; y: number; r: number; h: number }[]): string {
  return `${sanctuary ? "sanctuary" : biome}:${pillarSignature(pillars)}`;
}

function materialKey(mat: THREE.Material): string {
  return mat.uuid;
}

function meshKey(mesh: THREE.Mesh): string {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return `${mesh.geometry.uuid}|${mat ? materialKey(mat) : "none"}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.visible ? 1 : 0}`;
}

function isBatchable(mesh: THREE.Mesh, dynamic: Set<THREE.Object3D>, root: THREE.Object3D): boolean {
  if (!mesh.isMesh || mesh instanceof THREE.InstancedMesh) return false;
  if (mesh.userData.inkHull) return false;
  if (Array.isArray(mesh.material)) return false;
  let node: THREE.Object3D | null = mesh;
  while (node && node !== root) {
    if (dynamic.has(node) || node.userData.dynamic) return false;
    node = node.parent;
  }
  return node === root || mesh === root;
}

function collectMeshes(root: THREE.Object3D, dynamic: Set<THREE.Object3D>): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (isBatchable(mesh, dynamic, root)) meshes.push(mesh);
  });
  return meshes;
}

function bakeGeometry(mesh: THREE.Mesh, inverseRoot: THREE.Matrix4): THREE.BufferGeometry {
  const cloned = mesh.geometry.clone();
  const geo = cloned.index ? cloned.toNonIndexed() : cloned;
  if (geo !== cloned) cloned.dispose();
  const rel = new THREE.Matrix4().copy(inverseRoot).multiply(mesh.matrixWorld);
  geo.applyMatrix4(rel);
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  if (!geo.getAttribute("uv")) {
    const count = geo.getAttribute("position").count;
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

function compatible(geos: THREE.BufferGeometry[]): boolean {
  if (!geos.length) return false;
  const indexed = geos[0]!.index !== null;
  const names = Object.keys(geos[0]!.attributes).sort().join(",");
  return geos.every((g) => (g.index !== null) === indexed && Object.keys(g.attributes).sort().join(",") === names);
}

export function batchStaticMeshes(root: THREE.Object3D, dynamic: Iterable<THREE.Object3D> = [], mergeOnly = false): { before: number; after: number } {
  const skip = new Set(dynamic);
  const meshes = collectMeshes(root, skip);
  const before = meshes.length;
  if (before < 2) return { before, after: before };

  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const instanceGroups = new Map<string, THREE.Mesh[]>();
  for (const mesh of meshes) {
    const key = meshKey(mesh);
    const list = instanceGroups.get(key) ?? [];
    list.push(mesh);
    instanceGroups.set(key, list);
  }

  const leftover: THREE.Mesh[] = [];
  const dummy = new THREE.Object3D();
  for (const group of instanceGroups.values()) {
    if (mergeOnly || group.length < MIN_INSTANCE) {
      leftover.push(...group);
      continue;
    }
    const proto = group[0]!;
    const inst = new THREE.InstancedMesh(proto.geometry, proto.material, group.length);
    inst.castShadow = proto.castShadow;
    inst.receiveShadow = proto.receiveShadow;
    inst.frustumCulled = true;
    inst.userData.batched = true;
    for (let i = 0; i < group.length; i++) {
      const mesh = group[i]!;
      const rel = new THREE.Matrix4().copy(inverseRoot).multiply(mesh.matrixWorld);
      dummy.matrix.copy(rel);
      dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      mesh.parent?.remove(mesh);
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  const mergeGroups = new Map<string, THREE.Mesh[]>();
  for (const mesh of leftover) {
    const mat = mesh.material as THREE.Material;
    const key = `${materialKey(mat)}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.visible ? 1 : 0}`;
    const list = mergeGroups.get(key) ?? [];
    list.push(mesh);
    mergeGroups.set(key, list);
  }

  for (const group of mergeGroups.values()) {
    if (group.length < 2) continue;
    const baked = group.map((mesh) => bakeGeometry(mesh, inverseRoot));
    if (!compatible(baked)) {
      for (const geo of baked) geo.dispose();
      continue;
    }
    const merged = mergeGeometries(baked, false);
    for (const geo of baked) geo.dispose();
    if (!merged) continue;
    merged.userData.batched = true;
    const proto = group[0]!;
    const mesh = new THREE.Mesh(merged, proto.material);
    mesh.castShadow = proto.castShadow;
    mesh.receiveShadow = proto.receiveShadow;
    mesh.visible = proto.visible;
    mesh.userData.batched = true;
    root.add(mesh);
    for (const src of group) src.parent?.remove(src);
  }

  let after = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) after += 1;
  });
  return { before, after };
}

export function markDynamic(obj: THREE.Object3D | undefined | null): void {
  if (obj) obj.userData.dynamic = true;
}

function texId(tex: THREE.Texture | null | undefined): string {
  return tex ? tex.uuid : "-";
}

export function materialFingerprint(mat: THREE.Material): string {
  const std = mat as THREE.MeshStandardMaterial;
  const basic = mat as THREE.MeshBasicMaterial;
  return [
    mat.type,
    std.color?.getHexString?.() ?? "",
    std.emissive?.getHexString?.() ?? "",
    std.emissiveIntensity ?? "",
    std.roughness ?? "",
    std.metalness ?? "",
    mat.opacity,
    mat.transparent ? 1 : 0,
    mat.depthWrite ? 1 : 0,
    mat.side,
    texId(std.map ?? basic.map),
    texId(std.normalMap),
    texId(std.roughnessMap),
    texId(std.emissiveMap),
    texId(std.metalnessMap),
    mat.userData.instanceFade ? "fade" : "",
  ].join("|");
}

export function shareMaterials(root: THREE.Object3D, cache = new Map<string, THREE.Material>()): Map<string, THREE.Material> {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material) return;
    if (mesh.userData.dynamic || mesh.material.userData.instanceFade) return;
    const key = materialFingerprint(mesh.material);
    const hit = cache.get(key);
    if (hit) mesh.material = hit;
    else cache.set(key, mesh.material);
  });
  return cache;
}
