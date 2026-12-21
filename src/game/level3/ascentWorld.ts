import { painted, inlay } from "../chapterArt";
/**
 * Level 3 Scene B — Clockwork Ascent (`src/game/level3/ascentWorld.ts`).
 *
 * Vertical 3-tier interior of the Giant Clock Tower:
 *  - Tier 1 (y = 0..8): Escapement Floor & Brass Cog Steps
 *  - Tier 2 (y = 8..16): Pendulum Gallery & Gravity Lift Pad
 *  - Tier 3 (y = 16..24): Belfry Spire & Summit Portal
 *  - Uses tier-based visibility culling + static geometry batching so mobile GPUs stay ice-cool.
 */
import * as THREE from "three";
import { pbrBox, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import { makePaintedMetalMat, texAshlarStone, texPaintedPlanks } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { ASCENT_PENDULUMS, computePendulumBobPosition } from "./level3Logic";

export interface GravityLiftPad {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  boostVy: number;
}

export interface AscentWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  camBlockers: THREE.Object3D[];
  liftPads: GravityLiftPad[];
  summitPortalPos: THREE.Vector3;
  update: (timeSec: number, playerY: number, pulseFrozen: boolean) => void;
  dispose: () => void;
}

function buildClockGear(radius: number, teeth: number, thickness: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness * 0.45, 7, 20), mat);
  rim.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, thickness, 10), mat);
  g.add(rim, hub);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.9, thickness * 0.5, thickness * 0.55), mat);
    spoke.rotation.y = (i * Math.PI) / 4;
    g.add(spoke);
  }
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.45, thickness * 0.9, 0.52), mat);
    tooth.position.set(Math.cos(a) * (radius + 0.25), 0, Math.sin(a) * (radius + 0.25));
    tooth.rotation.y = -a;
    g.add(tooth);
  }
  return g;
}

export function buildAscentWorld(): AscentWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const camBlockers: THREE.Object3D[] = [];
  const liftPads: GravityLiftPad[] = [];

  const stoneTex = texAshlarStone("#565e78", "#434960", "#222636", 83, [6, 8]);
  const woodTex = texPaintedPlanks("#9e6b3d", "#875930", "#251710", 41, [2, 2]);
  const wallMat = pbrStd("#ffffff", { map: stoneTex, roughness: 0.9, side: THREE.BackSide });
  const platStoneMat = pbrStd("#ffffff", { map: painted("clockwork"), roughness: 0.75 });
  const woodMat = pbrStd("#ffffff", { map: woodTex, roughness: 0.82 });
  const brassMat = makePaintedMetalMat("#e0a93d", 0.3);
  const ironMat = makePaintedMetalMat("#3d4558", 0.42);
  const cyanMat = new THREE.MeshLambertMaterial({ color: "#7dd3fc", emissive: new THREE.Color("#0284c7"), emissiveIntensity: 1.75 });
  const crimsonMat = new THREE.MeshLambertMaterial({ color: "#fca5a5", emissive: new THREE.Color("#dc2626"), emissiveIntensity: 1.85 });

  // ---- 1. Cylindrical Clockwork Tower Shaft (open sky top, radius 11.8m, height 32m) ----
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 11.8, 32, 24, 1, true), wallMat);
  shaft.position.y = 14.5;
  root.add(shaft);
  for (let i=0; i<6; i++) {
    const a = i * Math.PI / 3;
    const face = inlay(root, "clock", 7, 10.9*Math.sin(a), 5.2 + (i%2)*8, -10.9*Math.cos(a), "#ffd573");
    face.rotation.set(0, -a, 0);
  }

  // Horizontal structural brass rings + vertical wall columns
  for (const ry of [0.2, 8.0, 16.0, 24.0]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.55, 0.26, 7, 28), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    root.add(ring);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    pbrBox(root, 0.72, 30, 0.72, ironMat, Math.cos(a) * 11.4, 14.5, Math.sin(a) * 11.4);
  }

  // Helper to add a solid reachable step platform with clean AABB collider
  const addPlatform = (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.Material = platStoneMat,
    accentBrass = true,
  ) => {
    pbrBox(root, w, 0.55, d, mat, x, y - 0.275, z, { radius: 0.05, cast: false });
    if (accentBrass) {
      pbrBox(root, w + 0.14, 0.12, d + 0.14, brassMat, x, y - 0.12, z, { cast: false });
    }
    colliders.push({
      id,
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: y - 0.85,
      maxY: y,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      kind: "ground",
    });
  };

  // Helper to add a glowing Gravity Lift Pad (boosts Hero cleanly to the next tier!)
  const liftRings: THREE.Mesh[] = [];
  const addLiftPad = (id: string, x: number, y: number, z: number, boostVy: number) => {
    pbrCyl(root, 1.35, 1.5, 0.2, ironMat, x, y + 0.1, z, { seg: 14 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.08, 16), cyanMat);
    disc.position.set(x, y + 0.2, z);
    markNoInk(disc);
    root.add(disc);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.07, 8, 22),
      new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.75 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(x, y + 0.45, z);
    halo.userData.baseY = y + 0.25;
    markNoInk(halo);
    root.add(halo);
    liftRings.push(halo);
    liftPads.push({ id, x, y, z, radius: 1.55, boostVy });
  };

  // ---- 2. Tier 1 — Escapement Floor (y = 0 .. 8.0) ----
  addPlatform("t1_base", 0, 0, 4.8, 9.6, 7.6, platStoneMat);
  addPlatform("t1_step1", 4.6, 1.3, 0.8, 4.0, 3.8, woodMat);
  addPlatform("t1_step2", 2.4, 2.7, -2.6, 4.4, 3.8, platStoneMat);
  addPlatform("t1_step3", -2.6, 4.1, -3.2, 4.4, 3.8, woodMat);
  addPlatform("t1_lift_deck", -5.4, 5.4, 0.6, 4.4, 4.4, platStoneMat);
  addLiftPad("lift_t1_to_t2", -5.4, 5.4, 0.6, 11.4);

  // ---- 3. Tier 2 — Pendulum Gallery (y = 8.0 .. 16.0) ----
  addPlatform("t2_landing", -4.8, 8.2, 4.8, 5.2, 4.6, platStoneMat);
  addPlatform("t2_bridge1", 0.4, 9.5, 4.6, 4.6, 3.8, woodMat);
  addPlatform("t2_bridge2", 4.8, 10.9, 1.6, 4.4, 4.2, platStoneMat);
  addPlatform("t2_bridge3", 2.4, 12.2, -3.2, 4.6, 3.8, woodMat);
  addPlatform("t2_lift_deck", -3.2, 13.4, -4.4, 4.6, 4.4, platStoneMat);
  addLiftPad("lift_t2_to_t3", -3.2, 13.4, -4.4, 11.4);

  // ---- 4. Tier 3 — Belfry Spire & Summit Portal (y = 16.0 .. 24.0) ----
  addPlatform("t3_landing", -5.2, 16.2, -0.4, 4.8, 4.6, platStoneMat);
  addPlatform("t3_step1", -2.2, 17.6, 4.2, 4.6, 3.8, woodMat);
  addPlatform("t3_step2", 3.0, 19.0, 3.8, 4.6, 3.8, platStoneMat);
  addPlatform("t3_step3", 5.0, 20.4, -1.2, 4.4, 4.2, woodMat);
  addPlatform("t3_lift_deck", 1.8, 21.6, -4.8, 4.2, 4.2, platStoneMat);
  addLiftPad("lift_t3_to_summit", 1.8, 21.6, -4.8, 10.6);

  // Summit Portal Balcony (y = 24.0)
  addPlatform("t3_summit", -3.2, 24.0, -5.2, 6.4, 5.4, platStoneMat);
  const summitPortalPos = new THREE.Vector3(-3.2, 24.0, -5.2);

  // Glowing Belfry Summit Portal Archway
  const portalGroup = new THREE.Group();
  portalGroup.position.copy(summitPortalPos);
  pbrBox(portalGroup, 0.55, 3.8, 0.55, brassMat, -1.6, 1.9, -1.4);
  pbrBox(portalGroup, 0.55, 3.8, 0.55, brassMat, 1.6, 1.9, -1.4);
  pbrBox(portalGroup, 3.9, 0.55, 0.65, brassMat, 0, 3.9, -1.4);
  const portalPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 3.4),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  portalPlane.position.set(0, 1.85, -1.4);
  markNoInk(portalPlane);
  const portalRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 24), cyanMat);
  portalRing.rotation.x = -Math.PI / 2;
  portalRing.position.set(0, 0.06, 0.2);
  markNoInk(portalRing);
  portalGroup.add(portalPlane, portalRing);
  root.add(portalGroup);

  // ---- 5. Giant Rotating Center Clockwork Gears (decorative depth + central axle) ----
  pbrCyl(root, 0.75, 0.75, 29, ironMat, 0, 14.5, 0, { seg: 10 });
  const gears: { mesh: THREE.Group; speed: number; tierY: number }[] = [];
  const gearSpecs: [number, number, number, number][] = [
    [2.8, 4.4, 12, 0.45],
    [11.0, 4.8, 14, -0.52],
    [19.2, 4.2, 12, 0.6],
  ];
  for (const [gy, gr, teeth, spd] of gearSpecs) {
    const gm = buildClockGear(gr, teeth, 0.42, brassMat);
    gm.position.set(0, gy, 0);
    root.add(gm);
    gears.push({ mesh: gm, speed: spd, tierY: gy });
  }

  // ---- 6. Three Swinging Crimson-Tipped Pendulums (one per tier!) ----
  const pendulumVisuals: { spec: (typeof ASCENT_PENDULUMS)[number]; pivot: THREE.Group }[] = [];
  for (const spec of ASCENT_PENDULUMS) {
    // Overhead beam
    pbrBox(root, 20.5, 0.4, 0.55, ironMat, 0, spec.pivotY + 0.15, spec.z);
    const pivot = new THREE.Group();
    pivot.position.set(0, spec.pivotY, spec.z);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, spec.armLength, 8), brassMat);
    rod.position.y = -spec.armLength * 0.5;
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.34, 14), crimsonMat);
    bob.rotation.x = Math.PI / 2;
    bob.position.y = -spec.armLength;
    const bobCore = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.42, 12), brassMat);
    bobCore.rotation.x = Math.PI / 2;
    bobCore.position.y = -spec.armLength;
    pivot.add(rod, bob, bobCore);
    root.add(pivot);
    pendulumVisuals.push({ spec, pivot });
  }

  // Batch all static shaft walls, ribs, platforms, columns & beams by material
  mergeStaticMeshesByMaterial(root, [
    ...liftRings,
    portalPlane,
    portalRing,
    ...gears.map((g) => g.mesh),
    ...pendulumVisuals.map((p) => p.pivot),
  ]);

  let simClock = 0;
  let lastT = -1;

  const update: AscentWorldBuild["update"] = (timeSec, playerY, pulseFrozen) => {
    const dt = lastT < 0 ? 0.016 : Math.max(0, Math.min(0.05, timeSec - lastT));
    lastT = timeSec;
    // Gravity Pulse slows the clockwork hazards by 70%!
    simClock += dt * (pulseFrozen ? 0.25 : 1.0);

    // Rotate only gears within vertical visibility window of player
    for (const g of gears) {
      const near = Math.abs(g.tierY - playerY) < 15.0;
      g.mesh.visible = near;
      if (near) g.mesh.rotation.y = simClock * g.speed;
    }

    // Swing pendulums within vertical range of player
    for (const pv of pendulumVisuals) {
      const near = Math.abs(pv.spec.sweepY - playerY) < 14.5;
      pv.pivot.visible = near;
      if (near) {
        const pose = computePendulumBobPosition(pv.spec, simClock);
        pv.pivot.rotation.z = pose.angle;
      }
    }

    // Animate rising cyan halos above Gravity Lift Pads
    for (let i = 0; i < liftRings.length; i++) {
      const r = liftRings[i];
      const baseY = Number(r.userData.baseY ?? 0);
      const cyc = (timeSec * 0.9 + i * 0.33) % 1;
      r.position.y = baseY + cyc * 1.5;
      r.scale.setScalar(1.0 - cyc * 0.28);
      (r.material as THREE.MeshBasicMaterial).opacity = Math.sin(cyc * Math.PI) * 0.85;
    }

    portalRing.scale.setScalar(1 + Math.sin(timeSec * 3.8) * 0.08);
  };

  return {
    root,
    colliders,
    camBlockers,
    liftPads,
    summitPortalPos,
    update,
    dispose: () => disposeObject3D(root),
  };
}
