import * as THREE from "three";

const GLOW_CAP = 1.12;
const BASIC_LUMA_CAP = 0.78;

export function capGlow(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.Sprite).isSprite && !(obj as THREE.Points).isPoints) return;
    const mats = materialsOf(mesh);
    for (const mat of mats) capMaterial(mat);
  });
}

function capMaterial(mat: THREE.Material): void {
  if (mat.userData.bloomSource) return;
  const std = mat as THREE.MeshStandardMaterial;
  if (std.isMeshStandardMaterial || (mat as THREE.MeshToonMaterial).isMeshToonMaterial || (mat as THREE.MeshLambertMaterial).isMeshLambertMaterial) {
    let next = Math.min(std.emissiveIntensity, GLOW_CAP);
    const luma = emissiveLuma(std);
    if (luma > 0.82) next = Math.min(next, 0.92);
    std.emissiveIntensity = next;
    if (std.emissive && luma > 0.88 && !mat.userData.emissiveCapped) {
      std.emissive.multiplyScalar(0.78 / luma);
      mat.userData.emissiveCapped = true;
    }
  }
  const basic = mat as THREE.MeshBasicMaterial;
  if (basic.isMeshBasicMaterial && basic.color) {
    const hex = basic.color.getHex();
    if (mat.userData.cappedFrom !== hex) {
      const luma = basic.color.r * 0.2126 + basic.color.g * 0.7152 + basic.color.b * 0.0722;
      if (luma > BASIC_LUMA_CAP) basic.color.multiplyScalar(BASIC_LUMA_CAP / luma);
      mat.userData.cappedFrom = basic.color.getHex();
    }
    if (basic.transparent && basic.opacity > 0.62) basic.opacity = 0.62;
  }
  if (mat.blending === THREE.AdditiveBlending && !mat.userData.keepGlow) {
    const color = (mat as THREE.MeshBasicMaterial).color;
    const luma = color ? color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722 : 0.5;
    const cap = luma > 0.7 ? 0.34 : 0.46;
    if (mat.opacity > cap) mat.opacity = cap;
  }
}

export function tameAbilityRings(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const type = mesh.geometry?.type ?? "";
    if (type !== "RingGeometry" && type !== "TorusGeometry") return;
    if (!mesh.material || Array.isArray(mesh.material)) return;
    const mat = mesh.material;
    if (mat.blending === THREE.AdditiveBlending) {
      mat.blending = THREE.NormalBlending;
      mat.transparent = true;
      mat.needsUpdate = true;
    }
    if (mat.opacity > 0.58) mat.opacity = 0.58;
    const std = mat as THREE.MeshStandardMaterial;
    if ((std.isMeshStandardMaterial || (mat as THREE.MeshToonMaterial).isMeshToonMaterial) && std.emissiveIntensity > 1.8) std.emissiveIntensity = 1.8;
  });
}

function emissiveLuma(mat: THREE.MeshStandardMaterial | THREE.MeshToonMaterial | THREE.MeshLambertMaterial): number {
  if (!mat.emissive) return 0;
  return mat.emissive.r * 0.2126 + mat.emissive.g * 0.7152 + mat.emissive.b * 0.0722;
}

export function softenFloorMaps(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry;
    const plane = geo?.type === "PlaneGeometry" || geo?.type === "CircleGeometry";
    if (!plane) return;
    for (const mat of materialsOf(mesh)) {
      const std = mat as THREE.MeshStandardMaterial;
      softenTexture(std.map, 0.85, 0.42);
      softenTexture(std.emissiveMap, 1.45, 0.18);
      softenTexture((mat as THREE.MeshBasicMaterial).map, 0.7, 0.5);
    }
  });
}

function softenTexture(tex: THREE.Texture | null | undefined, blurPx: number, keep: number): void {
  if (!tex || tex.userData.softened) return;
  const img = tex.image as HTMLCanvasElement | undefined;
  if (!img || typeof img.getContext !== "function") {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(tex.anisotropy, 8);
    tex.needsUpdate = true;
    tex.userData.softened = true;
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.filter = `blur(${blurPx}px)`;
  g.drawImage(img, 0, 0);
  g.filter = "none";
  g.globalAlpha = keep;
  g.drawImage(img, 0, 0);
  tex.image = canvas;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(tex.anisotropy, 8);
  tex.needsUpdate = true;
  tex.userData.softened = true;
}

export function trimOverdraw(root: THREE.Object3D, tier: "low" | "medium" | "high"): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!mat) return;
      const basic = mat as THREE.MeshBasicMaterial;
      const large = isLargePlane(mesh);
      if (large && mat.transparent && !mesh.userData.keepGlow && !mat.userData.keepGlow) {
        if (mesh.userData.baseVisible === undefined) mesh.userData.baseVisible = mesh.visible;
        const hide = tier === "low" && basic.opacity <= 0.9 && !basic.map;
        mesh.visible = !!mesh.userData.baseVisible && !hide;
        if (basic.isMeshBasicMaterial && basic.map) {
          if (mat.userData.baseOpacity === undefined) mat.userData.baseOpacity = basic.opacity;
          const base = mat.userData.baseOpacity as number;
          basic.opacity = tier === "low" ? Math.min(base, 0.42) : tier === "medium" ? Math.min(base, 0.55) : Math.min(base, 0.68);
        }
        mesh.renderOrder = -1;
      }
    }
    const points = obj as THREE.Points;
    if (points.isPoints) {
      const mat = points.material as THREE.PointsMaterial;
      if (points.userData.baseVisible === undefined) points.userData.baseVisible = points.visible;
      if (mat.userData.baseOpacity === undefined) mat.userData.baseOpacity = mat.opacity;
      if (mat.userData.baseSize === undefined) mat.userData.baseSize = mat.size;
      points.visible = !!points.userData.baseVisible && tier !== "low";
      mat.opacity = tier === "medium" ? Math.min(mat.userData.baseOpacity as number, 0.42) : (mat.userData.baseOpacity as number);
      mat.size = tier === "medium" ? Math.min(mat.userData.baseSize as number, 5) : (mat.userData.baseSize as number);
    }
  });
}

function isLargePlane(mesh: THREE.Mesh): boolean {
  const geo = mesh.geometry;
  if (!geo) return false;
  if (geo.type !== "PlaneGeometry" && geo.type !== "CircleGeometry") return false;
  mesh.geometry.computeBoundingSphere();
  const r = mesh.geometry.boundingSphere?.radius ?? 0;
  const scale = Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z);
  return r * scale > 80;
}

const lambertCache = new WeakMap<THREE.Material, THREE.MeshLambertMaterial>();
const richCache = new WeakMap<THREE.Material, THREE.Material>();

export function applyMaterialCost(root: THREE.Object3D, cheap: boolean): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material) return;
    if (mesh.userData.dynamic) return;
    if (cheap) {
      const current = mesh.material;
      if ((current as THREE.MeshLambertMaterial).isMeshLambertMaterial) return;
      const std = current as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return;
      let lambert = lambertCache.get(std);
      if (!lambert) {
        lambert = toLambert(std);
        lambertCache.set(std, lambert);
        richCache.set(lambert, std);
      }
      mesh.material = lambert;
    } else {
      const rich = richCache.get(mesh.material);
      if (rich) mesh.material = rich;
    }
  });
}

function toLambert(std: THREE.MeshStandardMaterial): THREE.MeshLambertMaterial {
  const lambert = new THREE.MeshLambertMaterial({
    color: std.color,
    map: std.map,
    emissive: std.emissive,
    emissiveMap: std.emissiveMap,
    emissiveIntensity: Math.min(std.emissiveIntensity, GLOW_CAP),
    transparent: std.transparent,
    opacity: std.opacity,
    side: std.side,
    depthWrite: std.depthWrite,
    alphaTest: std.alphaTest,
  });
  lambert.userData.shared = std.userData.shared;
  return lambert;
}

export class BlobShadows {
  readonly root = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private geo = new THREE.CircleGeometry(1, 22);
  private map = blobTexture();
  private mat = new THREE.MeshBasicMaterial({
    color: 0x020104,
    map: this.map,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });

  constructor() {
    this.root.name = "blobShadows";
    this.geo.userData.shared = true;
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, 24);
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.root.add(this.mesh);
  }

  setEnabled(on: boolean): void {
    this.root.visible = on;
  }

  sync(spots: { x: number; z: number; r: number }[]): void {
    if (!this.root.visible) {
      this.mesh.count = 0;
      return;
    }
    const n = Math.min(spots.length, 24);
    for (let i = 0; i < n; i++) {
      const spot = spots[i]!;
      this.dummy.position.set(spot.x, 0.14, spot.z);
      this.dummy.scale.set(spot.r * 4.15, spot.r * 3.15, 1);
      this.dummy.rotation.set(-Math.PI / 2, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function blobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const gradient = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(0.42, "rgba(0,0,0,1)");
  gradient.addColorStop(0.7, "rgba(0,0,0,0.88)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

function materialsOf(obj: THREE.Object3D): THREE.Material[] {
  const mesh = obj as THREE.Mesh;
  const mat = mesh.material;
  if (!mat) return [];
  return Array.isArray(mat) ? mat : [mat];
}
