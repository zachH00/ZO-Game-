import type { CombatWorld } from "../sim/world";
import type { CharId, Enemy, Player } from "../sim/types";

export const VIEW_W = 1280;
export const VIEW_H = 720;

const FLOOR_PALETTES = [
  { floor: "#2a1810", grout: "#1a0e0a", accent: "#ff7a3c", fog: "rgba(80,24,8,0.18)" },
  { floor: "#142028", grout: "#0c1418", accent: "#7ad7ff", fog: "rgba(20,60,80,0.2)" },
  { floor: "#1c1428", grout: "#100c18", accent: "#e8c27a", fog: "rgba(70,30,90,0.22)" },
];

export class Renderer {
  scale = 1;
  offsetX = 0;
  offsetY = 0;

  constructor(private ctx: CanvasRenderingContext2D) {}

  resize(canvas: HTMLCanvasElement): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    this.scale = Math.min(w / VIEW_W, h / VIEW_H);
    this.offsetX = (w - VIEW_W * this.scale) / 2;
    this.offsetY = (h - VIEW_H * this.scale) / 2;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  toView(clientX: number, clientY: number, canvas: HTMLCanvasElement): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left - this.offsetX) / this.scale,
      y: (clientY - r.top - this.offsetY) / this.scale,
    };
  }

  private begin(): void {
    const { ctx } = this;
    ctx.setTransform(
      (window.devicePixelRatio || 1) * this.scale,
      0,
      0,
      (window.devicePixelRatio || 1) * this.scale,
      this.offsetX * (window.devicePixelRatio || 1),
      this.offsetY * (window.devicePixelRatio || 1),
    );
  }

  clearMenu(): void {
    const { ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#07050b";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    this.begin();
    this.drawSanctuaryBackdrop(0.55);
  }

  drawWorld(world: CombatWorld, camShake: number): void {
    const { ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#07050b";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    this.begin();

    const pal = FLOOR_PALETTES[(world.floor - 1) % FLOOR_PALETTES.length]!;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * camShake, (Math.random() - 0.5) * camShake);
    this.drawArena(pal);
    this.drawHazards(world);
    this.drawAnchor(world);
    this.drawBeam(world);

    const drawables: { y: number; draw: () => void }[] = [];
    for (const p of world.pillars) {
      drawables.push({ y: p.y, draw: () => this.drawPillar(p.x, p.y, p.r, p.h, pal.accent) });
    }
    for (const e of world.enemies) drawables.push({ y: e.y, draw: () => this.drawEnemy(e) });
    for (const id of ["vex", "bram"] as CharId[]) {
      const pl = world.players[id];
      drawables.push({ y: pl.y, draw: () => this.drawPlayer(pl, world) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    this.drawProjectiles(world);
    this.drawParticles(world);
    this.drawFloaters(world);
    ctx.restore();

    ctx.fillStyle = pal.fog;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 160, VIEW_W / 2, VIEW_H / 2, 620);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawSanctuaryBackdrop(alpha = 1): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#1a1014";
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, 560, 420, 90, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a2418";
    ctx.fillRect(VIEW_W / 2 - 70, 300, 140, 180);
    ctx.fillStyle = "#ff7a3c";
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, 360, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawArena(pal: (typeof FLOOR_PALETTES)[0]): void {
    const { ctx } = this;
    ctx.fillStyle = pal.floor;
    ctx.beginPath();
    ctx.moveTo(90, 120);
    ctx.lineTo(1190, 120);
    ctx.lineTo(1240, 660);
    ctx.lineTo(40, 660);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = pal.grout;
    ctx.lineWidth = 1;
    for (let x = 80; x <= 1200; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 130);
      ctx.lineTo(x - 20, 650);
      ctx.stroke();
    }
    for (let y = 140; y <= 640; y += 36) {
      ctx.beginPath();
      ctx.moveTo(70, y);
      ctx.lineTo(1210, y);
      ctx.stroke();
    }

    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3;
    ctx.strokeRect(78, 108, 1124, 548);
    ctx.globalAlpha = 1;
  }

  private drawPillar(x: number, y: number, r: number, h: number, accent: string): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(x, y + 8, r * 1.15, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2230";
    ctx.fillRect(x - r * 0.7, y - h, r * 1.4, h);
    ctx.fillStyle = "#3c3244";
    ctx.beginPath();
    ctx.ellipse(x, y - h, r * 0.75, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.5;
    ctx.strokeRect(x - r * 0.7, y - h, r * 1.4, h);
    ctx.globalAlpha = 1;
  }

  private drawPlayer(p: Player, world: CombatWorld): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, p.radius * 1.2, p.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.state === "soulBleed") {
      ctx.strokeStyle = `rgba(255,90,120,${0.45 + Math.sin(world.time * 8) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,90,120,0.12)";
      ctx.fill();
    }

    const body = p.id === "vex" ? "#6cf0ff" : "#f0b35a";
    const cloak = p.id === "vex" ? "#163844" : "#4a2e12";
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.hurtFlash > 0) ctx.globalAlpha = 0.55;
    if (p.iframe > 0) ctx.globalAlpha = 0.7;

    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(0, p.id === "bram" ? -34 : -30);
    ctx.lineTo(12, 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, -10, p.id === "bram" ? 13 : 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff6e0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(Math.cos(p.facing) * 22, -8 + Math.sin(p.facing) * 16);
    ctx.stroke();

    if (p.id === "bram" && p.shieldUp) {
      ctx.strokeStyle = "rgba(240,179,90,0.9)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -6, 26, p.facing - 1.05, p.facing + 1.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEnemy(e: Enemy): void {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 8, e.radius * 1.1, e.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.telegraph > 0) {
      ctx.strokeStyle = "rgba(255,80,60,0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    const colors: Record<string, string> = {
      ashWretch: "#c45a3a",
      kilnSpitter: "#d98a3a",
      shieldedRusher: "#8a8f9c",
      mortarSplitter: "#b85cff",
      riftStalker: "#9a6bff",
      sovereign: "#e8c27a",
    };
    ctx.fillStyle = colors[e.kind] ?? "#c45a3a";
    ctx.beginPath();
    ctx.arc(e.x, e.y - 6, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1014";
    ctx.beginPath();
    ctx.arc(e.x + Math.cos(e.facing) * 6, e.y - 8, 3, 0, Math.PI * 2);
    ctx.fill();

    if (e.shielded) {
      ctx.strokeStyle = "#d0d6e2";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y - 6, e.radius + 6, e.facing - 0.9, e.facing + 0.9);
      ctx.stroke();
    }
    if (e.marked) {
      ctx.strokeStyle = "#6cf0ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y - 6, e.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    const w = e.radius * 2;
    ctx.fillStyle = "#1a1014";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 16, w, 4);
    ctx.fillStyle = "#ff6b4a";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 16, w * Math.max(0, e.hp / e.maxHp), 4);
  }

  private drawProjectiles(world: CombatWorld): void {
    const { ctx } = this;
    for (const p of world.projectiles) {
      ctx.fillStyle = p.hostile ? "#ff6b4a" : p.from === "parry" ? "#ffe7a3" : "#6cf0ff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHazards(world: CombatWorld): void {
    const { ctx } = this;
    for (const h of world.hazards) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      if (h.telegraph > 0) {
        ctx.strokeStyle = "rgba(255,90,60,0.9)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "rgba(255,90,60,0.12)";
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(255,140,60,0.45)";
        ctx.fill();
      }
    }
  }

  private drawAnchor(world: CombatWorld): void {
    if (!world.anchor) return;
    const { ctx } = this;
    const a = world.anchor;
    ctx.strokeStyle = "#6cf0ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x - 10, a.y);
    ctx.lineTo(a.x + 10, a.y);
    ctx.moveTo(a.x, a.y - 10);
    ctx.lineTo(a.x, a.y + 10);
    ctx.stroke();
  }

  private drawBeam(world: CombatWorld): void {
    if (world.beamTimer <= 0) return;
    const { ctx } = this;
    ctx.strokeStyle = `rgba(215,184,255,${Math.min(1, world.beamTimer * 6)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    if (world.anchor) {
      ctx.moveTo(world.players.vex.x, world.players.vex.y);
      ctx.lineTo(world.anchor.x, world.anchor.y);
      ctx.lineTo(world.players.bram.x, world.players.bram.y);
    } else {
      ctx.moveTo(world.players.vex.x, world.players.vex.y);
      ctx.lineTo(world.players.bram.x, world.players.bram.y);
    }
    ctx.stroke();
  }

  private drawParticles(world: CombatWorld): void {
    const { ctx } = this;
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawFloaters(world: CombatWorld): void {
    const { ctx } = this;
    ctx.font = "700 13px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    for (const f of world.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / 0.7);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }
}
