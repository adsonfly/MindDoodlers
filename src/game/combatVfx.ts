/**
 * Zero-GC Pooled Combat VFX (`src/game/combatVfx.ts`).
 *
 * Provides crisp, mobile-friendly combat feedback without allocating meshes or vectors per frame:
 *  - Directional crescent slash arc aligned cleanly along the attacker's real forward yaw (+Z)
 *    with 3-hit combo sweeps (right->left, reverse left->right, wide twin-glow Finisher slam!)
 *  - Pre-allocated ring buffer of flying impact spark shards & expanding shock rings
 *  - Pre-allocated 3D Chain Orb visuals (floating cyan gravity shards & spinning brass gears)
 *  - Pre-allocated Homing Energy Bolts that whip straight from popped chain orbs into the enemy core
 *  - Pre-allocated Dash Afterimage ghosts for Thief shadow lunges & Hero perfect dodges
 */
import * as THREE from "three";
import { markNoInk } from "../engine/style_core";
import type { ChainOrb } from "./chainCombat";

interface SparkParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

interface HomingBolt {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  startX: number;
  startY: number;
  startZ: number;
  age: number;
  duration: number;
  damage: number;
  chainIndex: number;
  active: boolean;
}

interface AfterimageGhost {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
}

interface ChainOrbVisual {
  group: THREE.Group;
  shard: THREE.Mesh;
  gear: THREE.Group;
  gearRingMat: THREE.MeshBasicMaterial;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  shardMat: THREE.MeshBasicMaterial;
}

const SHARED_SPARK_GEO = new THREE.OctahedronGeometry(0.12, 0);
const SHARED_IMPACT_RING_GEO = new THREE.RingGeometry(0.28, 0.44, 22);
const SHARED_BOLT_GEO = new THREE.OctahedronGeometry(0.19, 0);
const SHARED_GHOST_GEO = new THREE.CapsuleGeometry(0.32, 0.72, 4, 8);
const SHARED_ORB_SHARD_GEO = new THREE.OctahedronGeometry(0.32, 0);
const SHARED_ORB_GEAR_GEO = new THREE.TorusGeometry(0.28, 0.085, 6, 10);
const SHARED_ORB_HALO_GEO = new THREE.RingGeometry(0.38, 0.56, 16);

/** Create a crisp horizontal crescent slash mesh oriented along local +Z (so group.rotation.y = yaw aims straight ahead!). */
export function createSlashArcMesh(innerR: number, outerR: number, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const sleekInner = Math.max(innerR, outerR - 0.62);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const arc = new THREE.Mesh(
    new THREE.RingGeometry(sleekInner, outerR, 20, 1, -0.88, 1.76),
    mat,
  );
  // Euler XYZ: Rz(+PI/2) maps +X -> +Y, then Rx(+PI/2) maps +Y -> +Z (straight forward along yaw!)
  arc.rotation.x = Math.PI / 2;
  arc.rotation.z = Math.PI / 2;
  arc.renderOrder = 5;

  const trailMat = new THREE.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(outerR - 0.14, outerR + 0.05, 20, 1, -0.82, 1.64),
    trailMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 2;
  rim.position.y = 0.025;
  rim.renderOrder = 6;

  g.add(arc, rim);
  g.visible = false;
  markNoInk(g);
  return g;
}

/** Animate a forward slash arc sweep cleanly anchored to attacker position, yaw, and 3-hit combo step. */
export function updateSlashArcMesh(
  slash: THREE.Group,
  x: number,
  y: number,
  z: number,
  yaw: number,
  remainingSec: number,
  durationSec: number,
  scale = 1.0,
  comboStep: 1 | 2 | 3 = 1,
  colorHex?: string,
): void {
  if (remainingSec <= 0) {
    slash.visible = false;
    return;
  }
  const progress = Math.max(0, Math.min(1, 1 - remainingSec / durationSec));
  slash.visible = true;
  slash.position.set(x, y, z);

  // Hit 1: right->left sweep | Hit 2: reverse left->right sweep | Hit 3: wide straight-ahead finisher slam
  const sweep =
    comboStep === 2
      ? -0.62 + progress * 1.24
      : comboStep === 3
        ? (0.28 - progress * 0.56)
        : 0.58 - progress * 1.16;
  slash.rotation.y = yaw + sweep;
  slash.rotation.z = comboStep === 2 ? -0.22 : comboStep === 3 ? 0 : 0.14;
  const comboBoost = comboStep === 3 ? 1.38 : comboStep === 2 ? 1.12 : 1.0;
  slash.scale.setScalar(scale * comboBoost * (0.86 + progress * 0.34));

  const opacity = Math.pow(1 - progress, 0.72) * 0.96;
  for (let i = 0; i < slash.children.length; i++) {
    const m = slash.children[i] as THREE.Mesh;
    const mat = m.material as THREE.MeshBasicMaterial;
    if (i === 0 && colorHex) {
      mat.color.set(colorHex);
    }
    mat.opacity = i === 0 ? opacity * 0.88 : opacity;
  }
}

export interface BoltImpactEvent {
  damage: number;
  chainIndex: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export class CombatVfxPool {
  readonly group = new THREE.Group();
  private readonly sparks: SparkParticle[] = [];
  private readonly rings: ImpactRing[] = [];
  private readonly bolts: HomingBolt[] = [];
  private readonly ghosts: AfterimageGhost[] = [];
  private readonly orbVisuals: ChainOrbVisual[] = [];
  private sparkCursor = 0;
  private ringCursor = 0;
  private ghostCursor = 0;

  constructor(sparkCount = 32, ringCount = 6, boltCount = 10, orbPoolSize = 12) {
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#fde047",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(SHARED_SPARK_GEO, mat);
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.group.add(mesh);
      this.sparks.push({ mesh, mat, vx: 0, vy: 0, vz: 0, age: -1, life: 0.36 });
    }
    for (let i = 0; i < ringCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#7dd3fc",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(SHARED_IMPACT_RING_GEO, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, age: -1, life: 0.32, maxScale: 3.0 });
    }
    for (let i = 0; i < boltCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(SHARED_BOLT_GEO, mat);
      mesh.visible = false;
      mesh.renderOrder = 7;
      this.group.add(mesh);
      this.bolts.push({
        mesh,
        mat,
        startX: 0,
        startY: 0,
        startZ: 0,
        age: 0,
        duration: 0.22,
        damage: 0,
        chainIndex: 0,
        active: false,
      });
    }
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(SHARED_GHOST_GEO, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.ghosts.push({ mesh, mat, age: -1, life: 0.26 });
    }
    for (let i = 0; i < orbPoolSize; i++) {
      const g = new THREE.Group();
      g.visible = false;
      const shardMat = new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.96,
      });
      const shard = new THREE.Mesh(SHARED_ORB_SHARD_GEO, shardMat);
      const gear = new THREE.Group();
      const gearRingMat = new THREE.MeshBasicMaterial({ color: "#fbbf24" });
      const gearRing = new THREE.Mesh(SHARED_ORB_GEAR_GEO, gearRingMat);
      const gearCore = new THREE.Mesh(
        SHARED_BOLT_GEO,
        new THREE.MeshBasicMaterial({ color: "#fff7ed" }),
      );
      gearCore.scale.setScalar(0.82);
      gear.add(gearRing, gearCore);
      const haloMat = new THREE.MeshBasicMaterial({
        color: "#7dd3fc",
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const halo = new THREE.Mesh(SHARED_ORB_HALO_GEO, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.84;
      g.add(shard, gear, halo);
      this.group.add(g);
      this.orbVisuals.push({ group: g, shard, gear, gearRingMat, halo, haloMat, shardMat });
    }
    markNoInk(this.group);
  }

  /** Spawn a crisp radial impact burst + expanding shockwave ring at the exact contact point. */
  spawnHitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    opts?: { count?: number; speed?: number; ringScale?: number; life?: number },
  ): void {
    const count = opts?.count ?? 10;
    const speed = opts?.speed ?? 5.5;
    const life = opts?.life ?? 0.34;
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor % this.sparks.length];
      this.sparkCursor++;
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.65 + Math.random() * 0.6);
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(0.85 + Math.random() * 0.7);
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.6 + Math.random() * 2.8;
      p.vz = Math.sin(angle) * spd;
      p.age = 0;
      p.life = life * (0.8 + Math.random() * 0.4);
      p.mat.color.set(colorHex);
      p.mat.opacity = 1;
      p.mesh.visible = true;
    }

    const r = this.rings[this.ringCursor % this.rings.length];
    this.ringCursor++;
    r.mesh.position.set(x, Math.max(0.08, y * 0.12), z);
    r.mesh.scale.setScalar(0.5);
    r.age = 0;
    r.life = 0.28;
    r.maxScale = opts?.ringScale ?? 3.6;
    r.mat.color.set(colorHex);
    r.mat.opacity = 0.92;
    r.mesh.visible = true;
  }

  /** Spawn a homing energy bolt straight from a popped Chain Orb toward the active enemy/boss. */
  spawnHomingBolt(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    damage: number,
    chainIndex: number,
  ): void {
    const slot = this.bolts.find((b) => !b.active) ?? this.bolts[0];
    slot.active = true;
    slot.startX = x;
    slot.startY = y;
    slot.startZ = z;
    slot.age = 0;
    slot.duration = 0.22;
    slot.damage = damage;
    slot.chainIndex = chainIndex;
    slot.mat.color.set(colorHex);
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(1.3);
    slot.mesh.visible = true;
  }

  /** Spawn a quick glowing silhouette afterimage for dashes, shadow lunges, and Perfect Dodges. */
  spawnAfterimage(x: number, y: number, z: number, colorHex: string, scale = 1.0): void {
    const g = this.ghosts[this.ghostCursor % this.ghosts.length];
    this.ghostCursor++;
    g.mesh.position.set(x, y + 0.85, z);
    g.mesh.scale.setScalar(scale);
    g.mat.color.set(colorHex);
    g.mat.opacity = 0.56;
    g.age = 0;
    g.life = 0.26;
    g.mesh.visible = true;
  }

  /** Sync 3D visuals for floating Chain Orbs (diamond shards or spinning brass gears). */
  syncChainOrbs(orbs: ReadonlyArray<ChainOrb>, totalTime: number): void {
    for (let i = 0; i < this.orbVisuals.length; i++) {
      const vis = this.orbVisuals[i];
      if (i >= orbs.length) {
        vis.group.visible = false;
        continue;
      }
      const o = orbs[i];
      const bob = Math.sin(totalTime * 5.2 + o.id) * 0.1;
      const queuedPulse = o.state === "queued" ? 1.38 + Math.sin(totalTime * 42) * 0.22 : 1.0;
      vis.group.visible = true;
      vis.group.position.set(o.x, o.y + bob, o.z);
      vis.shard.visible = o.kind === "shard";
      vis.gear.visible = o.kind === "gear";
      if (o.kind === "shard") {
        vis.shard.rotation.y = totalTime * 3.8 + o.id;
        vis.shard.rotation.x = Math.sin(totalTime * 2.5 + o.id) * 0.25;
        vis.shard.scale.setScalar(queuedPulse);
        vis.shardMat.color.set(o.state === "queued" ? "#ffffff" : "#38bdf8");
      } else {
        vis.gear.rotation.y = totalTime * 4.2 + o.id;
        vis.gear.rotation.x = Math.sin(totalTime * 2.8 + o.id) * 0.22;
        vis.gear.scale.setScalar(queuedPulse * 1.15);
        vis.gearRingMat.color.set(o.state === "queued" ? "#ffffff" : "#fbbf24");
      }
      vis.halo.position.y = -Math.max(0.06, o.y + bob - 0.08);
      const hScale = (o.state === "queued" ? 1.45 : 0.95 + Math.sin(totalTime * 6 + o.id) * 0.12);
      vis.halo.scale.setScalar(hScale);
      vis.haloMat.color.set(o.state === "queued" ? "#fde047" : o.kind === "gear" ? "#f59e0b" : "#38bdf8");
      vis.haloMat.opacity = o.state === "queued" ? 0.95 : 0.62;
    }
  }

  /** Advance active sparks, shock rings, afterimages & homing bolts (returning bolt impacts!). */
  update(
    dt: number,
    boltTargetX = 0,
    boltTargetY = 1.6,
    boltTargetZ = 0,
  ): BoltImpactEvent[] {
    const impacts: BoltImpactEvent[] = [];
    if (dt <= 0) return impacts;

    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (p.age < 0) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.age = -1;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.vy -= 11.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 11;
      p.mesh.rotation.y += dt * 9;
      p.mesh.scale.setScalar((1 - k * 0.72) * 1.15);
      p.mat.opacity = 1 - k * k;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.age < 0) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.age = -1;
        r.mesh.visible = false;
        continue;
      }
      const k = r.age / r.life;
      const ease = 1 - (1 - k) * (1 - k);
      r.mesh.scale.setScalar(0.5 + ease * r.maxScale);
      r.mat.opacity = (1 - k) * 0.88;
    }

    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      if (g.age < 0) continue;
      g.age += dt;
      if (g.age >= g.life) {
        g.age = -1;
        g.mesh.visible = false;
        continue;
      }
      const k = g.age / g.life;
      g.mat.opacity = (1 - k) * 0.54;
      g.mesh.scale.set(1 + k * 0.14, 1 - k * 0.08, 1 + k * 0.14);
    }

    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      b.age += dt;
      const k = Math.min(1, b.age / b.duration);
      const ease = k * k;
      const arcY = Math.sin(k * Math.PI) * 1.9;
      b.mesh.position.set(
        b.startX + (boltTargetX - b.startX) * ease,
        b.startY + (boltTargetY - b.startY) * ease + arcY,
        b.startZ + (boltTargetZ - b.startZ) * ease,
      );
      b.mesh.rotation.x += dt * 16;
      b.mesh.rotation.y += dt * 14;
      b.mesh.scale.setScalar(1.25 - k * 0.35);
      if (k >= 1) {
        b.active = false;
        b.mesh.visible = false;
        impacts.push({
          damage: b.damage,
          chainIndex: b.chainIndex,
          targetX: boltTargetX,
          targetY: boltTargetY,
          targetZ: boltTargetZ,
        });
      }
    }

    return impacts;
  }

  dispose(): void {
    for (const p of this.sparks) p.mat.dispose();
    for (const r of this.rings) r.mat.dispose();
    for (const b of this.bolts) b.mat.dispose();
    for (const g of this.ghosts) g.mat.dispose();
    for (const o of this.orbVisuals) {
      o.shardMat.dispose();
      o.gearRingMat.dispose();
      o.haloMat.dispose();
    }
  }
}
