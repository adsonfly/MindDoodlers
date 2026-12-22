/**
 * Act 4 & Finale — Sunlit Temple of Restoration (`src/game/level4/altarWorld.ts`).
 *
 * A grounded, lush sunlit hillside sanctuary (NO floating empty disc!):
 *  - Rolling painted meadow grounds (`painted("meadow")`) & limestone temple courtyard (`painted("limestone")`)
 *  - Painted panoramic horizon dome (`createHorizon()`, chapter 1 golden daylight)
 *  - Carved stone staircase climbing up to the Ancient Altar of Restoration
 *  - Twin sun-obelisks & sanctuary stone colonnade framing the sacred vista
 *  - Glowing Two-Color Sealed Crystal Barrier guarding the Altar steps
 *  - Ancient Altar Pedestal with a glowing diamond-shaped socket & golden sky restoration beam
 */
import * as THREE from "three";
import { createHorizon, inlay, painted } from "../chapterArt";
import type { BoxCollider } from "../types";
import { buildSacredDiamondMesh } from "./caveHeistWorld";

export interface AltarWorldBuild {
  group: THREE.Group;
  horizonMat: THREE.ShaderMaterial;
  sealPos: THREE.Vector3;
  sealGroup: THREE.Group;
  sealOrbs: THREE.Mesh[];
  altarPos: THREE.Vector3;
  altarDiamond: THREE.Group;
  altarRing: THREE.Mesh;
  beamGroup: THREE.Group;
  petals: THREE.InstancedMesh;
  colliders: BoxCollider[];
  getFloorY: (x: number, z: number) => number;
  update: (time: number, sealBroken: boolean, diamondPlaced: boolean, rebornProgress: number) => void;
}

export function buildAltarWorld(): AltarWorldBuild {
  const group = new THREE.Group();

  const horizonMat = createHorizon();
  horizonMat.uniforms.chapter.value = 1;
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 14), horizonMat);
  group.add(skyDome);

  const meadowTex = painted("meadow", 8, 8);
  const stoneTex = painted("limestone", 4, 4);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: meadowTex,
    roughness: 0.9,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    map: stoneTex,
    roughness: 0.82,
    metalness: 0.04,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.85,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a3c,
    roughness: 0.88,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4226,
    roughness: 0.92,
  });

  // Grounded rolling meadow base stretching to horizon hills
  const meadowFloor = new THREE.Mesh(new THREE.CylinderGeometry(58, 64, 2.5, 32), grassMat);
  meadowFloor.position.set(0, -1.25, -6);
  group.add(meadowFloor);

  // Foreground limestone arrival courtyard
  const lowerPlaza = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 0.36, 24), stoneMat);
  lowerPlaza.position.set(0, -0.1, 8.5);
  group.add(lowerPlaza);

  inlay(group, "sun", 6.2, 0, 0.1, 8.5, "#38bdf8", 0.72);

  // Grand carved steps rising smoothly toward the sanctuary terrace (y=0 -> y=2.1)
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.42, 1.48), stoneMat);
    step.position.set(0, 0.21 + i * 0.34, 4.6 - i * 1.25);
    group.add(step);
  }

  // Elevated Sanctuary Altar Terrace (front lip sits cleanly at z=-2.6 behind the staircase!)
  const upperTerrace = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 12.2, 2.2, 28), stoneMat);
  upperTerrace.position.set(0, 1.0, -14.2);
  group.add(upperTerrace);

  inlay(group, "sun", 9.6, 0, 2.13, -14.2, "#facc15", 0.85);

  // Perimeter sunlit colonnade pillars & golden rings framing the Altar
  const colliders: BoxCollider[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.85 + (i / 7) * Math.PI * 1.7;
    if (Math.abs(Math.sin(ang)) < 0.25 && Math.cos(ang) > 0) continue; // keep stairs open
    const px = Math.sin(ang) * 9.8;
    const pz = -14.2 + Math.cos(ang) * 9.8;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 7.6, 10), stoneMat);
    col.position.set(px, 5.8, pz);
    group.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 1.75), goldMat);
    cap.position.set(px, 9.8, pz);
    group.add(cap);
  }

  // Lush hillside trees & boulders surrounding the sanctuary
  const treeCoords: Array<[number, number, number]> = [
    [-16, 0, 11],
    [16, 0, 10],
    [-21, 0, -2],
    [22, 0, -4],
    [-18, 0, -22],
    [19, 0, -24],
    [-8, 0, -30],
    [9, 0, -31],
  ];
  for (const [tx, ty, tz] of treeCoords) {
    const tree = new THREE.Group();
    tree.position.set(tx, ty, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 3.8, 8), trunkMat);
    trunk.position.y = 1.9;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.5, 1), foliageMat);
    crown1.position.set(0, 4.9, 0);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 1), foliageMat);
    crown2.position.set(1.1, 6.2, 0.4);
    tree.add(trunk, crown1, crown2);
    group.add(tree);
  }

  // Twin low meadow hills closing the distance naturally
  for (const [hx, hz, sx, sy, sz] of [
    [-34, -26, 18, 11, 14],
    [35, -24, 20, 12, 16],
    [0, -46, 36, 14, 18],
  ] as const) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), grassMat);
    hill.scale.set(sx, sy, sz);
    hill.position.set(hx, -1.5, hz);
    group.add(hill);
  }

  // ---- Sealed Two-Color Crystal Barrier atop the stairs (shatter with Q / Attack!) ----
  const sealPos = new THREE.Vector3(0, 2.1, -5.2);
  const sealGroup = new THREE.Group();
  sealGroup.position.copy(sealPos);
  group.add(sealGroup);
  const sealOrbs: THREE.Mesh[] = [];
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  for (let i = 0; i < 6; i++) {
    const x = -3.0 + i * 1.2;
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), i % 2 === 0 ? pinkMat : cyanMat);
    cry.position.set(x, 1.35 + (i % 2) * 0.45, 0);
    cry.scale.set(0.85, 1.55, 0.72);
    sealGroup.add(cry);
    sealOrbs.push(cry);
  }

  // ---- THE ANCIENT ALTAR OF RESTORATION ----
  const altarPos = new THREE.Vector3(0, 2.1, -13.2);
  const altarGroup = new THREE.Group();
  altarGroup.position.copy(altarPos);
  group.add(altarGroup);

  const aBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 0.55, 8), stoneMat);
  aBase.position.y = 0.28;
  const aCol = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 1.55, 8), stoneMat);
  aCol.position.y = 1.25;
  const aDish = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.1, 0.42, 8), goldMat);
  aDish.position.y = 2.15;
  altarGroup.add(aBase, aCol, aDish);

  const altarRing = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.4, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false }),
  );
  altarRing.rotation.x = -Math.PI / 2;
  altarRing.position.y = 0.08;
  altarGroup.add(altarRing);

  const altarDiamond = buildSacredDiamondMesh(1.18);
  altarDiamond.position.set(0, 3.25, 0);
  altarDiamond.visible = false;
  altarGroup.add(altarDiamond);

  // Blinding Golden Sky Restoration Beam (erupts when Diamond fits in Altar!)
  const beamGroup = new THREE.Group();
  beamGroup.position.copy(altarPos);
  beamGroup.visible = false;
  const innerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.65, 95, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  innerBeam.position.y = 48;
  const outerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 5.2, 95, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  outerBeam.position.y = 48;
  beamGroup.add(innerBeam, outerBeam);
  group.add(beamGroup);

  // Celebration Petals swirling up in golden daylight
  const petalCount = 48;
  const petals = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, toneMapped: false }),
    petalCount,
  );
  petals.frustumCulled = false;
  group.add(petals);
  const pPose = new THREE.Object3D();

  // Gentle floor elevation helper matching the plaza -> exposed stairs -> terrace
  const getFloorY = (x: number, z: number): number => {
    if (z <= -2.6) return 2.1;
    if (z >= 5.3) return 0.08;
    // Stair slope from z=5.3 (y=0.08) up to z=-2.6 (y=2.1)
    const t = Math.max(0, Math.min(1, (5.3 - z) / 7.9));
    if (Math.abs(x) <= 5.2) {
      return 0.08 + t * 2.02;
    }
    return 0.0;
  };

  const update = (time: number, sealBroken: boolean, diamondPlaced: boolean, rebornProgress: number) => {
    sealGroup.visible = !sealBroken;
    if (!sealBroken) {
      for (let i = 0; i < sealOrbs.length; i++) {
        sealOrbs[i].rotation.y = time * 2.4 + i * 0.7;
        sealOrbs[i].position.y = 1.35 + (i % 2) * 0.45 + Math.sin(time * 3.5 + i) * 0.14;
      }
    }

    altarDiamond.visible = diamondPlaced;
    if (diamondPlaced) {
      altarDiamond.rotation.y = time * 2.6;
      altarDiamond.position.y = 3.35 + Math.sin(time * 3.2) * 0.2;
    }
    altarRing.rotation.z = time * 0.6;
    altarRing.scale.setScalar(diamondPlaced ? 1.25 + rebornProgress * 0.8 : 1 + Math.sin(time * 4) * 0.08);

    beamGroup.visible = diamondPlaced;
    if (diamondPlaced) {
      const s = 0.6 + rebornProgress * 1.1;
      innerBeam.scale.set(s, 1, s);
      outerBeam.scale.set(s * (1 + Math.sin(time * 8) * 0.1), 1, s * (1 + Math.cos(time * 8) * 0.1));
    }

    for (let i = 0; i < petalCount; i++) {
      const ph = (time * (diamondPlaced ? 0.35 : 0.14) + i / petalCount) % 1;
      const a = i * 2.399 + time * (diamondPlaced ? 0.9 : 0.25);
      const r = diamondPlaced ? 2.5 + ph * 14 : 6 + (i % 5) * 2.2;
      pPose.position.set(Math.cos(a) * r, 2.3 + ph * 12, -12.5 + Math.sin(a) * r);
      pPose.rotation.set(time + i, time * 1.2, i * 0.5);
      pPose.scale.setScalar(0.55 + Math.sin(ph * Math.PI) * 0.9);
      pPose.updateMatrix();
      petals.setMatrixAt(i, pPose.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    horizonMat,
    sealPos,
    sealGroup,
    sealOrbs,
    altarPos,
    altarDiamond,
    altarRing,
    beamGroup,
    petals,
    colliders,
    getFloorY,
    update,
  };
}
