import { propGeometry } from "../../engine/pbr_kit";
import { painted, inlay } from "../chapterArt";
/**
 * Level 4 Act 3 — The World-Eater Crown Sky-Sanctum (`src/game/level4/sanctumWorld.ts`).
 *
 * Grand finale circular floating sky-sanctum above the clouds:
 *  - Sunburst stained-glass backdrop halo & orbiting outer shattered stone monoliths
 *  - 3 Golden Sky-Pylons around the rim (interactive shield-shatter overload pedestals!)
 *  - Showstopper boss mesh: THE WORLD-EATER CROWN — giant hovering ink-and-gold celestial Crown
 *    with 6 articulated jagged spikes, 2 counter-rotating astrolabe rings, glowing pulsing Rift Eye core,
 *    rotating sweeping laser beam(s) + red telegraph preview, Skyfall Slam target ring & shockwave ring!
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { CROWN_BEAM_LENGTH, SANCTUM_ARENA_RADIUS } from "./level4Logic";
import type { CrownBossState } from "./types";

export interface SanctumWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  pylonPositions: ReadonlyArray<{ x: number; z: number }>;
  update(
    timeSec: number,
    state: {
      boss: CrownBossState;
      bossRiseK: number;
      pylonReady: boolean;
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
    map: painted("rift", 3),
    emissive: "#2a1a5f", emissiveIntensity: .42,
    roughness: 0.68,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.3, metalness: 0.78 });
  const darkCrownMat = new THREE.MeshStandardMaterial({ color: "#1e1b4b", roughness: 0.28, metalness: 0.82 });

  // Main floating circular Sky-Sanctum deck
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(SANCTUM_ARENA_RADIUS, SANCTUM_ARENA_RADIUS + 1.4, 1.8, 32),
    floorMat,
  );
  deck.position.y = -0.9;
  deck.receiveShadow = true;
  root.add(deck);
  inlay(root, "rift", 26.2, 0, .021, 0, "#ffdf76", .48);
  colliders.push({
    id: "sanctum_floor",
    minX: -SANCTUM_ARENA_RADIUS,
    maxX: SANCTUM_ARENA_RADIUS,
    minY: -1.8,
    maxY: 0,
    minZ: -SANCTUM_ARENA_RADIUS,
    maxZ: SANCTUM_ARENA_RADIUS,
    kind: "ground",
    active: true,
  });

  // Glowing golden radial rune rings
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 5.9, 32),
    new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.52, side: THREE.DoubleSide }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.03;
  const outerRim = new THREE.Mesh(
    new THREE.TorusGeometry(SANCTUM_ARENA_RADIUS - 0.15, 0.24, 10, 48),
    new THREE.MeshBasicMaterial({ color: "#f59e0b" }),
  );
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = 0.25;
  markNoInk(innerRing);
  markNoInk(outerRim);
  root.add(innerRing, outerRim);

  // Giant Sunburst Stained-Glass Halo soaring behind the north horizon!
  const backdropGroup = new THREE.Group();
  backdropGroup.position.set(0, 7.5, -24);
  const haloOuter = new THREE.Mesh(
    new THREE.TorusGeometry(14, 0.55, 10, 40),
    new THREE.MeshBasicMaterial({ color: "#fbbf24", transparent: true, opacity: 0.72 }),
  );
  const haloInner = new THREE.Mesh(
    new THREE.TorusGeometry(9.2, 0.32, 10, 32),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.65 }),
  );
  const rayMat = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.22, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 26), rayMat);
    ray.rotation.z = (i * Math.PI) / 8;
    backdropGroup.add(ray);
  }
  markNoInk(haloOuter);
  markNoInk(haloInner);
  backdropGroup.add(haloOuter, haloInner);
  root.add(backdropGroup);

  // Orbiting outer shattered monolith ring + sea of clouds beneath
  const monolithGroup = new THREE.Group();
  const monoGeo = propGeometry(2.2, 6.2, 1.8);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const rad = SANCTUM_ARENA_RADIUS + 6.5;
    const m = new THREE.Mesh(monoGeo, darkCrownMat);
    m.position.set(Math.cos(ang) * rad, Math.sin(i * 1.9) * 2.2 - 1.5, Math.sin(ang) * rad);
    m.rotation.set(Math.sin(i) * 0.2, ang, Math.cos(i) * 0.16);
    monolithGroup.add(m);
  }
  root.add(monolithGroup);

  const cloudMat = new THREE.MeshBasicMaterial({ color: "#e0e7ff", transparent: true, opacity: 0.55 });
  const cloudGeo = new THREE.SphereGeometry(6.4, 10, 7);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    c.position.set(Math.cos(ang) * 26, -9.2 - (i % 2) * 1.5, Math.sin(ang) * 26);
    c.scale.set(1.6, 0.45, 1.3);
    markNoInk(c);
    root.add(c);
  }

  // 3 Golden Sky-Pylons around perimeter (interactive shield-shatter overload!)
  const pylonPositions = [
    { x: -10.0, z: 4.5 },
    { x: 10.0, z: 4.5 },
    { x: 0.0, z: -10.2 },
  ];
  const pylonOrbMats: THREE.MeshBasicMaterial[] = [];
  for (const pp of pylonPositions) {
    const pg = new THREE.Group();
    pg.position.set(pp.x, 0, pp.z);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 1.8, 6), goldMat);
    ped.position.y = 0.9;
    const orbMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), orbMat);
    orb.position.y = 2.45;
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.48, 16),
      new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.05;
    markNoInk(orb);
    markNoInk(padRing);
    pg.add(ped, orb, padRing);
    root.add(pg);
    pylonOrbMats.push(orbMat);
  }

  // =========================================================================
  // SHOWSTOPPER BOSS — THE WORLD-EATER CROWN
  // =========================================================================
  const bossGroup = new THREE.Group();
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.34, 10, 24), darkCrownMat);
  crownBand.rotation.x = Math.PI / 2;
  bossGroup.add(crownBand);

  // 6 articulated jagged golden spikes around the Crown rim
  const spikeSpokes: THREE.Mesh[] = [];
  const spikeGeo = new THREE.ConeGeometry(0.48, 2.35, 4);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(spikeGeo, i % 2 === 0 ? goldMat : darkCrownMat);
    sp.position.set(Math.cos(ang) * 2.15, 1.05, Math.sin(ang) * 2.15);
    bossGroup.add(sp);
    spikeSpokes.push(sp);
  }

  // 2 counter-rotating golden astrolabe rings
  const astroA = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.12, 8, 28), goldMat);
  const astroB = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.1, 8, 30), darkCrownMat);
  bossGroup.add(astroA, astroB);

  // Giant pulsing Rift Eye core right inside the Crown
  const eyeCoreMat = new THREE.MeshBasicMaterial({ color: "#f43f5e" });
  const eyeCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.18, 1), eyeCoreMat);
  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 12, 10),
    new THREE.MeshBasicMaterial({ color: "#090514" }),
  );
  pupil.position.set(0, 0, 0.92);
  markNoInk(eyeCore);
  bossGroup.add(eyeCore, pupil);

  // Translucent energy shield sphere
  const shieldMat = new THREE.MeshBasicMaterial({
    color: "#c084fc",
    transparent: true,
    opacity: 0.28,
    wireframe: true,
  });
  const shieldSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(3.75, 1), shieldMat);
  markNoInk(shieldSphere);
  bossGroup.add(shieldSphere);

  root.add(bossGroup);

  // Rotating Sweeping Laser Beam(s) + Red Telegraph Lines
  const beamGroup = new THREE.Group();
  const beamGeo = propGeometry(CROWN_BEAM_LENGTH, 0.42, 0.85);
  beamGeo.translate(CROWN_BEAM_LENGTH * 0.5, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: "#fde047" });
  const beamA = new THREE.Mesh(beamGeo, beamMat);
  const beamB = new THREE.Mesh(beamGeo, beamMat);
  beamB.rotation.y = Math.PI;
  const teleGeo = new THREE.PlaneGeometry(CROWN_BEAM_LENGTH, 1.0);
  teleGeo.translate(CROWN_BEAM_LENGTH * 0.5, 0, 0);
  const teleMat = new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const teleA = new THREE.Mesh(teleGeo, teleMat);
  teleA.rotation.x = -Math.PI / 2;
  const teleB = new THREE.Mesh(teleGeo, teleMat);
  teleB.rotation.x = -Math.PI / 2;
  teleB.rotation.z = Math.PI;
  markNoInk(beamA);
  markNoInk(beamB);
  markNoInk(teleA);
  markNoInk(teleB);
  beamGroup.add(beamA, beamB, teleA, teleB);
  beamGroup.visible = false;
  root.add(beamGroup);

  // Skyfall Slam Ground Target Ring
  const slamTarget = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 3.0, 28),
    new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  slamTarget.rotation.x = -Math.PI / 2;
  slamTarget.position.y = 0.06;
  slamTarget.visible = false;
  markNoInk(slamTarget);
  root.add(slamTarget);

  // Shockwave Ring expanding from Skyfall Slam impact
  const shockRing = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.24, 8, 36),
    new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.9 }),
  );
  shockRing.rotation.x = Math.PI / 2;
  shockRing.position.y = 0.34;
  shockRing.visible = false;
  markNoInk(shockRing);
  root.add(shockRing);

  // Pylon Overload Tether Beam & Finale Restoration Sun-Pillar
  const tetherBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 16, 8),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.85 }),
  );
  tetherBeam.rotation.z = Math.PI / 2;
  tetherBeam.visible = false;
  markNoInk(tetherBeam);
  root.add(tetherBeam);

  const finaleBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 7.6, 38, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
  );
  finaleBeam.position.set(0, 18, 0);
  finaleBeam.visible = false;
  markNoInk(finaleBeam);
  root.add(finaleBeam);

  return {
    root,
    colliders,
    pylonPositions,
    update(timeSec, state) {
      const { boss } = state;
      haloOuter.rotation.z = timeSec * 0.25;
      haloInner.rotation.z = -timeSec * 0.42;
      monolithGroup.rotation.y = timeSec * 0.08;

      for (let i = 0; i < pylonOrbMats.length; i++) {
        pylonOrbMats[i].color.set(state.pylonReady ? "#fde047" : "#475569");
      }

      if (state.pacified) {
        bossGroup.visible = false;
        beamGroup.visible = false;
        slamTarget.visible = false;
        shockRing.visible = false;
      } else {
        bossGroup.visible = true;
        const bob = boss.action === "staggered" || boss.action === "exposed" ? Math.sin(timeSec * 6) * 0.08 : Math.sin(timeSec * 2.4) * 0.28;
        const yOff = state.bossRiseK < 1 ? (1 - state.bossRiseK) * -6.0 : 0;
        bossGroup.position.set(boss.x, boss.y + bob + yOff, boss.z);
        bossGroup.rotation.y = boss.yaw;

        // Articulated Crown spikes flare outward wide when staggered/exposed!
        const flare = boss.coreExposed * 0.72;
        for (let i = 0; i < spikeSpokes.length; i++) {
          const ang = (i / 6) * Math.PI * 2;
          spikeSpokes[i].position.set(
            Math.cos(ang) * (2.15 + flare * 0.9),
            1.05 - flare * 0.55,
            Math.sin(ang) * (2.15 + flare * 0.9),
          );
          spikeSpokes[i].rotation.z = -Math.cos(ang) * flare;
          spikeSpokes[i].rotation.x = Math.sin(ang) * flare;
        }

        const spinSpeed = boss.action === "staggered" ? 0.6 : boss.phase === 3 ? 3.2 : 1.7;
        astroA.rotation.set(timeSec * spinSpeed, timeSec * spinSpeed * 0.6, 0);
        astroB.rotation.set(0, -timeSec * spinSpeed * 0.8, timeSec * spinSpeed * 0.9);
        eyeCore.scale.setScalar(1.0 + boss.coreExposed * 0.38 + Math.sin(timeSec * 8) * 0.08);
        eyeCoreMat.color.set(
          boss.hitFlashTimer > 0
            ? "#fef08a"
            : boss.coreExposed > 0.4
              ? "#fde047"
              : boss.phase === 3
                ? "#f97316"
                : "#f43f5e",
        );
        shieldSphere.visible = boss.shieldActive;
        shieldSphere.rotation.y = timeSec * 0.9;
        shieldMat.opacity = 0.24 + Math.sin(timeSec * 5) * 0.08;

        // Sweeping Beam / Telegraph
        beamGroup.visible = boss.beamActive || boss.beamTelegraph;
        if (beamGroup.visible) {
          beamGroup.position.set(boss.x, 0.55, boss.z);
          beamGroup.rotation.y = -boss.beamAngle;
          const dbl = boss.phase === 3;
          beamA.visible = boss.beamActive;
          beamB.visible = boss.beamActive && dbl;
          teleA.visible = boss.beamTelegraph;
          teleB.visible = boss.beamTelegraph && dbl;
          beamMat.color.set(boss.phase === 3 ? "#fb923c" : "#fde047");
          teleMat.opacity = 0.38 + Math.sin(timeSec * 16) * 0.22;
        }

        // Skyfall target ring
        slamTarget.visible = boss.slamRingProgress >= 0;
        if (slamTarget.visible) {
          slamTarget.position.set(boss.slamTargetX, 0.06, boss.slamTargetZ);
          slamTarget.scale.setScalar(0.6 + boss.slamRingProgress * 1.15);
        }

        // Expanding shockwave ring
        shockRing.visible = boss.shockwaveRadius >= 0;
        if (shockRing.visible) {
          shockRing.position.set(boss.slamTargetX, 0.34, boss.slamTargetZ);
          shockRing.scale.setScalar(boss.shockwaveRadius);
        }
      }

      tetherBeam.visible = state.tetherBeamAge >= 0 && state.tetherBeamAge < 1.1;
      if (tetherBeam.visible) {
        tetherBeam.position.set(boss.x, 2.2, boss.z);
        tetherBeam.rotation.y = timeSec * 10;
      }

      finaleBeam.visible = state.finaleBeamK > 0.01;
      if (finaleBeam.visible) {
        const mat = finaleBeam.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.min(0.68, state.finaleBeamK * 0.68);
        finaleBeam.rotation.y = timeSec * 1.1;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
