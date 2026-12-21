import { painted } from "../chapterArt";
/**
 * Level 4 Act 1 — The Shattering Sky-Bridge (`src/game/level4/islesWorld.ts`).
 *
 * High-speed sky-chase world replacing the old flat box-islands:
 *  - 12 modular slate-and-gold bridge slabs that glow crimson, tilt, and crumble behind the Storm Wall
 *  - Towering gothic arches & floating dark-indigo spires framing the horizon toward the Golden Sanctum Gate
 *  - Massive churning magenta-indigo Rift Storm Wall chasing from behind
 *  - 3 Crystal Barrier Gates that blow wide open on Candy-Crush domino chain blasts
 *  - Clear glowing 3-lane track markings, jumpable red sweeper beams, cracked stone blocks, and Sky-Arc Boost Tunnel
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { CHASE_GATES, CHASE_HALF_WIDTH, CHASE_LANES, CHASE_LENGTH, CHASE_OBSTACLES, SKY_ARC_BOOST } from "./level4Logic";

export interface IslesWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  update(
    timeSec: number,
    state: { stormZ: number; shatteredGates: ReadonlySet<string>; playerZ: number },
  ): void;
  dispose(): void;
}

export function buildIslesWorld(): IslesWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    map: painted("rift", 1, 2),
    emissive: "#2a1a5f", emissiveIntensity: .42,
    roughness: 0.72,
    metalness: 0.16,
  });
  const archMat = new THREE.MeshStandardMaterial({
    map: painted("clockwork", 1, 3), color: "#c6b3ff",
    roughness: 0.76,
    metalness: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.34, metalness: 0.72 });
  const railMat = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.75 });
  const laneMat = new THREE.MeshBasicMaterial({ color: "#78faff", transparent: true, opacity: 0.8 });
  const blockMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#4c1d95", "#2e1065", "#090514", 73, [1, 1]),
    roughness: 0.65,
    metalness: 0.25,
  });
  const hazardMat = new THREE.MeshBasicMaterial({ color: "#fb7185" });
  const cloudMat = new THREE.MeshBasicMaterial({ color: "#c7d2fe", transparent: true, opacity: 0.58 });

  // Solid full-length invisible ground collider (slabs visually crumble behind stormZ!)
  colliders.push({
    id: "chase_bridge_floor",
    minX: -CHASE_HALF_WIDTH,
    maxX: CHASE_HALF_WIDTH,
    minY: -1.0,
    maxY: 0,
    minZ: -(CHASE_LENGTH + 18),
    maxZ: 12,
    kind: "ground",
    active: true,
  });

  // 12 crumbling modular bridge slabs from z = +10 down to z = -190
  const slabCount = 13;
  const slabLen = 16;
  const slabs: Array<{ group: THREE.Group; baseZ: number; fallT: number }> = [];
  const slabGeo = new THREE.BoxGeometry(CHASE_HALF_WIDTH * 2, 1.2, slabLen - 0.35);
  const railGeo = new THREE.BoxGeometry(0.28, 0.22, slabLen - 0.35);
  const stripGeo = new THREE.PlaneGeometry(0.14, slabLen - 1.2);

  for (let i = 0; i < slabCount; i++) {
    const baseZ = 2 - i * slabLen;
    const g = new THREE.Group();
    g.position.set(0, -0.6, baseZ);

    const deck = new THREE.Mesh(slabGeo, stoneMat);
    deck.receiveShadow = true;
    g.add(deck);

    // Golden edge rails
    const leftRail = new THREE.Mesh(railGeo, goldMat);
    leftRail.position.set(-CHASE_HALF_WIDTH - 0.14, 0.68, 0);
    const rightRail = leftRail.clone();
    rightRail.position.x = CHASE_HALF_WIDTH + 0.14;
    g.add(leftRail, rightRail);

    // Glowing painted lane divider lines (guide eye straight down the run!)
    for (const lx of [-1.5, 1.5]) {
      const strip = new THREE.Mesh(stripGeo, laneMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(lx, 0.62, 0);
      markNoInk(strip);
      g.add(strip);
    }

    // Center golden chevron stripe
    const edgeGlowL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, slabLen - 0.4), railMat);
    edgeGlowL.position.set(-CHASE_HALF_WIDTH + 0.22, 0.63, 0);
    const edgeGlowR = edgeGlowL.clone();
    edgeGlowR.position.x = CHASE_HALF_WIDTH - 0.22;
    markNoInk(edgeGlowL);
    markNoInk(edgeGlowR);
    g.add(edgeGlowL, edgeGlowR);

    root.add(g);
    slabs.push({ group: g, baseZ, fallT: 0 });
  }

  // Towering Gothic Citadel Arches framing the entire Sky-Bridge
  const archPillGeo = new THREE.BoxGeometry(1.5, 12.5, 1.8);
  const archTopGeo = new THREE.BoxGeometry(CHASE_HALF_WIDTH * 2 + 4.4, 1.7, 2.1);
  const archGlowGeo = new THREE.BoxGeometry(CHASE_HALF_WIDTH * 2 + 1.2, 0.24, 0.3);
  for (let z = -12; z >= -CHASE_LENGTH; z -= 26) {
    const ag = new THREE.Group();
    ag.position.set(0, 0, z);
    const pL = new THREE.Mesh(archPillGeo, archMat);
    pL.position.set(-CHASE_HALF_WIDTH - 1.2, 5.4, 0);
    const pR = pL.clone();
    pR.position.x = CHASE_HALF_WIDTH + 1.2;
    const top = new THREE.Mesh(archTopGeo, archMat);
    top.position.set(0, 11.4, 0);
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), goldMat);
    crown.position.set(0, 13.0, 0);
    const glow = new THREE.Mesh(archGlowGeo, railMat);
    glow.position.set(0, 10.4, 0);
    markNoInk(glow);
    ag.add(pL, pR, top, crown, glow);
    root.add(ag);
  }

  // Floating dramatic dark-violet spires + clouds along both flanks
  const spireGeo = new THREE.ConeGeometry(2.8, 12.5, 5);
  const spireInvGeo = new THREE.ConeGeometry(2.4, 9.5, 5);
  spireInvGeo.rotateX(Math.PI);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 4 - i * 12;
    const x = side * (12.5 + (i % 3) * 4.5);
    const y = -2.0 + Math.sin(i * 1.4) * 5.0;
    const sp = new THREE.Mesh(spireGeo, archMat);
    sp.position.set(x, y, z);
    const bot = new THREE.Mesh(spireInvGeo, archMat);
    bot.position.set(x, y - 10.5, z);
    root.add(sp, bot);
  }
  const cloudGeo = new THREE.SphereGeometry(5.5, 10, 7);
  for (let i = 0; i < 18; i++) {
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    puff.position.set((i % 2 === 0 ? -1 : 1) * (16 + (i % 3) * 6), -8.5 - (i % 3) * 1.8, 10 - i * 11.5);
    puff.scale.set(1.7, 0.5, 1.3);
    markNoInk(puff);
    root.add(puff);
  }

  // Cinematic Sky-Arc Boost Tunnel (-68 -> -84) with glowing cyan rings
  const arcRings: THREE.Mesh[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const z = SKY_ARC_BOOST.startZ + (SKY_ARC_BOOST.endZ - SKY_ARC_BOOST.startZ) * t;
    const y = Math.sin(t * Math.PI) * SKY_ARC_BOOST.apexY + 1.5;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.14, 8, 22),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#38bdf8" : "#fde047" }),
    );
    ring.position.set(0, y, z);
    markNoInk(ring);
    root.add(ring);
    arcRings.push(ring);
  }

  // Handcrafted Obstacles (red jump sweepers + lane stone blocks)
  const sweepers: THREE.Mesh[] = [];
  for (const obs of CHASE_OBSTACLES) {
    if (obs.kind === "sweeper") {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(CHASE_HALF_WIDTH * 2 - 0.2, 0.34, 0.42), hazardMat);
      bar.position.set(0, 0.55, obs.z);
      const glowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(CHASE_HALF_WIDTH * 2 - 0.2, 1.4),
        new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
      );
      glowFloor.rotation.x = -Math.PI / 2;
      glowFloor.position.set(0, 0.04, obs.z);
      markNoInk(bar);
      markNoInk(glowFloor);
      root.add(bar, glowFloor);
      sweepers.push(bar);
    } else {
      for (const laneIdx of obs.lanes) {
        const lx = CHASE_LANES[laneIdx];
        const b = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.5, 1.8), blockMat);
        b.position.set(lx, 1.25, obs.z);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.0), hazardMat);
        cap.position.set(lx, 2.56, obs.z);
        markNoInk(cap);
        root.add(b, cap);
      }
    }
  }

  // 3 Crystal Barrier Gates (blast wide open when their crystal cluster pops!)
  const gateVisuals = CHASE_GATES.map((gSpec) => {
    const g = new THREE.Group();
    g.position.set(0, 0, gSpec.z);

    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), goldMat);
    frameL.position.set(-CHASE_HALF_WIDTH + 0.3, 3.1, 0);
    const frameR = frameL.clone();
    frameR.position.x = CHASE_HALF_WIDTH - 0.3;
    const header = new THREE.Mesh(new THREE.BoxGeometry(CHASE_HALF_WIDTH * 2 + 0.4, 0.9, 1.1), goldMat);
    header.position.set(0, 6.2, 0);

    const barrierMat = new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(CHASE_HALF_WIDTH * 2 - 1.1, 5.7), barrierMat);
    barrier.position.set(0, 2.9, 0);

    // Criss-cross glowing X bars on barrier for unmistakable "SMASH ME!" read
    const barGeo = new THREE.BoxGeometry(9.2, 0.18, 0.18);
    const barA = new THREE.Mesh(barGeo, railMat);
    barA.position.set(0, 2.9, 0.08);
    barA.rotation.z = 0.42;
    const barB = barA.clone();
    barB.rotation.z = -0.42;

    const lockGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({ color: "#fde047" }),
    );
    lockGem.position.set(0, 2.9, 0.35);

    markNoInk(barrier);
    markNoInk(barA);
    markNoInk(barB);
    markNoInk(lockGem);
    g.add(frameL, frameR, header, barrier, barA, barB, lockGem);
    root.add(g);
    return { id: gSpec.id, barrier, barA, barB, lockGem, brokenT: 0 };
  });

  // Grand Golden Sanctum Gate at the end of the Sky-Bridge (z = -176)
  const finishGroup = new THREE.Group();
  finishGroup.position.set(0, 0, -CHASE_LENGTH);
  const fL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 1.4), goldMat);
  fL.position.set(-4.2, 4.75, 0);
  const fR = fL.clone();
  fR.position.x = 4.2;
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.4, 1.6), goldMat);
  fTop.position.set(0, 9.5, 0);
  const fPortal = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 8.6),
    new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  fPortal.position.set(0, 4.4, 0);
  const fSunHalo = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 0.32, 10, 32),
    new THREE.MeshBasicMaterial({ color: "#fef08a" }),
  );
  fSunHalo.position.set(0, 5.2, -1.2);
  markNoInk(fPortal);
  markNoInk(fSunHalo);
  finishGroup.add(fL, fR, fTop, fPortal, fSunHalo);
  root.add(finishGroup);

  // Massive Roaring Rift Storm Wall chasing the player!
  const stormGroup = new THREE.Group();
  const stormCore = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 24),
    new THREE.MeshBasicMaterial({ color: "#7e22ce", transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
  );
  stormCore.position.y = 8;
  const stormEdge = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshBasicMaterial({ color: "#f43f5e", transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  stormEdge.position.set(0, 6.5, -0.4);
  const stormRingA = new THREE.Mesh(
    new THREE.TorusGeometry(8.5, 0.45, 10, 32),
    new THREE.MeshBasicMaterial({ color: "#e879f9" }),
  );
  stormRingA.position.set(0, 6.2, -0.7);
  const stormRingB = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.32, 10, 26),
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  stormRingB.position.set(0, 6.2, -0.9);
  markNoInk(stormCore);
  markNoInk(stormEdge);
  markNoInk(stormRingA);
  markNoInk(stormRingB);
  stormGroup.add(stormCore, stormEdge, stormRingA, stormRingB);
  root.add(stormGroup);

  return {
    root,
    colliders,
    update(timeSec, state) {
      stormGroup.position.set(0, 0, state.stormZ);
      stormRingA.rotation.z = timeSec * 1.4;
      stormRingB.rotation.z = -timeSec * 2.3;
      stormEdge.scale.setScalar(1 + Math.sin(timeSec * 9.0) * 0.06);

      // Slabs behind the Storm Wall tilt & plummet into the clouds!
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        const behind = s.baseZ - 6 > state.stormZ;
        if (behind) {
          s.fallT = Math.min(2.0, s.fallT + 0.032);
          s.group.position.y = -0.6 - s.fallT * s.fallT * 10;
          s.group.rotation.z = (i % 2 === 0 ? 1 : -1) * s.fallT * 0.45;
          s.group.rotation.x = s.fallT * 0.25;
        } else {
          s.fallT = 0;
          s.group.position.y = -0.6;
          s.group.rotation.set(0, 0, 0);
        }
      }

      // Pulse sweeper hazard beams slightly
      for (let i = 0; i < sweepers.length; i++) {
        sweepers[i].scale.y = 0.92 + Math.sin(timeSec * 10 + i) * 0.14;
      }

      // Animate Sky-Arc Boost Tunnel rings
      for (let i = 0; i < arcRings.length; i++) {
        arcRings[i].rotation.z = timeSec * (i % 2 === 0 ? 1.8 : -1.8) + i * 0.5;
      }

      // Hide shattered gates with snappy shrink-pop
      for (let i = 0; i < gateVisuals.length; i++) {
        const gv = gateVisuals[i];
        const broken = state.shatteredGates.has(gv.id);
        gv.lockGem.rotation.y = timeSec * 3.2 + i;
        gv.lockGem.rotation.x = timeSec * 1.4;
        if (broken) {
          gv.barrier.visible = false;
          gv.barA.visible = false;
          gv.barB.visible = false;
          gv.lockGem.visible = false;
        } else {
          gv.barrier.visible = true;
          gv.barA.visible = true;
          gv.barB.visible = true;
          gv.lockGem.visible = true;
          gv.lockGem.scale.setScalar(1.0 + Math.sin(timeSec * 6 + i) * 0.12);
        }
      }

      fSunHalo.rotation.z = timeSec * 0.55;
      fPortal.scale.setScalar(0.96 + Math.sin(timeSec * 3.2) * 0.04);
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
