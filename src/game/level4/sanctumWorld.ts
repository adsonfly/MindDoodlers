/**
 * Level 4 Zone 3 — Citadel Sanctum & The Rift Architect (`src/game/level4/sanctumWorld.ts`).
 *
 * Grand final boss arena with 4 solid pillars (bonk-stagger charges!), 2 Gravity Anchor pedestals,
 * The Rift Architect colossus (breakable energy shield, rotating halo, crystal blade arm, glowing core),
 * expanding Gravity-Shift Shockwave Ring, and synced Mirror Clone visuals.
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { SANCTUM_ARENA_RADIUS } from "./level4Logic";
import type { ArchitectBossState } from "./types";

export interface SanctumWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  anchorPositions: ReadonlyArray<{ x: number; z: number }>;
  update(
    timeSec: number,
    state: {
      boss: ArchitectBossState;
      bossRiseK: number;
      anchorReady: boolean;
      tetherBeamAge: number;
      finaleBeamK: number;
      pacified: boolean;
    },
  ): void;
  dispose(): void;
}

export function buildSanctumWorld(): SanctumWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const floorMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#312e81", "#1e1b4b", "#0f172a", 45, [7, 7]),
    roughness: 0.76,
    metalness: 0.16,
  });
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(SANCTUM_ARENA_RADIUS, SANCTUM_ARENA_RADIUS + 1.1, 1.2, 32),
    floorMat,
  );
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  root.add(floor);

  // Outer golden arena rim + inner sanctum circle
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(SANCTUM_ARENA_RADIUS - 0.15, 0.24, 8, 40),
    new THREE.MeshBasicMaterial({ color: "#fbbf24" }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  markNoInk(rim);
  root.add(rim);

  // 4 solid tall Sanctum Pillars (lure Architect charge into them for bonk-stagger!)
  const pillarMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#475569", "#334155", "#1e1b4b", 46, [3, 3]),
    roughness: 0.74,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#fbbf24", roughness: 0.3, metalness: 0.72 });
  const pillarCoords: Array<[number, number]> = [
    [-7.6, -5.8],
    [7.6, -5.8],
    [-7.6, 5.4],
    [7.6, 5.4],
  ];
  for (let i = 0; i < pillarCoords.length; i++) {
    const [x, z] = pillarCoords[i];
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.7, 7.6, 1.7), pillarMat);
    p.position.set(x, 3.8, z);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.42, 1.92), goldMat);
    band.position.set(x, 3.2, z);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: "#38bdf8" }));
    crystal.position.set(x, 8.2, z);
    markNoInk(crystal);
    root.add(p, band, crystal);
    colliders.push({
      id: `sanctum_pillar_${i}`,
      minX: x - 0.85,
      maxX: x + 0.85,
      minY: 0,
      maxY: 7.6,
      minZ: z - 0.85,
      maxZ: z + 0.85,
      kind: "wall",
      active: true,
    });
  }

  // 2 Gravity Anchor pedestals (overload Architect's shield!)
  const anchorPositions: ReadonlyArray<{ x: number; z: number }> = [
    { x: -10.8, z: 0 },
    { x: 10.8, z: 0 },
  ];
  const anchorOrbs: THREE.Mesh[] = [];
  for (const ap of anchorPositions) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 1.2, 10), goldMat);
    base.position.set(ap.x, 0.6, ap.z);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
    );
    orb.position.set(ap.x, 1.85, ap.z);
    markNoInk(orb);
    root.add(base, orb);
    anchorOrbs.push(orb);
  }

  // Ground telegraph circle under Architect during charge/slash/shockwave windups
  const bossTelegraphMat = new THREE.MeshBasicMaterial({
    color: "#f43f5e",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const bossTelegraph = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.85, 28), bossTelegraphMat);
  bossTelegraph.rotation.x = -Math.PI / 2;
  bossTelegraph.position.y = 0.06;
  bossTelegraph.visible = false;
  markNoInk(bossTelegraph);
  root.add(bossTelegraph);

  // Expanding Gravity-Shift Shockwave Ring
  const waveRingMat = new THREE.MeshBasicMaterial({
    color: "#c084fc",
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const waveRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 40), waveRingMat);
  waveRing.rotation.x = -Math.PI / 2;
  waveRing.position.y = 0.25;
  waveRing.visible = false;
  markNoInk(waveRing);
  root.add(waveRing);

  // ---- THE RIFT ARCHITECT (3D Colossus Rig) ----
  const bossGroup = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: "#1e1b4b", roughness: 0.35, metalness: 0.55 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 2.8, 8), bodyMat);
  torso.position.y = 1.9;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), bodyMat);
  head.position.y = 4.0;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.55), new THREE.MeshBasicMaterial({ color: "#f43f5e" }));
  visor.position.set(0, 4.05, 0.58);
  const coreMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), coreMat);
  coreMesh.position.set(0, 2.15, 1.15);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.14, 8, 28), goldMat);
  halo.position.set(0, 3.3, -0.35);

  const leftPrism = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), goldMat);
  leftPrism.position.set(-2.15, 3.1, 0);
  const rightPrism = leftPrism.clone();
  rightPrism.position.x = 2.15;

  const bladeArm = new THREE.Group();
  bladeArm.position.set(1.6, 2.4, 0.5);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.52, 2.6),
    new THREE.MeshBasicMaterial({ color: "#f43f5e" }),
  );
  blade.position.z = 1.3;
  bladeArm.add(blade);

  const shieldMat = new THREE.MeshBasicMaterial({
    color: "#38bdf8",
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shieldSphere = new THREE.Mesh(new THREE.SphereGeometry(2.55, 18, 14), shieldMat);
  shieldSphere.position.y = 2.2;

  markNoInk(visor);
  markNoInk(coreMesh);
  markNoInk(blade);
  markNoInk(shieldSphere);
  bossGroup.add(torso, head, visor, coreMesh, halo, leftPrism, rightPrism, bladeArm, shieldSphere);
  root.add(bossGroup);

  // Anchor overload beam descending on Architect
  const tetherMat = new THREE.MeshBasicMaterial({
    color: "#38bdf8",
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const tetherBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.85, 14, 12, 1, true), tetherMat);
  tetherBeam.position.y = 7.0;
  tetherBeam.visible = false;
  markNoInk(tetherBeam);
  root.add(tetherBeam);

  // World Reborn Golden Sky Beam
  const finaleBeamMat = new THREE.MeshBasicMaterial({
    color: "#fde047",
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const finaleBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.2, 42, 20, 1, true), finaleBeamMat);
  finaleBeam.position.set(0, 20, 0);
  finaleBeam.visible = false;
  markNoInk(finaleBeam);
  root.add(finaleBeam);

  // Pool of up to 3 solid Mirror Clone visual meshes
  const clonePool: Array<{
    group: THREE.Group;
    bodyMat: THREE.MeshBasicMaterial;
    telegraph: THREE.Mesh;
  }> = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const cm = new THREE.MeshBasicMaterial({ color: "#a855f7" });
    const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 4, 8), cm);
    t.position.y = 0.92;
    const hd = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshBasicMaterial({ color: "#f43f5e" }));
    hd.position.y = 1.72;
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.25), new THREE.MeshBasicMaterial({ color: "#fda4af" }));
    bl.position.set(0.45, 1.0, 0.55);
    const tg = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.12, 20),
      new THREE.MeshBasicMaterial({ color: "#f43f5e", side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
    );
    tg.rotation.x = -Math.PI / 2;
    tg.position.y = 0.06;
    tg.visible = false;
    g.add(t, hd, bl, tg);
    markNoInk(g);
    root.add(g);
    clonePool.push({ group: g, bodyMat: cm, telegraph: tg });
  }

  return {
    root,
    colliders,
    anchorPositions,
    update(timeSec, state) {
      const b = state.boss;
      const hover = state.pacified ? 0.6 : Math.sin(timeSec * 2.8) * 0.22;
      bossGroup.position.set(b.x, (1 - state.bossRiseK) * -6.0 + hover, b.z);
      bossGroup.rotation.y = b.yaw;
      bossGroup.visible = b.action !== "defeated" || state.pacified;

      halo.rotation.z = timeSec * (b.phase === 3 ? 3.2 : 1.5);
      leftPrism.position.y = 3.1 + Math.sin(timeSec * 4.0) * 0.35;
      rightPrism.position.y = 3.1 + Math.cos(timeSec * 4.0) * 0.35;
      coreMesh.rotation.y = timeSec * 4.5;
      coreMesh.scale.setScalar(0.85 + b.coreExposed * 0.55);
      coreMat.color.set(state.pacified ? "#fde047" : b.action === "staggered" ? "#fde047" : b.phase === 3 ? "#f43f5e" : "#38bdf8");

      bodyMat.color.set(b.hitFlashTimer > 0 ? "#ffffff" : state.pacified ? "#fde047" : "#1e1b4b");
      bodyMat.emissive.set(b.hitFlashTimer > 0 ? "#ffffff" : state.pacified ? "#fbbf24" : "#312e81");
      bodyMat.emissiveIntensity = b.hitFlashTimer > 0 ? 1.0 : state.pacified ? 0.45 : 0.28;

      shieldSphere.visible = b.shieldActive && !state.pacified && b.action !== "defeated";
      shieldMat.opacity = 0.22 + Math.sin(timeSec * 6.5) * 0.08;

      // Blade swing animation
      if (b.action === "windup_slash") {
        bladeArm.rotation.y = -0.95;
      } else if (b.action === "slash") {
        bladeArm.rotation.y = 1.1;
      } else {
        bladeArm.rotation.y = Math.sin(timeSec * 2.2) * 0.14;
      }

      // Ground attack telegraph
      const danger =
        b.action === "windup_slash" || b.action === "windup_charge" || b.action === "windup_ring";
      bossTelegraph.visible = danger && !state.pacified;
      if (danger) {
        bossTelegraph.position.set(b.x, 0.06, b.z);
        const pulse = 1.0 + Math.sin(timeSec * 18) * 0.12;
        bossTelegraph.scale.setScalar(pulse);
        bossTelegraphMat.color.set(b.action === "windup_ring" ? "#c084fc" : "#f43f5e");
      }

      // Shockwave ring
      if (b.shockwaveRadius >= 0) {
        waveRing.visible = true;
        waveRing.position.set(b.x, 0.24, b.z);
        waveRing.scale.setScalar(b.shockwaveRadius);
      } else {
        waveRing.visible = false;
      }

      // Anchor orbs
      for (let i = 0; i < anchorOrbs.length; i++) {
        const ao = anchorOrbs[i];
        ao.rotation.y = timeSec * 3.0 + i;
        ao.position.y = 1.85 + Math.sin(timeSec * 3.5 + i) * 0.15;
        (ao.material as THREE.MeshBasicMaterial).color.set(state.anchorReady ? "#38bdf8" : "#475569");
      }

      // Tether beam
      if (state.tetherBeamAge >= 0 && state.tetherBeamAge < 1.2) {
        tetherBeam.visible = true;
        tetherBeam.position.set(b.x, 7.0, b.z);
        tetherMat.opacity = (1 - state.tetherBeamAge / 1.2) * 0.85;
      } else {
        tetherBeam.visible = false;
      }

      // Golden World Reborn Finale Beam
      if (state.finaleBeamK > 0) {
        finaleBeam.visible = true;
        finaleBeamMat.opacity = state.finaleBeamK * 0.65;
        finaleBeam.scale.set(0.4 + state.finaleBeamK * 1.4, 1, 0.4 + state.finaleBeamK * 1.4);
      } else {
        finaleBeam.visible = false;
      }

      // Sync Mirror Clones
      for (let i = 0; i < clonePool.length; i++) {
        const vis = clonePool[i];
        const c = b.clones[i];
        if (!c || c.action === "defeated") {
          vis.group.visible = false;
          continue;
        }
        vis.group.visible = true;
        vis.group.position.set(c.x, 0, c.z);
        vis.group.rotation.y = c.yaw;
        vis.bodyMat.color.set(
          c.hitFlash > 0 ? "#ffffff" : c.action === "staggered" ? "#38bdf8" : c.action === "windup_lunge" ? "#f43f5e" : "#a855f7",
        );
        vis.telegraph.visible = c.action === "windup_lunge" || c.action === "lunge";
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
