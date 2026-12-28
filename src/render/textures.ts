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

function tex(c: HTMLCanvasElement, repeatX: number, repeatY: number, srgb: boolean, clamp = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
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

function mapsFrom(albedo: HTMLCanvasElement, repeatX: number, repeatY: number, invertRough = false, clamp = false): SurfaceMaps {
  return {
    map: tex(albedo, repeatX, repeatY, true, clamp),
    roughnessMap: tex(roughnessFrom(albedo, invertRough), repeatX, repeatY, false, clamp),
    normalMap: tex(normalFrom(albedo, 3.1), repeatX, repeatY, false, clamp),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function shade(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + delta)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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
  seed?: number;
}): SurfaceMaps {
  const size = 1024;
  const { c, g } = canvas(size);
  const rand = mulberry32(opts.seed ?? 17);
  g.fillStyle = opts.grout;
  g.fillRect(0, 0, size, size);

  let y = 0;
  let row = 0;
  while (y < size) {
    const rowH = 78 + Math.floor(rand() * 46);
    let x = row % 2 === 0 ? 0 : -40 - Math.floor(rand() * 50);
    while (x < size) {
      const w = 92 + Math.floor(rand() * 86);
      const inset = 4 + rand() * 2.4;
      const jitter = (rand() - 0.5) * 18;
      const sx = x + inset;
      const sy = y + inset;
      const sw = w - inset * 2;
      const sh = rowH - inset * 2;
      g.fillStyle = shade(opts.base, jitter);
      g.beginPath();
      g.moveTo(sx + 3, sy);
      g.lineTo(sx + sw - 2, sy + 1);
      g.lineTo(sx + sw, sy + sh - 3);
      g.lineTo(sx + 1, sy + sh);
      g.closePath();
      g.fill();

      g.fillStyle = `rgba(255,255,255,${0.07 + rand() * 0.06})`;
      g.fillRect(sx + 2, sy + 2, sw - 4, 7);
      g.fillStyle = `rgba(255,255,255,${0.04 + rand() * 0.04})`;
      g.fillRect(sx + 2, sy + 2, 6, sh - 4);
      g.fillStyle = `rgba(0,0,0,${0.16 + rand() * 0.1})`;
      g.fillRect(sx + 2, sy + sh - 8, sw - 4, 6);
      g.fillRect(sx + sw - 7, sy + 2, 5, sh - 4);

      if (rand() > 0.62) {
        g.strokeStyle = opts.crack;
        g.globalAlpha = 0.28 + rand() * 0.2;
        g.lineWidth = 1.1;
        g.beginPath();
        let cx = sx + 10 + rand() * (sw - 20);
        let cy = sy + 10 + rand() * (sh - 20);
        g.moveTo(cx, cy);
        for (let s = 0; s < 3; s++) {
          cx += (rand() - 0.5) * 22;
          cy += (rand() - 0.5) * 18;
          g.lineTo(cx, cy);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
      x += w;
    }
    y += rowH;
    row += 1;
  }

  if (opts.vein) {
    g.strokeStyle = opts.vein;
    g.lineWidth = 3.4;
    g.globalAlpha = 0.55;
    g.shadowColor = opts.vein;
    g.shadowBlur = 10;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      let vx = rand() * size;
      let vy = rand() * size;
      g.moveTo(vx, vy);
      for (let s = 0; s < 8; s++) {
        vx += (rand() - 0.45) * 90;
        vy += (rand() - 0.5) * 70;
        g.lineTo(vx, vy);
      }
      g.stroke();
    }
    g.shadowBlur = 0;
    g.globalAlpha = 1;
  }

  if (opts.gold) {
    g.strokeStyle = opts.gold;
    g.lineWidth = 2.2;
    g.globalAlpha = 0.42;
    for (let i = 0; i < 5; i++) {
      const gy = 80 + i * 180 + rand() * 40;
      g.beginPath();
      g.moveTo(0, gy);
      for (let x = 0; x <= size; x += 40) g.lineTo(x, gy + Math.sin(x * 0.04 + i) * 10);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  const ao = g.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
  ao.addColorStop(0, "rgba(0,0,0,0)");
  ao.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = ao;
  g.fillRect(0, 0, size, size);

  noise(g, size, 0.07, opts.base);
  return mapsFrom(c, 1, 1, false, true);
}

export function aoOverlay(
  pillars: { x: number; y: number; r: number }[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): THREE.CanvasTexture {
  const size = 1024;
  const { c, g } = canvas(size);
  g.clearRect(0, 0, size, size);
  const w = bounds.maxX - bounds.minX;
  const d = bounds.maxY - bounds.minY;
  const toU = (x: number) => ((x - bounds.minX) / w) * size;
  const toV = (y: number) => ((y - bounds.minY) / d) * size;

  const edge = g.createLinearGradient(0, 0, 0, size);
  edge.addColorStop(0, "rgba(0,0,0,0.42)");
  edge.addColorStop(0.08, "rgba(0,0,0,0)");
  edge.addColorStop(0.92, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,0.42)");
  g.fillStyle = edge;
  g.fillRect(0, 0, size, size);
  const side = g.createLinearGradient(0, 0, size, 0);
  side.addColorStop(0, "rgba(0,0,0,0.38)");
  side.addColorStop(0.07, "rgba(0,0,0,0)");
  side.addColorStop(0.93, "rgba(0,0,0,0)");
  side.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = side;
  g.fillRect(0, 0, size, size);

  for (const p of pillars) {
    const u = toU(p.x);
    const v = toV(p.y);
    const r = (p.r / w) * size * 2.4;
    const grd = g.createRadialGradient(u, v, r * 0.2, u, v, r);
    grd.addColorStop(0, "rgba(0,0,0,0.45)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(u, v, r, 0, Math.PI * 2);
    g.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function fractureTexture(): THREE.CanvasTexture {
  const size = 256;
  const { c, g } = canvas(size);
  g.clearRect(0, 0, size, size);
  g.strokeStyle = "rgba(255, 214, 140, 0.9)";
  g.lineWidth = 3;
  g.shadowColor = "#f0b35a";
  g.shadowBlur = 8;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.2;
    g.beginPath();
    g.moveTo(128, 128);
    let x = 128;
    let y = 128;
    for (let s = 0; s < 5; s++) {
      x += Math.cos(a + (Math.random() - 0.5) * 0.5) * (16 + Math.random() * 14);
      y += Math.sin(a + (Math.random() - 0.5) * 0.5) * (16 + Math.random() * 14);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.beginPath();
  g.arc(128, 128, 28, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
    g.strokeStyle = "rgba(255,180,80,0.45)";
    g.lineWidth = 3;
    for (let i = 0; i < 22; i++) {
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
