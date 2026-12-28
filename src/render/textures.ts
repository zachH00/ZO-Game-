import * as THREE from "three";

export interface SurfaceMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

function canvas(size: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("2D canvas unavailable");
  return { c, g };
}

function tex(c: HTMLCanvasElement, repeatX: number, repeatY: number, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function noise(g: CanvasRenderingContext2D, size: number, alpha: number, tint: string): void {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * alpha;
    d[i] = Math.max(0, Math.min(255, d[i]! + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1]! + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2]! + n));
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = tint;
  g.globalAlpha = 0.08;
  g.fillRect(0, 0, size, size);
  g.globalAlpha = 1;
}

function roughnessFrom(src: HTMLCanvasElement, invert = false): HTMLCanvasElement {
  const { c, g } = canvas(src.width);
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i]! * 0.3 + d[i + 1]! * 0.5 + d[i + 2]! * 0.2) / 255;
    const r = invert ? lum : 1 - lum * 0.65;
    const v = Math.floor(r * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function normalFrom(src: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const size = src.width;
  const { c, g } = canvas(size);
  const srcG = src.getContext("2d")!;
  const srcData = srcG.getImageData(0, 0, size, size).data;
  const out = g.createImageData(size, size);
  const h = (x: number, y: number) => {
    const xx = (x + size) % size;
    const yy = (y + size) % size;
    const i = (yy * size + xx) * 4;
    return (srcData[i]! * 0.3 + srcData[i + 1]! * 0.5 + srcData[i + 2]! * 0.2) / 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const nz = 1;
      const len = Math.hypot(dx, dy, nz) || 1;
      const i = (y * size + x) * 4;
      out.data[i] = Math.floor(((-dx / len) * 0.5 + 0.5) * 255);
      out.data[i + 1] = Math.floor(((-dy / len) * 0.5 + 0.5) * 255);
      out.data[i + 2] = Math.floor(((nz / len) * 0.5 + 0.5) * 255);
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

function mapsFrom(albedo: HTMLCanvasElement, repeatX: number, repeatY: number, invertRough = false): SurfaceMaps {
  return {
    map: tex(albedo, repeatX, repeatY, true),
    roughnessMap: tex(roughnessFrom(albedo, invertRough), repeatX, repeatY, false),
    normalMap: tex(normalFrom(albedo), repeatX, repeatY, false),
  };
}

export function stoneTiles(opts: {
  base: string;
  grout: string;
  accent: string;
  crack: string;
  rune: string;
  vein?: string;
  gold?: string;
}): SurfaceMaps {
  const size = 512;
  const { c, g } = canvas(size);
  g.fillStyle = opts.grout;
  g.fillRect(0, 0, size, size);
  const tile = 128;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const inset = 5;
      const shade = ((x + y) / tile) % 2 === 0 ? 0 : 8;
      g.fillStyle = opts.base;
      g.fillRect(x + inset, y + inset, tile - inset * 2, tile - inset * 2);
      g.fillStyle = `rgba(255,255,255,${0.04 + shade / 400})`;
      g.fillRect(x + inset, y + inset, tile - inset * 2, 10);
      g.strokeStyle = opts.accent;
      g.globalAlpha = 0.18;
      g.strokeRect(x + inset + 8, y + inset + 8, tile - inset * 2 - 16, tile - inset * 2 - 16);
      g.globalAlpha = 1;
    }
  }
  g.strokeStyle = opts.crack;
  g.lineWidth = 1.1;
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    let x = 20 + Math.random() * (size - 40);
    let y = 20 + Math.random() * (size - 40);
    g.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (Math.random() - 0.5) * 28;
      y += (Math.random() - 0.5) * 28;
      g.lineTo(x, y);
    }
    g.globalAlpha = 0.22;
    g.stroke();
    g.globalAlpha = 1;
  }
  if (opts.vein) {
    g.strokeStyle = opts.vein;
    g.lineWidth = 2.2;
    g.globalAlpha = 0.28;
    g.beginPath();
    g.moveTo(0, size * 0.5);
    g.lineTo(size, size * 0.5);
    g.moveTo(size * 0.5, 0);
    g.lineTo(size * 0.5, size);
    g.stroke();
    g.globalAlpha = 1;
  }
  if (opts.gold) {
    g.strokeStyle = opts.gold;
    g.lineWidth = 3;
    g.globalAlpha = 0.4;
    g.strokeRect(10, 10, size - 20, size - 20);
    g.globalAlpha = 1;
  }
  noise(g, size, 0.08, opts.base);
  return mapsFrom(c, 6, 3.4);
}

export function medallionTexture(accent: string, gold: string): THREE.CanvasTexture {
  const size = 512;
  const { c, g } = canvas(size);
  g.clearRect(0, 0, size, size);
  g.strokeStyle = gold;
  g.lineWidth = 10;
  g.beginPath();
  g.arc(256, 256, 210, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.arc(256, 256, 168, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = accent;
  g.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 70, 256 + Math.sin(a) * 70);
    g.lineTo(256 + Math.cos(a) * 150, 256 + Math.sin(a) * 150);
    g.stroke();
  }
  g.beginPath();
  g.arc(256, 256, 48, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function wallStone(base: string, accent: string, crack: string): SurfaceMaps {
  const size = 256;
  const { c, g } = canvas(size);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = crack;
  for (let y = 0; y < size; y += 32) {
    g.strokeRect(0, y, size, 32);
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = offset; x < size; x += 48) g.strokeRect(x, y, 48, 32);
  }
  g.fillStyle = accent;
  g.globalAlpha = 0.12;
  g.fillRect(0, 0, size, 10);
  g.globalAlpha = 1;
  noise(g, size, 0.16, base);
  return mapsFrom(c, 6, 2);
}

export function abyssTexture(kind: "lava" | "crystal" | "void" | "sanctuary"): THREE.CanvasTexture {
  const size = 512;
  const { c, g } = canvas(size);
  if (kind === "lava") {
    const grd = g.createRadialGradient(256, 256, 20, 256, 256, 280);
    grd.addColorStop(0, "#ffb15a");
    grd.addColorStop(0.25, "#c43a12");
    grd.addColorStop(0.7, "#4a1008");
    grd.addColorStop(1, "#120604");
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = "rgba(255,180,80,0.35)";
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.moveTo(Math.random() * size, Math.random() * size);
      g.lineTo(Math.random() * size, Math.random() * size);
      g.stroke();
    }
  } else if (kind === "crystal") {
    g.fillStyle = "#07141c";
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${120 + Math.random() * 80},${210 + Math.random() * 40},255,${0.08 + Math.random() * 0.18})`;
      g.beginPath();
      g.moveTo(Math.random() * size, Math.random() * size);
      g.lineTo(Math.random() * size, Math.random() * size);
      g.lineTo(Math.random() * size, Math.random() * size);
      g.fill();
    }
  } else if (kind === "void") {
    const grd = g.createRadialGradient(256, 256, 10, 256, 256, 300);
    grd.addColorStop(0, "#3a2458");
    grd.addColorStop(0.4, "#140c22");
    grd.addColorStop(1, "#050308");
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    g.fillStyle = "rgba(232,194,122,0.18)";
    for (let i = 0; i < 50; i++) g.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  } else {
    g.fillStyle = "#120c10";
    g.fillRect(0, 0, size, size);
    const grd = g.createRadialGradient(256, 300, 20, 256, 300, 240);
    grd.addColorStop(0, "rgba(255,122,60,0.28)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
  }
  noise(g, size, 0.1, "#000");
  return tex(c, 3, 3, true);
}

export function moteSprite(color: string): THREE.CanvasTexture {
  const { c, g } = canvas(64);
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, color);
  grd.addColorStop(0.4, color);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function disposeMaps(maps: SurfaceMaps): void {
  maps.map.dispose();
  maps.roughnessMap.dispose();
  maps.normalMap.dispose();
}
