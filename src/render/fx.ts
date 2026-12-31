import * as THREE from "three";
import { GEO, clearGroup, glow, put } from "./kit";
import { fractureTexture } from "./textures";
import { floaterCanvasHeight, floaterCanvasWidth } from "./floater";
import type { CombatWorld } from "../sim/world";
import { EXIT_PORTAL } from "../sim/world";
import { BLEED_RING_RADIUS } from "../sim/revive";
import { guideTarget } from "../ux";
import type { CharId } from "../sim/types";

const PARTICLE_CAP = 96;
const UP = new THREE.Vector3(0, 1, 0);
const BEAM_DIR = new THREE.Vector3();
const dummy = new THREE.Object3D();
const tint = new THREE.Color();
const STATUS_TAGS = ["", "", "", ""];

function basic(color: string, opacity = 1, additive = false): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1 || additive,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

export class CombatFx {
  readonly root = new THREE.Group();
  private projectiles: THREE.Mesh[] = [];
  private trails: THREE.Mesh[] = [];
  private hazards: THREE.Group[] = [];
  private bleed: THREE.Mesh[] = [];
  private slam: THREE.Mesh;
  private slamCrack: THREE.Mesh;
  private slamFracture: THREE.Mesh;
  private beam: THREE.Mesh;
  private beamCore: THREE.Mesh;
  private beam2: THREE.Mesh;
  private beam2Core: THREE.Mesh;
  private sparks: THREE.Points;
  private anchor: THREE.Group;
  private floaters: THREE.Sprite[] = [];
  private projMatHostile = glow("#ff6b4a", 2);
  private projMatVex = glow("#6cf0ff", 2);
  private projMatParry = glow("#ffe7a3", 2.2);
  private projMatChakram = glow("#ff9a4a", 2.3);
  private projMatBullet = glow("#ffe7a3", 2.6);
  private trailHostile = basic("#ff6b4a", 0.45, true);
  private trailFriendly = basic("#ffe7a3", 0.5, true);
  private hazardFill = basic("#ff5a3c", 0.28);
  private hazardRing = basic("#ffd0a0", 0.85, true);
  private zones: THREE.Mesh[] = [];
  private particles: THREE.InstancedMesh;
  private orbitMotes: THREE.Mesh[] = [];
  private puzzleRoot = new THREE.Group();
  private puzzleKey = "";
  private chainLine: THREE.Mesh;
  private twinLine: THREE.Mesh;
  private xpOrbs: THREE.InstancedMesh;
  private exitPortal = new THREE.Group();
  private guideBeacon = new THREE.Group();
  private slashes: THREE.Mesh[] = [];
  private slashLife = [0, 0];
  private prevAttack: Record<CharId, number> = { vex: 0, bram: 0 };
  private impactRings: THREE.Mesh[] = [];
  private impactLife: number[] = [];
  private statusMarks: THREE.Mesh[] = [];
  private levelRing: THREE.Mesh;
  private levelLife = 0;
  private lastLevel = 1;
  private lastBurst = 0;
  private roomKey = "";
  private zoneMats = {
    warm: basic("#ffb15a", 0.7, true),
    ice: basic("#9ad8ff", 0.7, true),
    gold: basic("#ffe7a3", 0.7, true),
    pale: basic("#d7f4ff", 0.7, true),
  };

  constructor() {
    this.beam = new THREE.Mesh(GEO.cyl, glow("#d7b8ff", 2.2, 0.38));
    this.beamCore = new THREE.Mesh(GEO.cyl, glow("#f4e8ff", 2.8, 0.92));
    this.beam2 = new THREE.Mesh(GEO.cyl, glow("#9af7ff", 2, 0.34));
    this.beam2Core = new THREE.Mesh(GEO.cyl, glow("#e8ffff", 2.6, 0.9));
    this.beam.visible = false;
    this.beamCore.visible = false;
    this.beam2.visible = false;
    this.beam2Core.visible = false;
    this.root.add(this.beam, this.beamCore, this.beam2, this.beam2Core);

    const sparkPos = new Float32Array(32 * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    this.sparks = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({ color: "#efe0ff", size: 4.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.sparks.visible = false;
    this.root.add(this.sparks);

    this.anchor = new THREE.Group();
    put(this.anchor, GEO.cyl, glow("#6cf0ff", 1.4), 0, 16, 0, 5, 32, 5, false);
    put(this.anchor, GEO.octa, glow("#b48cff", 2), 0, 36, 0, 6, 8, 6, false);
    const rune = put(this.anchor, GEO.torus, glow("#9af7ff", 2), 0, 8, 0, 12, 12, 12, false);
    rune.rotation.x = Math.PI / 2;
    this.anchor.visible = false;
    this.root.add(this.anchor);

    this.slam = new THREE.Mesh(GEO.ring, basic("#f0b35a", 0, true));
    this.slam.rotation.x = -Math.PI / 2;
    this.root.add(this.slam);
    this.slamCrack = new THREE.Mesh(GEO.ring, basic("#ffe7a3", 0, true));
    this.slamCrack.rotation.x = -Math.PI / 2;
    this.root.add(this.slamCrack);
    this.slamFracture = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ map: fractureTexture(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.slamFracture.rotation.x = -Math.PI / 2;
    this.root.add(this.slamFracture);

    const particleMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.92, depthWrite: false });
    this.particles = new THREE.InstancedMesh(GEO.sphere, particleMat, PARTICLE_CAP);
    this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particles.frustumCulled = false;
    this.particles.castShadow = false;
    this.root.add(this.particles);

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
    this.twinLine = new THREE.Mesh(GEO.cyl, glow("#f0c56a", 2.1, 0.55));
    this.twinLine.visible = false;
    this.root.add(this.twinLine);

    const xpMat = glow("#7dffb0", 2.4, 0.92);
    this.xpOrbs = new THREE.InstancedMesh(GEO.sphere, xpMat, 24);
    this.xpOrbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.xpOrbs.frustumCulled = false;
    this.xpOrbs.count = 0;
    this.root.add(this.xpOrbs);

    const ring = new THREE.Mesh(GEO.torus, glow("#ffe7a3", 1.8, 0.88));
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(28, 28, 28);
    const ringB = new THREE.Mesh(GEO.torus, glow("#7ad7ff", 1.6, 0.72));
    ringB.rotation.x = Math.PI / 2;
    ringB.scale.set(20, 20, 20);
    ringB.position.y = 2;
    const disc = new THREE.Mesh(GEO.circle, glow("#7ad7ff", 1.4, 0.36));
    disc.rotation.x = -Math.PI / 2;
    disc.scale.set(22, 22, 1);
    disc.position.y = 1.4;
    const pillar = new THREE.Mesh(GEO.cyl, glow("#9af7ff", 1.35, 0.28));
    pillar.scale.set(8, 78, 8);
    pillar.position.y = 40;
    const core = new THREE.Mesh(GEO.cyl, glow("#fff4c8", 1.8, 0.62));
    core.scale.set(2.6, 86, 2.6);
    core.position.y = 44;
    const halo = new THREE.Mesh(GEO.torus, glow("#ffe7a3", 1.7, 0.8));
    halo.scale.set(16, 22, 16);
    halo.position.y = 28;
    this.exitPortal.add(ring, ringB, disc, pillar, core, halo);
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

    for (let i = 0; i < 2; i++) {
      const slash = new THREE.Mesh(GEO.crescent, basic(i === 0 ? "#d8f4ff" : "#ffe7a3", 0, true));
      slash.rotation.x = -Math.PI / 2;
      slash.visible = false;
      this.slashes.push(slash);
      this.root.add(slash);
    }
    for (let i = 0; i < 8; i++) {
      const impact = new THREE.Mesh(GEO.ring, basic("#fff4c8", 0, true));
      impact.rotation.x = -Math.PI / 2;
      impact.visible = false;
      this.impactRings.push(impact);
      this.impactLife.push(0);
      this.root.add(impact);
    }
    for (let i = 0; i < 16; i++) {
      const mark = new THREE.Mesh(GEO.sphere, glow("#ffffff", 1.8, 0.85));
      mark.visible = false;
      this.statusMarks.push(mark);
      this.root.add(mark);
    }
    this.levelRing = new THREE.Mesh(GEO.ring, basic("#ffe7a3", 0, true));
    this.levelRing.rotation.x = -Math.PI / 2;
    this.levelRing.visible = false;
    this.root.add(this.levelRing);
  }

  sync(world: CombatWorld, time: number): void {
    const key = `${world.floor}:${world.room}:${world.boss ? 1 : 0}`;
    if (key !== this.roomKey) {
      this.roomKey = key;
      this.resetRoom();
    }

    this.syncProjectiles(world, time);
    this.syncHazards(world, time);
    this.syncXp(world, time);
    this.syncParticles(world);
    this.syncImpacts(world);
    this.syncHeroFx(world, time);
    this.syncStatus(world, time);
    this.syncZones(world);
    this.syncPuzzle(world, time);
    this.syncLinks(world);
    this.syncGuide(world, time);
    this.syncFloaters(world);
    this.syncLevel(world);
  }

  private resetRoom(): void {
    this.puzzleKey = "";
    clearGroup(this.puzzleRoot);
    this.lastBurst = 0;
    this.levelLife = 0;
    this.slashLife[0] = 0;
    this.slashLife[1] = 0;
    for (let i = 0; i < this.impactLife.length; i++) this.impactLife[i] = 0;
  }

  private syncProjectiles(world: CombatWorld, time: number): void {
    this.syncList(this.projectiles, world.projectiles.length, () => {
      const m = new THREE.Mesh(GEO.sphere, this.projMatHostile);
      this.root.add(m);
      return m;
    });
    this.syncList(this.trails, world.projectiles.length, () => {
      const m = new THREE.Mesh(GEO.cyl, this.trailHostile);
      this.root.add(m);
      return m;
    });
    world.projectiles.forEach((p, i) => {
      const m = this.projectiles[i]!;
      m.visible = true;
      m.position.set(p.x, 12, p.y);
      const stretch = p.kind === "bullet" ? 1.8 : p.kind === "chakram" ? 1 : 1.15;
      m.scale.set(p.r * stretch, p.kind === "chakram" ? p.r * 0.28 : p.r, p.r);
      m.material =
        p.kind === "bullet" ? this.projMatBullet : p.kind === "chakram" ? this.projMatChakram : p.hostile ? this.projMatHostile : p.from === "parry" ? this.projMatParry : this.projMatVex;
      m.rotation.y = Math.atan2(p.vx, p.vy);
      if (p.kind === "chakram") m.rotation.z = time * 12;
      const trail = this.trails[i]!;
      const spd = Math.hypot(p.vx, p.vy);
      trail.visible = spd > 40;
      if (!trail.visible) return;
      const len = Math.min(28, 8 + spd * 0.04);
      trail.material = p.hostile ? this.trailHostile : this.trailFriendly;
      trail.position.set(p.x - (p.vx / spd) * len * 0.45, 12, p.y - (p.vy / spd) * len * 0.45);
      trail.scale.set(p.r * 0.35, len, p.r * 0.35);
      BEAM_DIR.set(p.vx / spd, 0, p.vy / spd);
      trail.quaternion.setFromUnitVectors(UP, BEAM_DIR);
    });
    for (let i = world.projectiles.length; i < this.projectiles.length; i++) this.projectiles[i]!.visible = false;
    for (let i = world.projectiles.length; i < this.trails.length; i++) this.trails[i]!.visible = false;
  }

  private syncHazards(world: CombatWorld, time: number): void {
    while (this.hazards.length < world.hazards.length) {
      const g = new THREE.Group();
      const fill = new THREE.Mesh(GEO.circle, this.hazardFill.clone());
      fill.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(GEO.ring, this.hazardRing.clone());
      ring.rotation.x = -Math.PI / 2;
      g.add(fill, ring);
      this.hazards.push(g);
      this.root.add(g);
    }
    world.hazards.forEach((h, i) => {
      const g = this.hazards[i]!;
      g.visible = true;
      g.position.set(h.x, 0.7, h.y);
      g.scale.setScalar(h.r);
      const fill = g.children[0] as THREE.Mesh;
      const ring = g.children[1] as THREE.Mesh;
      const telegraph = h.telegraph > 0;
      const fillMat = fill.material as THREE.MeshBasicMaterial;
      fillMat.color.set(telegraph ? "#ff5a3c" : "#ffb15a");
      fillMat.opacity = telegraph ? 0.22 + Math.sin(time * 14) * 0.08 : 0.5;
      ring.scale.setScalar(telegraph ? 1.02 + Math.sin(time * 10) * 0.04 : 0.92);
    });
    for (let i = world.hazards.length; i < this.hazards.length; i++) this.hazards[i]!.visible = false;
  }

  private syncXp(world: CombatWorld, time: number): void {
    const n = Math.min(24, world.xpOrbs.length);
    this.xpOrbs.count = n;
    for (let i = 0; i < n; i++) {
      const orb = world.xpOrbs[i]!;
      dummy.position.set(orb.x, 10 + Math.sin(time * 6 + i) * 2, orb.y);
      dummy.scale.setScalar(4.2);
      dummy.rotation.set(0, time * 2 + i, 0);
      dummy.updateMatrix();
      this.xpOrbs.setMatrixAt(i, dummy.matrix);
    }
    this.xpOrbs.instanceMatrix.needsUpdate = true;
  }

  private syncParticles(world: CombatWorld): void {
    const parts = world.particles;
    const n = Math.min(PARTICLE_CAP, parts.length);
    this.particles.count = n;
    for (let i = 0; i < n; i++) {
      const p = parts[i]!;
      const fade = Math.max(0.08, p.life / p.max);
      dummy.position.set(p.x, 10 + (1 - p.life / p.max) * 16, p.y);
      dummy.scale.setScalar(p.size * 0.52 * fade);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      this.particles.setMatrixAt(i, dummy.matrix);
      tint.set(p.color);
      this.particles.setColorAt(i, tint);
    }
    this.particles.instanceMatrix.needsUpdate = true;
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
  }

  private syncImpacts(world: CombatWorld): void {
    if (world.particles.length > this.lastBurst + 6) {
      const p = world.particles[world.particles.length - 1];
      if (p) this.spawnImpact(p.x, p.y);
    }
    this.lastBurst = world.particles.length;
    for (let i = 0; i < this.impactRings.length; i++) {
      const life = this.impactLife[i]!;
      const mesh = this.impactRings[i]!;
      if (life <= 0) {
        mesh.visible = false;
        continue;
      }
      this.impactLife[i] = life - 0.045;
      mesh.visible = true;
      const t = 1 - life;
      mesh.scale.setScalar(8 + t * 16);
      (mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, life * 0.42);
    }
  }

  private spawnImpact(x: number, y: number): void {
    let slot = 0;
    let worst = 2;
    for (let i = 0; i < this.impactLife.length; i++) {
      if (this.impactLife[i]! < worst) {
        worst = this.impactLife[i]!;
        slot = i;
      }
    }
    this.impactLife[slot] = 1;
    this.impactRings[slot]!.position.set(x, 1.1, y);
  }

  private syncHeroFx(world: CombatWorld, time: number): void {
    (["vex", "bram"] as const).forEach((id, i) => {
      const p = world.players[id];
      const ring = this.bleed[i]!;
      ring.visible = p.state === "soulBleed";
      ring.position.set(p.x, 1.2, p.y);
      ring.scale.setScalar(BLEED_RING_RADIUS);
      ring.rotation.z = time * 1.5;

      if (p.attackCd > this.prevAttack[id] + 0.04) {
        this.slashLife[i] = 1;
        const slash = this.slashes[i]!;
        slash.position.set(p.x + Math.cos(p.facing) * 18, 8, p.y + Math.sin(p.facing) * 18);
        slash.rotation.z = -p.facing;
        slash.scale.setScalar(id === "vex" ? 18 : 15);
      }
      this.prevAttack[id] = p.attackCd;
      const life = this.slashLife[i] ?? 0;
      if (life > 0) {
        const next = life - 0.08;
        this.slashLife[i] = next;
        const slash = this.slashes[i]!;
        slash.visible = next > 0;
        (slash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, next * 0.38);
        slash.scale.multiplyScalar(1.015);
      } else this.slashes[i]!.visible = false;
    });

    if (world.anchor) {
      this.anchor.visible = true;
      this.anchor.position.set(world.anchor.x, 0, world.anchor.y);
      this.anchor.rotation.y = time * 1.4;
      this.anchor.position.y = Math.sin(time * 3) * 1.5;
    } else this.anchor.visible = false;

    if (world.beamTimer > 0) {
      this.placeBeam(this.beam, this.beamCore, world.players.vex, world.anchor ?? world.players.bram, time);
      if (world.anchor) {
        this.beam2.visible = true;
        this.beam2Core.visible = true;
        this.placeBeam(this.beam2, this.beam2Core, world.anchor, world.players.bram, time + 1);
      } else {
        this.beam2.visible = false;
        this.beam2Core.visible = false;
      }
      this.sparks.visible = true;
      this.scatterSparks(world, time);
    } else {
      this.beam.visible = false;
      this.beamCore.visible = false;
      this.beam2.visible = false;
      this.beam2Core.visible = false;
      this.sparks.visible = false;
    }

    this.slam.position.set(world.players.bram.x, 0.8, world.players.bram.y);
    this.slamCrack.position.set(world.players.bram.x, 0.9, world.players.bram.y);
    this.slamFracture.position.set(world.players.bram.x, 0.95, world.players.bram.y);
    const slamMat = this.slam.material as THREE.MeshBasicMaterial;
    const crackMat = this.slamCrack.material as THREE.MeshBasicMaterial;
    const fracMat = this.slamFracture.material as THREE.MeshBasicMaterial;
    if (world.players.bram.abilityCd > 3.05) {
      slamMat.opacity = 0.3;
      crackMat.opacity = 0.26;
      fracMat.opacity = 0.4;
      const grow = 28 + (3.4 - world.players.bram.abilityCd) * 78;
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
  }

  private syncStatus(world: CombatWorld, time: number): void {
    let slot = 0;
    for (const e of world.enemies) {
      if (slot >= this.statusMarks.length) break;
      let tagCount = 0;
      if (e.burn > 0) STATUS_TAGS[tagCount++] = "#ff7a3c";
      if (e.frost > 0) STATUS_TAGS[tagCount++] = "#9ad8ff";
      if (e.marked) STATUS_TAGS[tagCount++] = "#ffe7a3";
      if (e.vulnerable > 0) STATUS_TAGS[tagCount++] = "#d7b8ff";
      for (let t = 0; t < tagCount && slot < this.statusMarks.length; t++) {
        const mark = this.statusMarks[slot]!;
        mark.visible = true;
        const a = time * 2.4 + t * 1.7 + e.id;
        mark.position.set(e.x + Math.cos(a) * (e.radius + 8), 22 + t * 4, e.y + Math.sin(a) * (e.radius + 8));
        mark.scale.setScalar(2.1);
        const mat = mark.material as THREE.MeshStandardMaterial;
        mat.color.set(STATUS_TAGS[t]!);
        mat.emissive.set(STATUS_TAGS[t]!);
        slot++;
      }
    }
    for (let i = slot; i < this.statusMarks.length; i++) this.statusMarks[i]!.visible = false;
  }

  private syncZones(world: CombatWorld): void {
    this.syncList(this.zones, world.zones.length, () => {
      const m = new THREE.Mesh(GEO.ring, this.zoneMats.ice);
      m.rotation.x = -Math.PI / 2;
      this.root.add(m);
      return m;
    });
    world.zones.forEach((z, i) => {
      const m = this.zones[i]!;
      m.visible = true;
      m.position.set(z.x, 0.7, z.y);
      m.scale.setScalar(z.r);
      m.material =
        z.kind === "vortex" || z.kind === "trail" ? this.zoneMats.warm : z.kind === "fissure" || z.kind === "pillar" ? this.zoneMats.ice : z.kind === "orbit" ? this.zoneMats.gold : this.zoneMats.pale;
      (m.material as THREE.MeshBasicMaterial).opacity = Math.min(0.8, z.life);
    });
    for (let i = world.zones.length; i < this.zones.length; i++) this.zones[i]!.visible = false;
  }

  private syncLevel(world: CombatWorld): void {
    if (world.progress.level > this.lastLevel) {
      this.levelLife = 1;
      const midX = (world.players.vex.x + world.players.bram.x) / 2;
      const midZ = (world.players.vex.y + world.players.bram.y) / 2;
      this.levelRing.position.set(midX, 1.3, midZ);
    }
    this.lastLevel = world.progress.level;
    if (this.levelLife > 0) {
      this.levelLife -= 0.03;
      this.levelRing.visible = true;
      this.levelRing.scale.setScalar(20 + (1 - this.levelLife) * 70);
      (this.levelRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, this.levelLife);
    } else this.levelRing.visible = false;
  }

  private syncGuide(world: CombatWorld, time: number): void {
    this.exitPortal.visible = world.cleared;
    if (world.cleared) {
      this.exitPortal.position.set(EXIT_PORTAL.x, 0, EXIT_PORTAL.y);
      this.exitPortal.rotation.y = time * 1.4;
      this.exitPortal.position.y = Math.sin(time * 3) * 1.2;
      const inner = this.exitPortal.children[1];
      if (inner) inner.rotation.z = -time * 2.2;
      const halo = this.exitPortal.children[5];
      if (halo) halo.rotation.y = time * 1.8;
    }
    const target = guideTarget(world);
    this.guideBeacon.visible = !!target;
    if (!target) return;
    this.guideBeacon.position.set(target.x, 0, target.y);
    this.guideBeacon.rotation.y = time * 2.2;
    const bob = this.guideBeacon.children[1];
    if (bob) bob.position.y = 26 + Math.sin(time * 4) * 4;
  }

  private placeLink(mesh: THREE.Mesh, a: { x: number; y: number }, b: { x: number; y: number }, time: number, radius: number): void {
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    mesh.position.set((a.x + b.x) / 2, 16 + Math.sin(time * 18) * 0.8, (a.y + b.y) / 2);
    mesh.scale.set(radius, len, radius);
    BEAM_DIR.set(dx / len, 0, dz / len);
    mesh.quaternion.setFromUnitVectors(UP, BEAM_DIR);
  }

  private placeBeam(mesh: THREE.Mesh, core: THREE.Mesh, a: { x: number; y: number }, b: { x: number; y: number }, time: number): void {
    mesh.visible = true;
    core.visible = true;
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    const y = 16 + Math.sin(time * 18) * 0.8;
    mesh.position.set((a.x + b.x) / 2, y, (a.y + b.y) / 2);
    core.position.copy(mesh.position);
    mesh.scale.set(2.15 + Math.sin(time * 22) * 0.18, len, 2.15);
    core.scale.set(0.85, len, 0.85);
    BEAM_DIR.set(dx / len, 0, dz / len);
    mesh.quaternion.setFromUnitVectors(UP, BEAM_DIR);
    core.quaternion.copy(mesh.quaternion);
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
      pos.setXYZ(i, p0.x + (p1.x - p0.x) * u, 16 + Math.sin(time * 20 + i) * 5, p0.y + (p1.y - p0.y) * u);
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
      const pop = (f.size ?? 1) * (1.15 + (1 - fade) * 0.28);
      const rise = f.rise === false ? 0 : (1 - fade) * 16;
      sprite.position.set(f.x, 36 + rise, f.y);
      let canvas = sprite.userData.canvas as HTMLCanvasElement | undefined;
      if (!canvas) {
        canvas = document.createElement("canvas");
        sprite.userData.canvas = canvas;
        sprite.material.map = new THREE.CanvasTexture(canvas);
      }
      const stamp = `${f.text}|${f.color}|${fade.toFixed(2)}`;
      if (sprite.userData.stamp !== stamp) {
        sprite.userData.stamp = stamp;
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
        g.globalAlpha = fade;
        g.strokeText(f.text, width / 2, 46);
        g.fillStyle = crit ? "#ffe7a3" : markTone(f) ? "#9af7ff" : f.color;
        g.fillText(f.text, width / 2, 46);
        sprite.userData.sw = width;
        sprite.material.map!.needsUpdate = true;
      }
      const width = (sprite.userData.sw as number) || 192;
      sprite.scale.set((width / 192) * 56 * pop, 26 * pop, 1);
    });
    for (let i = world.floaters.length; i < this.floaters.length; i++) this.floaters[i]!.visible = false;
  }

  private syncLinks(world: CombatWorld): void {
    let binder: (typeof world.enemies)[number] | undefined;
    let solis: (typeof world.enemies)[number] | undefined;
    let umbra: (typeof world.enemies)[number] | undefined;
    for (const e of world.enemies) {
      if (world.chainBind && e.id === world.chainBind.enemyId) binder = e;
      if (e.kind === "solis" && e.hp > 0) solis = e;
      if (e.kind === "umbra" && e.hp > 0) umbra = e;
    }
    if (world.chainBind) {
      const hero = world.players[world.chainBind.hero];
      if (binder && hero.state === "alive") {
        this.placeLink(this.chainLine, hero, binder, world.time, 2.2);
        this.chainLine.visible = true;
      } else this.chainLine.visible = false;
    } else this.chainLine.visible = false;

    if (solis && umbra) {
      this.placeLink(this.twinLine, solis, umbra, world.time, 1.05);
      this.twinLine.visible = true;
    } else this.twinLine.visible = false;
  }

  private syncPuzzle(world: CombatWorld, time: number): void {
    const puzzle = world.puzzle;
    const key = puzzle ? `${puzzle.kind}:${puzzle.beamLinked}:${puzzle.relayIndex}:${puzzle.vexOn}:${puzzle.bramOn}:${puzzle.solved}` : "";
    if (key !== this.puzzleKey) {
      this.puzzleKey = key;
      clearGroup(this.puzzleRoot);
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

    const mark = (x: number, y: number, mat: THREE.Material, r: number, name?: string) => {
      const ring = new THREE.Mesh(GEO.torus, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 1.2, y);
      ring.scale.setScalar(r * 1.08);
      if (name) ring.name = name;
      this.puzzleRoot.add(ring);
      const disc = new THREE.Mesh(GEO.circle, mat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(x, 0.9, y);
      disc.scale.setScalar(r * 0.72);
      this.puzzleRoot.add(disc);
      return ring;
    };

    if (puzzle.kind === "prism") {
      mark(puzzle.emitter.x, puzzle.emitter.y, amber, 16);
      mark(puzzle.reflector.x, puzzle.reflector.y, cyan, 18);
      mark(puzzle.receiver.x, puzzle.receiver.y, violet, 16);
      mark(puzzle.vault.x, puzzle.vault.y, amber, 20);
      const emitterCore = new THREE.Mesh(GEO.octa, amber);
      emitterCore.position.set(puzzle.emitter.x, 22, puzzle.emitter.y);
      emitterCore.scale.set(6, 10, 6);
      emitterCore.userData.spin = true;
      emitterCore.userData.bob = true;
      emitterCore.userData.baseY = 22;
      this.puzzleRoot.add(emitterCore);
      const reflectorCore = new THREE.Mesh(GEO.octa, cyan);
      reflectorCore.position.set(puzzle.reflector.x, 26, puzzle.reflector.y);
      reflectorCore.scale.set(7, 12, 7);
      reflectorCore.userData.spin = true;
      reflectorCore.userData.bob = true;
      reflectorCore.userData.baseY = 26;
      this.puzzleRoot.add(reflectorCore);
      const crystal = new THREE.Mesh(GEO.octa, puzzle.beamLinked ? cyan : violet);
      crystal.position.set(puzzle.receiver.x, 28, puzzle.receiver.y);
      crystal.scale.setScalar(10);
      crystal.userData.spin = true;
      crystal.userData.bob = true;
      crystal.userData.baseY = 28;
      this.puzzleRoot.add(crystal);
      const beamA = new THREE.Mesh(GEO.cyl, glow("#ffb15a", 1.8, 0.92));
      this.aimBeam(beamA, puzzle.emitter, puzzle.reflector, 1.8);
      const beamB = new THREE.Mesh(GEO.cyl, glow(puzzle.beamLinked ? "#7ad7ff" : "#5a4870", puzzle.beamLinked ? 1.8 : 0.6, 0.9));
      this.aimBeam(beamB, puzzle.reflector, puzzle.receiver, 1.8);
      beamB.name = "prismBeam";
      const coreA = new THREE.Mesh(GEO.cyl, glow("#fff1c8", 2.4, 0.95));
      this.aimBeam(coreA, puzzle.emitter, puzzle.reflector, 0.55);
      const coreB = new THREE.Mesh(GEO.cyl, glow(puzzle.beamLinked ? "#e8ffff" : "#8a78a0", 2.2, 0.9));
      this.aimBeam(coreB, puzzle.reflector, puzzle.receiver, 0.55);
      this.puzzleRoot.add(beamA, beamB, coreA, coreB);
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

  private aimBeam(mesh: THREE.Mesh, a: { x: number; y: number }, b: { x: number; y: number }, radius = 1.3): void {
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz) || 1;
    mesh.position.set((a.x + b.x) / 2, 16, (a.y + b.y) / 2);
    mesh.scale.set(radius, len, radius);
    BEAM_DIR.set(dx / len, 0, dz / len);
    mesh.quaternion.setFromUnitVectors(UP, BEAM_DIR);
  }

  private syncList(list: THREE.Mesh[], count: number, make: () => THREE.Mesh): void {
    while (list.length < count) list.push(make());
  }
}

function markTone(f: { text: string; color: string }): boolean {
  return f.text === "MARK" || f.color === "#6cf0ff";
}
