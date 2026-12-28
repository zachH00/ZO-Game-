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
  const [gr, gg, gb] = hexToRgb(opts.grout);
  const seamGlow = opts.vein ?? opts.gold ?? opts.rune;
  const [vr, vg, vb] = hexToRgb(seamGlow);

  const cols = 10;
  const rows = 8;
  const sites: { x: number; y: number; tone: number; warm: number }[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const jx = (rand() - 0.5) * (size / cols) * 0.78;
      const jy = (rand() - 0.5) * (size / rows) * 0.78;
      sites.push({
        x: ((col + 0.5) * size) / cols + jx,
        y: ((row + 0.5) * size) / rows + jy,
        tone: (rand() - 0.5) * 42,
        warm: rand(),
      });
      if (rand() > 0.62) {
        sites.push({
          x: ((col + 0.15 + rand() * 0.7) * size) / cols,
          y: ((row + 0.15 + rand() * 0.7) * size) / rows,
          tone: (rand() - 0.5) * 48,
          warm: rand(),
        });
      }
    }
  }

  const img = g.createImageData(size, size);
  const glowImg = emit.g.createImageData(size, size);
  const wrap = (v: number) => (v + size) % size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = 1e9;
      let second = 1e9;
      let id = 0;
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i]!;
        let dx = Math.abs(x - s.x);
        let dy = Math.abs(y - s.y);
        if (dx > size * 0.5) dx = size - dx;
        if (dy > size * 0.5) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < best) {
          second = best;
          best = d;
          id = i;
        } else if (d < second) second = d;
      }
      const site = sites[id]!;
      const edge = Math.sqrt(second) - Math.sqrt(best);
      const i = (y * size + x) * 4;
      const seam = edge < 1.55;
      const bevel = Math.min(1, edge / 7);
      const lift = (1 - bevel) * 18;
      const n = ((x * 13 + y * 7 + id * 17) % 11) - 5;
      let r: number;
      let gc: number;
      let b: number;
      if (seam) {
        const glowSeam = site.warm > 0.74;
        r = glowSeam ? vr : gr;
        gc = glowSeam ? vg : gg;
        b = glowSeam ? vb : gb;
        glowImg.data[i] = glowSeam ? vr : 0;
        glowImg.data[i + 1] = glowSeam ? vg : 0;
        glowImg.data[i + 2] = glowSeam ? vb : 0;
      } else {
        r = br + site.tone + lift + n;
        gc = bg + site.tone * 0.86 + lift * 0.8 + n;
        b = bb + site.tone * 0.7 + lift * 0.55 + n;
        if (site.warm > 0.82) {
          r += 10;
          gc += 4;
        }
        glowImg.data[i] = 0;
        glowImg.data[i + 1] = 0;
        glowImg.data[i + 2] = 0;
      }
      img.data[i] = Math.max(0, Math.min(255, r));
      img.data[i + 1] = Math.max(0, Math.min(255, gc));
      img.data[i + 2] = Math.max(0, Math.min(255, b));
      img.data[i + 3] = 255;
      glowImg.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  emit.g.putImageData(glowImg, 0, 0);

  g.strokeStyle = opts.crack;
  g.lineWidth = 1.15;
  for (let i = 0; i < 28; i++) {
    g.globalAlpha = 0.22 + rand() * 0.28;
    g.beginPath();
    let cx = rand() * size;
    let cy = rand() * size;
    g.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx = wrap(cx + (rand() - 0.5) * 28);
      cy = wrap(cy + (rand() - 0.5) * 22);
      g.lineTo(cx, cy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;

  const ao = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.74);
  ao.addColorStop(0, "rgba(0,0,0,0)");
  ao.addColorStop(1, "rgba(0,0,0,0.34)");
  g.fillStyle = ao;
  g.fillRect(0, 0, size, size);
  noise(g, size, 0.05, opts.base);
  return mapsFrom(c, 1, 1, false, true, emit.c);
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
  maps.emissiveMap?.dispose();
}
