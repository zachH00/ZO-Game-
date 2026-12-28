import * as THREE from "three";
import { GEO, glow, put } from "./kit";
import { fractureTexture } from "./textures";
import { floaterCanvasHeight, floaterCanvasWidth } from "./floater";
import type { CombatWorld } from "../sim/world";
import { EXIT_PORTAL } from "../sim/world";
import { BLEED_RING_RADIUS } from "../sim/revive";
import { guideTarget } from "../ux";

export class CombatFx {
  readonly root = new THREE.Group();
  private projectiles: THREE.Mesh[] = [];
  private hazards: THREE.Mesh[] = [];
  private bleed: THREE.Mesh[] = [];
  private slam: THREE.Mesh;
  private slamCrack: THREE.Mesh;
  private slamFracture: THREE.Mesh;
  private beam: THREE.Mesh;
  private beam2: THREE.Mesh;
  private sparks: THREE.Points;
  private anchor: THREE.Group;
  private floaters: THREE.Sprite[] = [];
  private projMatHostile = glow("#ff6b4a", 2);
  private projMatVex = glow("#6cf0ff", 2);
  private projMatParry = glow("#ffe7a3", 2.2);
  private projMatChakram = glow("#ff9a4a", 2.3);
  private zones: THREE.Mesh[] = [];
  private particlePool: THREE.Mesh[] = [];
  private orbitMotes: THREE.Mesh[] = [];
  private puzzleRoot = new THREE.Group();
  private puzzleKey = "";
  private chainLine: THREE.Mesh;
  private twinLine: THREE.Mesh;
  private xpOrbs: THREE.Mesh[] = [];
  private projMatBullet = glow("#ffe7a3", 2.6);
  private exitPortal = new THREE.Group();
  private guideBeacon = new THREE.Group();

  constructor() {
    this.beam = new THREE.Mesh(GEO.cyl, glow("#d7b8ff", 2.6, 0.85));
    this.beam2 = new THREE.Mesh(GEO.cyl, glow("#9af7ff", 2.2, 0.7));
    this.beam.visible = false;
    this.beam2.visible = false;
    this.root.add(this.beam, this.beam2);

    const sparkPos = new Float32Array(48 * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    this.sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: "#efe0ff", size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.visible = false;
    this.root.add(this.sparks);

    this.anchor = new THREE.Group();
    put(this.anchor, GEO.cyl, glow("#6cf0ff", 1.4), 0, 16, 0, 5, 32, 5, false);
    put(this.anchor, GEO.octa, glow("#b48cff", 2), 0, 36, 0, 6, 8, 6, false);
    const rune = put(this.anchor, GEO.torus, glow("#9af7ff", 2), 0, 8, 0, 12, 12, 12, false);
    rune.rotation.x = Math.PI / 2;
    this.anchor.visible = false;
    this.root.add(this.anchor);

    this.slam = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: "#f0b35a", transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    this.slam.rotation.x = -Math.PI / 2;
    this.root.add(this.slam);
    this.slamCrack = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: "#ffe7a3", transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    this.slamCrack.rotation.x = -Math.PI / 2;
    this.root.add(this.slamCrack);
    this.slamFracture = new THREE.Mesh(
      new THREE.CircleGeometry(1, 32),
      new THREE.MeshBasicMaterial({ map: fractureTexture(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.slamFracture.rotation.x = -Math.PI / 2;
    this.root.add(this.slamFracture);

    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(GEO.sphere, glow("#ffffff", 1.4, 0.9));
      m.visible = false;
      m.castShadow = false;
      this.particlePool.push(m);
      this.root.add(m);
    }
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(GEO.torus, glow("#ff5a78", 1.8, 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      this.bleed.push(ring);
      this.root.add(ring);
    }
    for (let i = 0; i < 8; i++) {
      const mote = new THREE.Mesh(GEO.sphere, glow(i < 4 ? "#ffb15a" : "#9ad8ff", 2.1, 0.9));
      mote.visible = false;
      this.orbitMotes.push(mote);
      this.root.add(mote);
    }
    this.root.add(this.puzzleRoot);
    this.chainLine = new THREE.Mesh(GEO.cyl, glow("#c9a0ff", 2.2, 0.85));
    this.chainLine.visible = false;
    this.root.add(this.chainLine);
    this.twinLine = new THREE.Mesh(GEO.cyl, glow("#f0c56a", 2.4, 0.8));
    this.twinLine.visible = false;
    this.root.add(this.twinLine);

    const ring = new THREE.Mesh(GEO.torus, glow("#ffe7a3", 2.4, 0.9));
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(28, 28, 28);
    const disc = new THREE.Mesh(GEO.circle, glow("#7ad7ff", 2.1, 0.55));
    disc.rotation.x = -Math.PI / 2;
    disc.scale.set(22, 22, 1);
    disc.position.y = 1.4;
    const pillar = new THREE.Mesh(GEO.cyl, glow("#9af7ff", 1.8, 0.45));
    pillar.scale.set(8, 46, 8);
    pillar.position.y = 24;
    this.exitPortal.add(ring, disc, pillar);
    this.exitPortal.visible = false;
    this.root.add(this.exitPortal);

    const beaconRing = new THREE.Mesh(GEO.torus, glow("#ffe7a3", 2.6, 0.95));
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.scale.set(18, 18, 18);
    const beaconCore = new THREE.Mesh(GEO.octa, glow("#fff4c8", 2.8, 0.95));
    beaconCore.scale.set(7, 12, 7);
    beaconCore.position.y = 28;
    this.guideBeacon.add(beaconRing, beaconCore);
    this.guideBeacon.visible = false;
    this.root.add(this.guideBeacon);
  }

  sync(world: CombatWorld, time: number): void {
    this.syncList(this.projectiles, world.projectiles.length, () => {
      const m = new THREE.Mesh(GEO.sphere, this.projMatHostile);
      this.root.add(m);
      return m;
    });
    world.projectiles.forEach((p, i) => {
      const m = this.projectiles[i]!;
      m.visible = true;
      m.position.set(p.x, 12, p.y);
      m.scale.setScalar(p.r);
      m.material = p.kind === "bullet" ? this.projMatBullet : p.kind === "chakram" ? this.projMatChakram : p.hostile ? this.projMatHostile : p.from === "parry" ? this.projMatParry : this.projMatVex;
      if (p.kind === "chakram") m.rotation.z = time * 10;
    });
    for (let i = world.projectiles.length; i < this.projectiles.length; i++) this.projectiles[i]!.visible = false;

    this.syncList(this.hazards, world.hazards.length, () => {
      const m = new THREE.Mesh(GEO.circle, new THREE.MeshBasicMaterial({ color: "#ff5a3c", transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      this.root.add(m);
      return m;
    });
    world.hazards.forEach((h, i) => {
      const m = this.hazards[i]!;
      m.visible = true;
      m.position.set(h.x, 0.7, h.y);
      m.scale.setScalar(h.r);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = h.telegraph > 0 ? 0.28 + Math.sin(time * 16) * 0.1 : 0.62;
      mat.color.set(h.telegraph > 0 ? "#ff5a3c" : "#ffb15a");
    });
    for (let i = world.hazards.length; i < this.hazards.length; i++) this.hazards[i]!.visible = false;

    this.syncList(this.xpOrbs, world.xpOrbs.length, () => {
      const m = new THREE.Mesh(GEO.sphere, glow("#7dffb0", 2.4, 0.92));
      this.root.add(m);
      return m;
    });
    world.xpOrbs.forEach((orb, i) => {
      const m = this.xpOrbs[i]!;
      m.visible = true;
      m.position.set(orb.x, 10 + Math.sin(time * 6 + i) * 2, orb.y);
      m.scale.setScalar(4.2);
    });
    for (let i = world.xpOrbs.length; i < this.xpOrbs.length; i++) this.xpOrbs[i]!.visible = false;

    const parts = world.particles;
    for (let i = 0; i < this.particlePool.length; i++) {
      const mesh = this.particlePool[i]!;
      const p = parts[i];
      if (!p) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(p.x, 10 + (1 - p.life / p.max) * 16, p.y);
      mesh.scale.setScalar(p.size * 0.7);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(p.color);
      mat.emissive.set(p.color);
      mat.opacity = Math.max(0, p.life / p.max);
    }

    (["vex", "bram"] as const).forEach((id, i) => {
      const p = world.players[id];
      const ring = this.bleed[i]!;
      ring.visible = p.state === "soulBleed";
      ring.position.set(p.x, 1.2, p.y);
      ring.scale.setScalar(BLEED_RING_RADIUS);
      ring.rotation.z = time * 1.5;
    });

    if (world.anchor) {
      this.anchor.visible = true;
      this.anchor.position.set(world.anchor.x, 0, world.anchor.y);
      this.anchor.rotation.y = time * 1.4;
      this.anchor.position.y = Math.sin(time * 3) * 1.5;
    } else this.anchor.visible = false;

    if (world.beamTimer > 0) {
      this.placeBeam(this.beam, world.players.vex, world.anchor ?? world.players.bram, time);
      if (world.anchor) {
        this.beam2.visible = true;
        this.placeBeam(this.beam2, world.anchor, world.players.bram, time + 1);
      } else this.beam2.visible = false;
      this.sparks.visible = true;
      this.scatterSparks(world, time);
    } else {
      this.beam.visible = false;
      this.beam2.visible = false;
      this.sparks.visible = false;
    }

    this.slam.position.set(world.players.bram.x, 0.8, world.players.bram.y);
    this.slamCrack.position.set(world.players.bram.x, 0.9, world.players.bram.y);
    this.slamFracture.position.set(world.players.bram.x, 0.95, world.players.bram.y);
    const slamMat = this.slam.material as THREE.MeshBasicMaterial;
    const crackMat = this.slamCrack.material as THREE.MeshBasicMaterial;
    const fracMat = this.slamFracture.material as THREE.MeshBasicMaterial;
    if (world.players.bram.abilityCd > 3.05) {
      slamMat.opacity = 0.78;
      crackMat.opacity = 0.62;
      fracMat.opacity = 0.9;
      const grow = 36 + (3.4 - world.players.bram.abilityCd) * 110;
      this.slam.scale.setScalar(grow);
      this.slamCrack.scale.setScalar(grow * 0.62);
      this.slamFracture.scale.setScalar(grow * 0.9);
      this.slam.position.y = 1.4 + (3.4 - world.players.bram.abilityCd) * 8;
    } else {
      slamMat.opacity *= 0.86;
      crackMat.opacity *= 0.82;
      fracMat.opacity *= 0.88;
    }

    const orbitOn = world.boons.has("mod-orbit");
    (["vex", "bram"] as const).forEach((id, hero) => {
      const p = world.players[id];
      for (let i = 0; i < 4; i++) {
        const mote = this.orbitMotes[hero * 4 + i]!;
        mote.visible = orbitOn && p.state === "alive";
        if (!mote.visible) continue;
        const a = time * 3.2 + i * (Math.PI / 2) + hero;
        mote.position.set(p.x + Math.cos(a) * 34, 14 + Math.sin(time * 6 + i) * 2, p.y + Math.sin(a) * 34);
        mote.scale.setScalar(3.4);
      }
    });

    this.syncList(this.zones, world.zones.length, () => {
      const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: "#9ad8ff", transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      this.root.add(m);
      return m;
    });
    world.zones.forEach((z, i) => {
      const m = this.zones[i]!;
      m.visible = true;
      m.position.set(z.x, 0.7, z.y);
      m.scale.setScalar(z.r);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(
        z.kind === "vortex" || z.kind === "trail" ? "#ffb15a" : z.kind === "fissure" || z.kind === "pillar" ? "#9ad8ff" : z.kind === "orbit" ? "#ffe7a3" : "#d7f4ff",
      );
      mat.opacity = Math.min(0.8, z.life);
    });
    for (let i = world.zones.length; i < this.zones.length; i++) this.zones[i]!.visible = false;
    this.syncPuzzle(world, time);
    this.syncLinks(world);
    this.syncGuide(world, time);

    this.syncFloaters(world);
  }

  private syncGuide(world: CombatWorld, time: number): void {
    this.exitPortal.visible = world.cleared;
    if (world.cleared) {
      this.exitPortal.position.set(EXIT_PORTAL.x, 0, EXIT_PORTAL.y);
      this.exitPortal.rotation.y = time * 1.6;
      this.exitPortal.position.y = Math.sin(time * 3) * 1.4;
    }
    const target = guideTarget(world);
    this.guideBeacon.visible = !!target;
    if (!target) return;
    this.guideBeacon.position.set(target.x, 0, target.y);
    this.guideBeacon.rotation.y = time * 2.2;
    const bob = this.guideBeacon.children[1];
    if (bob) bob.position.y = 26 + Math.sin(time * 4) * 4;
  }

  private placeBeam(mesh: THREE.Mesh, a: { x: number; y: number }, b: { x: number; y: number }, time: number): void {
    mesh.visible = true;
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    mesh.position.set((a.x + b.x) / 2, 16 + Math.sin(time * 30) * 1.2, (a.y + b.y) / 2);
    mesh.scale.set(2.4 + Math.sin(time * 40) * 0.5, len, 2.4);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, 0, dz / len));
  }

  private scatterSparks(world: CombatWorld, time: number): void {
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const a = world.players.vex;
    const b = world.players.bram;
    for (let i = 0; i < pos.count; i++) {
      const t = (i / pos.count + time * 0.8) % 1;
      const via = world.anchor && t > 0.5;
      const u = via ? (t - 0.5) * 2 : world.anchor ? t * 2 : t;
      const p0 = via ? world.anchor! : a;
      const p1 = via ? b : world.anchor ?? b;
      pos.setXYZ(i, p0.x + (p1.x - p0.x) * u, 16 + Math.sin(time * 20 + i) * 6, p0.y + (p1.y - p0.y) * u);
    }
    pos.needsUpdate = true;
  }

  private syncFloaters(world: CombatWorld): void {
    while (this.floaters.length < world.floaters.length) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
      this.floaters.push(s);
      this.root.add(s);
    }
    world.floaters.forEach((f, i) => {
      const sprite = this.floaters[i]!;
      sprite.visible = true;
      const fade = Math.max(0, Math.min(1, f.life / 0.7));
      const pop = 1.15 + (1 - fade) * 0.28;
      sprite.position.set(f.x, 36 + (1 - fade) * 16, f.y);
      sprite.scale.set(56 * pop, 24 * pop, 1);
      let canvas = sprite.userData.canvas as HTMLCanvasElement | undefined;
      if (!canvas) {
        canvas = document.createElement("canvas");
        sprite.userData.canvas = canvas;
        sprite.material.map = new THREE.CanvasTexture(canvas);
      }
      const g = canvas.getContext("2d")!;
      const crit = f.text === "SHATTER" || f.text === "TETHER" || f.text === "PARRY" || f.text.includes("EVOLVED") || f.text.includes("BULWARK") || f.text.includes("DETONATE");
      g.font = crit ? "800 36px Palatino, Georgia, serif" : "800 32px Trebuchet MS, sans-serif";
      const measured = g.measureText(f.text).width;
      const width = floaterCanvasWidth(f.text, measured);
      const height = floaterCanvasHeight();
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      g.clearRect(0, 0, width, height);
      g.font = crit ? "800 36px Palatino, Georgia, serif" : "800 32px Trebuchet MS, sans-serif";
      g.textAlign = "center";
      g.lineWidth = 8;
      g.strokeStyle = "rgba(8,4,10,0.94)";
      g.shadowColor = "rgba(0,0,0,0.85)";
      g.shadowBlur = 8;
      g.globalAlpha = Math.max(0, Math.min(1, f.life / 0.7));
      g.strokeText(f.text, width / 2, 46);
      g.fillStyle = crit ? "#ffe7a3" : markTone(f) ? "#9af7ff" : f.color;
      g.fillText(f.text, width / 2, 46);
      sprite.scale.set((width / 192) * 56 * pop, 26 * pop, 1);
      sprite.material.map!.needsUpdate = true;
    });
    for (let i = world.floaters.length; i < this.floaters.length; i++) this.floaters[i]!.visible = false;
  }

  private syncLinks(world: CombatWorld): void {
    if (world.chainBind) {
      const binder = world.enemies.find((e) => e.id === world.chainBind?.enemyId);
      const hero = world.players[world.chainBind.hero];
      if (binder && hero.state === "alive") {
        this.placeBeam(this.chainLine, hero, binder, world.time);
        this.chainLine.visible = true;
      } else this.chainLine.visible = false;
    } else this.chainLine.visible = false;

    const solis = world.enemies.find((e) => e.kind === "solis" && e.hp > 0);
    const umbra = world.enemies.find((e) => e.kind === "umbra" && e.hp > 0);
    if (solis && umbra) {
      this.placeBeam(this.twinLine, solis, umbra, world.time);
      this.twinLine.visible = true;
    } else this.twinLine.visible = false;
  }

  private syncPuzzle(world: CombatWorld, time: number): void {
    const puzzle = world.puzzle;
    const key = puzzle ? `${puzzle.kind}:${puzzle.beamLinked}:${puzzle.relayIndex}:${puzzle.vexOn}:${puzzle.bramOn}:${puzzle.solved}` : "";
    if (key !== this.puzzleKey) {
      this.puzzleKey = key;
      while (this.puzzleRoot.children.length) this.puzzleRoot.remove(this.puzzleRoot.children[0]!);
      if (puzzle) this.buildPuzzle(puzzle);
    }
    this.puzzleRoot.visible = !!puzzle;
    if (!puzzle) return;
    this.puzzleRoot.rotation.y = 0;
    for (const child of this.puzzleRoot.children) {
      if (child.userData.spin) child.rotation.y = time * 1.4;
      if (child.userData.bob) child.position.y = (child.userData.baseY as number) + Math.sin(time * 2.2) * 2;
    }
    if (puzzle.kind === "prism") {
      const beam = this.puzzleRoot.getObjectByName("prismBeam");
      if (beam) beam.visible = true;
    }
  }

  private buildPuzzle(puzzle: NonNullable<CombatWorld["puzzle"]>): void {
    const amber = glow("#ffb15a", 2.1, 0.9);
    const cyan = glow("#7ad7ff", 2.1, 0.9);
    const violet = glow("#c9a0ff", 2, 0.88);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(520, 560), new THREE.MeshBasicMaterial({ color: "#ff9a4a", transparent: true, opacity: 0.1, depthWrite: false }));
    left.rotation.x = -Math.PI / 2;
    left.position.set(360, 0.2, 360);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(520, 560), new THREE.MeshBasicMaterial({ color: "#6a5cff", transparent: true, opacity: 0.1, depthWrite: false }));
    right.rotation.x = -Math.PI / 2;
    right.position.set(920, 0.2, 360);
    this.puzzleRoot.add(left, right);

    const mark = (x: number, y: number, mat: THREE.Material, r: number, name?: string) => {
      const ring = new THREE.Mesh(GEO.torus, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 1.2, y);
      ring.scale.setScalar(r);
      if (name) ring.name = name;
      this.puzzleRoot.add(ring);
      return ring;
    };

    if (puzzle.kind === "prism") {
      mark(puzzle.emitter.x, puzzle.emitter.y, amber, 16);
      mark(puzzle.reflector.x, puzzle.reflector.y, cyan, 18);
      mark(puzzle.receiver.x, puzzle.receiver.y, violet, 16);
      mark(puzzle.vault.x, puzzle.vault.y, amber, 20);
      const crystal = new THREE.Mesh(GEO.octa, puzzle.beamLinked ? cyan : violet);
      crystal.position.set(puzzle.receiver.x, 28, puzzle.receiver.y);
      crystal.scale.setScalar(10);
      crystal.userData.spin = true;
      crystal.userData.bob = true;
      crystal.userData.baseY = 28;
      this.puzzleRoot.add(crystal);
      const beamA = new THREE.Mesh(GEO.cyl, glow("#ffb15a", 1.8, 0.92));
      this.aimBeam(beamA, puzzle.emitter, puzzle.reflector);
      const beamB = new THREE.Mesh(GEO.cyl, glow(puzzle.beamLinked ? "#7ad7ff" : "#5a4870", puzzle.beamLinked ? 1.8 : 0.6, 0.9));
      this.aimBeam(beamB, puzzle.reflector, puzzle.receiver);
      beamB.name = "prismBeam";
      this.puzzleRoot.add(beamA, beamB);
      const chest = new THREE.Mesh(GEO.box, glow(puzzle.solved ? "#ffe7a3" : "#8a6230", 1.4));
      chest.position.set(puzzle.vault.x, 12, puzzle.vault.y);
      chest.scale.set(28, 18, 20);
      this.puzzleRoot.add(chest);
    } else if (puzzle.kind === "conduit") {
      for (const relay of puzzle.relays) {
        const pylon = new THREE.Mesh(GEO.cyl, relay.lit ? cyan : violet);
        pylon.position.set(relay.x, 22, relay.y);
        pylon.scale.set(6, 44, 6);
        pylon.userData.bob = true;
        pylon.userData.baseY = 22;
        this.puzzleRoot.add(pylon);
        mark(relay.x, relay.y, relay.lit ? amber : violet, 14);
      }
      const chest = new THREE.Mesh(GEO.box, glow(puzzle.solved ? "#ffe7a3" : "#3a3060", 1.3));
      chest.position.set(640, 12, 360);
      chest.scale.set(28, 18, 20);
      this.puzzleRoot.add(chest);
    } else {
      mark(puzzle.plates.vex.x, puzzle.plates.vex.y, puzzle.vexOn ? amber : glow("#ff9a4a", 1.2, 0.7), 22);
      mark(puzzle.plates.bram.x, puzzle.plates.bram.y, puzzle.bramOn ? cyan : glow("#6a8cff", 1.2, 0.7), 22);
      if (puzzle.vexBarrier) mark(puzzle.plates.vex.x, puzzle.plates.vex.y, amber, 34);
      if (puzzle.bramBarrier) mark(puzzle.plates.bram.x, puzzle.plates.bram.y, cyan, 34);
    }
  }

  private aimBeam(mesh: THREE.Mesh, a: { x: number; y: number }, b: { x: number; y: number }): void {
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    mesh.position.set((a.x + b.x) / 2, 16, (a.y + b.y) / 2);
    mesh.scale.set(1.3, len, 1.3);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, 0, dz / len));
  }

  private syncList(list: THREE.Mesh[], count: number, make: () => THREE.Mesh): void {
    while (list.length < count) list.push(make());
  }
}

function markTone(f: { text: string; color: string }): boolean {
  return f.text === "MARK" || f.color === "#6cf0ff";
}
