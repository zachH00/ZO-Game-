import * as THREE from "three";

export interface SurfaceMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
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

function mapsFrom(albedo: HTMLCanvasElement, repeatX: number, repeatY: number, invertRough = false, clamp = false, emissive?: HTMLCanvasElement): SurfaceMaps {
  return {
    map: tex(albedo, repeatX, repeatY, true, clamp),
    roughnessMap: tex(roughnessFrom(albedo, invertRough), repeatX, repeatY, false, clamp),
    normalMap: tex(normalFrom(albedo, 3.1), repeatX, repeatY, false, clamp),
    emissiveMap: emissive ? tex(emissive, repeatX, repeatY, true, clamp) : undefined,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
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
  const size = 512;
  const { c, g } = canvas(size);
  const emit = canvas(size);
  const rand = mulberry32(opts.seed ?? 17);
  const [br, bg, bb] = hexToRgb(opts.base);
  const seamGlow = opts.vein ?? opts.gold ?? opts.rune;
  const [vr, vg, vb] = hexToRgb(seamGlow);

  const cols = 4;
  const rows = 4;
  const tileW = size / cols;
  const tileH = size / rows;
  const groutW = 4.4;

  g.fillStyle = opts.grout;
  g.fillRect(0, 0, size, size);
  emit.g.fillStyle = "#000";
  emit.g.fillRect(0, 0, size, size);

  for (let row = 0; row < rows; row++) {
    const shift = row % 2 === 0 ? 0 : tileW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const tone = (rand() - 0.5) * 42;
      const warm = rand();
      const inset = groutW + rand() * 1.4;
      const x = col * tileW + shift + inset;
      const y = row * tileH + inset;
      const w = tileW - inset * 2;
      const h = tileH - inset * 2;
      const lift = warm > 0.78 ? 10 : 0;
      const r = Math.max(0, Math.min(255, br + tone + lift));
      const gc = Math.max(0, Math.min(255, bg + tone * 0.88 + lift * 0.6));
      const b = Math.max(0, Math.min(255, bb + tone * 0.72));
      g.fillStyle = `rgb(${r | 0},${gc | 0},${b | 0})`;
      g.fillRect(x, y, w, h);

      const hi = g.createLinearGradient(x, y, x, y + h);
      hi.addColorStop(0, "rgba(255,255,255,0.10)");
      hi.addColorStop(0.45, "rgba(255,255,255,0)");
      hi.addColorStop(1, "rgba(0,0,0,0.16)");
      g.fillStyle = hi;
      g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,0.07)";
      g.fillRect(x, y, 3.2, h);
      g.fillStyle = "rgba(0,0,0,0.10)";
      g.fillRect(x + w - 3.2, y, 3.2, h);

      if (warm > 0.88) {
        g.strokeStyle = opts.accent;
        g.globalAlpha = 0.28;
        g.lineWidth = 1.4;
        g.strokeRect(x + 5, y + 5, w - 10, h - 10);
        g.globalAlpha = 1;
      }
      if (rand() > 0.86) {
        emit.g.fillStyle = `rgba(${vr},${vg},${vb},0.55)`;
        emit.g.fillRect(x + w * 0.42, y + 2, w * 0.16, 2.2);
      }
    }
  }

  g.strokeStyle = opts.crack;
  g.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    g.globalAlpha = 0.12 + rand() * 0.12;
    g.beginPath();
    const cx = rand() * size;
    const cy = rand() * size;
    g.moveTo(cx, cy);
    g.lineTo(cx + (rand() - 0.5) * 22, cy + (rand() - 0.5) * 16);
    g.stroke();
  }
  g.globalAlpha = 1;

  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 10;
    d[i] = Math.max(0, Math.min(255, d[i]! + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1]! + n * 0.9));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2]! + n * 0.7));
  }
  g.putImageData(img, 0, 0);
  noise(g, size, 0.03, opts.base);
  return mapsFrom(c, 3.4, 2.8, false, false, emit.c);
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
  const wash = g.createRadialGradient(256, 256, 40, 256, 256, 230);
  wash.addColorStop(0, "rgba(255,255,255,0.08)");
  wash.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = wash;
  g.beginPath();
  g.arc(256, 256, 230, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = gold;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(256, 256, 208, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(256, 256, 176, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = accent;
  g.lineWidth = 3.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 86, 256 + Math.sin(a) * 86);
    g.lineTo(256 + Math.cos(a) * 158, 256 + Math.sin(a) * 158);
    g.stroke();
  }
  g.lineWidth = 2;
  g.beginPath();
  g.arc(256, 256, 52, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = gold;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.arc(256, 256, 10, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function wallStone(base: string, accent: string, crack: string): SurfaceMaps {
  const size = 256;
  const { c, g } = canvas(size);
  g.fillStyle = crack;
  g.fillRect(0, 0, size, size);
  const [br, bgc, bb] = hexToRgb(base);
  for (let y = 0; y < size; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = offset - 48; x < size; x += 48) {
      const tone = ((x * 13 + y * 7) % 17) - 8;
      g.fillStyle = `rgb(${Math.max(0, br + tone)},${Math.max(0, bgc + tone)},${Math.max(0, bb + tone)})`;
      g.fillRect(x + 2, y + 2, 44, 28);
    }
  }
  g.fillStyle = accent;
  g.globalAlpha = 0.16;
  g.fillRect(0, 0, size, 8);
  g.globalAlpha = 1;
  g.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const x = (i * 37) % size;
    const y = (i * 53) % size;
    g.strokeStyle = i % 3 === 0 ? accent : i % 2 === 0 ? crack : base;
    g.globalAlpha = 0.1 + (i % 5) * 0.025;
    g.lineWidth = 2.4 + (i % 5);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 22, y + ((i % 7) - 3) * 5, x + 44, y + ((i % 5) - 2) * 4);
    g.stroke();
  }
  g.strokeStyle = "rgba(255,236,210,0.18)";
  g.lineWidth = 1.4;
  for (let y = 0; y < size; y += 32) {
    g.beginPath();
    g.moveTo(0, y + 1);
    g.lineTo(size, y + 1);
    g.stroke();
  }
  g.globalAlpha = 1;
  noise(g, size, 0.08, base);
  return mapsFrom(c, 5, 2);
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
    g.fillStyle = "#1a100c";
    g.fillRect(0, 0, size, size);
    const grd = g.createRadialGradient(256, 280, 16, 256, 280, 250);
    grd.addColorStop(0, "rgba(255,168,92,0.42)");
    grd.addColorStop(0.45, "rgba(120,48,24,0.28)");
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
  maps.emissiveMap?.dispose();
}

export function contactShadowTexture(): THREE.CanvasTexture {
  const { c, g } = canvas(128);
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  grd.addColorStop(0, "rgba(0,0,0,0.92)");
  grd.addColorStop(0.32, "rgba(0,0,0,0.62)");
  grd.addColorStop(0.62, "rgba(0,0,0,0.28)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  t.needsUpdate = true;
  return t;
}

export function detailMaps(seed = 3): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 128;
  const { c, g } = canvas(size);
  const rand = mulberry32(seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 118 + rand() * 70;
    img.data[i] = n;
    img.data[i + 1] = n;
    img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const normalMap = tex(normalFrom(c, 1.6), 2.4, 2.4, false);
  const roughnessMap = tex(roughnessFrom(c, false), 2.4, 2.4, false);
  normalMap.userData.shared = true;
  roughnessMap.userData.shared = true;
  return { normalMap, roughnessMap };
}

export function skyTexture(top: string, horizon: string, glow: string): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, top);
  grd.addColorStop(0.48, horizon);
  grd.addColorStop(0.72, glow);
  grd.addColorStop(1, horizon);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  const rand = mulberry32(top.length * 17 + horizon.length);
  for (let i = 0; i < 80; i++) {
    g.fillStyle = `rgba(255,255,255,${0.04 + rand() * 0.12})`;
    g.fillRect(rand() * w, rand() * h * 0.55, 1.4, 1.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function decalTexture(kind: "scorch" | "foot" | "ichor"): THREE.CanvasTexture {
  const { c, g } = canvas(128);
  g.clearRect(0, 0, 128, 128);
  if (kind === "scorch") {
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 58);
    grd.addColorStop(0, "rgba(18,8,4,0.82)");
    grd.addColorStop(0.45, "rgba(70,22,8,0.5)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  } else if (kind === "foot") {
    g.fillStyle = "rgba(12,8,6,0.45)";
    g.beginPath();
    g.ellipse(64, 70, 18, 28, 0.1, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(64, 40, 12, 10, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    const rand = mulberry32(91);
    for (let i = 0; i < 9; i++) {
      const x = 40 + rand() * 48;
      const y = 40 + rand() * 48;
      const r = 8 + rand() * 18;
      const grd = g.createRadialGradient(x, y, 1, x, y, r);
      grd.addColorStop(0, "rgba(92,8,18,0.78)");
      grd.addColorStop(1, "rgba(40,4,10,0)");
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
