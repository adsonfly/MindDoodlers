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
import { createHorizon, painted } from "../chapterArt";
import { addGlowHalo } from "../../engine/stylized_kit";
import { ALTAR_Z, RAMP_END, TERRACE, altarFloor } from "./altarMotion";
import { buildSanctuary } from "./sanctuaryArt";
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
  update: (time: number, sealBroken: boolean, diamondPlaced: boolean, rebornProgress: number, sealAge: number) => void;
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
  // Grounded rolling meadow base stretching to horizon hills
  const meadowFloor = new THREE.Mesh(new THREE.CylinderGeometry(58, 64, 2.5, 32), grassMat);
  meadowFloor.position.set(0, -1.25, -6);
  group.add(meadowFloor);

  // Foreground limestone arrival courtyard
  const lowerPlaza = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 0.36, 24), stoneMat);
  lowerPlaza.position.set(0, -0.1, 8.5);
  group.add(lowerPlaza);

  const colliders: BoxCollider[] = [];
  const upperTerrace = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 12.2, 2.2, 48), stoneMat);
  // Clip the front lip flush with the inclined path, including the side walls.
  const vertices = upperTerrace.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setZ(i, Math.min(vertices.getZ(i), RAMP_END + 14.2));
  }
  upperTerrace.position.set(0, 1, -14.2);
  upperTerrace.receiveShadow = lowerPlaza.receiveShadow = meadowFloor.receiveShadow = true;
  group.add(upperTerrace);
  const animateSanctuary = buildSanctuary(group, stoneMat, goldMat);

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
  const altarPos = new THREE.Vector3(0, TERRACE, ALTAR_Z);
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
  aBase.castShadow = aCol.castShadow = aDish.castShadow = true;
  const aura = addGlowHalo(altarGroup, 0, 3.38, -.14, "#7cffff", 3.25, .5);

  const altarRing = new THREE.Mesh(
    new THREE.RingGeometry(2.21, 2.32, 56),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false }),
  );
  altarRing.rotation.x = -Math.PI / 2;
  altarRing.position.y = .064;
  altarGroup.add(altarRing);

  const altarDiamond = buildSacredDiamondMesh(1.18);
  altarDiamond.position.set(0, 3.25, 0);
  altarDiamond.visible = false;
  altarGroup.add(altarDiamond);

  // Keep the light above the socket so the diamond stays visible.
  const beamGroup = new THREE.Group();
  beamGroup.position.copy(altarPos);
  beamGroup.position.y += 3.32;
  beamGroup.visible = false;
  const innerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(.72, .16, 95, 18, 1, true),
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
    new THREE.CylinderGeometry(4.5, .62, 95, 18, 1, true),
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

  const radiance = new THREE.Mesh(new THREE.RingGeometry(.88, 1, 80),
    new THREE.MeshBasicMaterial({color: 0xfff296, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
  radiance.rotation.x = -Math.PI / 2;
  radiance.position.set(0, TERRACE + .125, ALTAR_Z);
  group.add(radiance);

  const update = (time: number, sealBroken: boolean, diamondPlaced: boolean, rebornProgress: number, sealAge: number) => {
    animateSanctuary(time, rebornProgress, sealAge);
    const scatter = THREE.MathUtils.smoothstep(sealAge, 0, .7);
    sealGroup.visible = !sealBroken || scatter < 1;
    if (sealGroup.visible) {
      for (const [i, crystal] of sealOrbs.entries()) {
        crystal.rotation.y = time * 2.4 + i * .7 + scatter * 5;
        crystal.position.set((i - 2.5) * 1.2 * (1 + scatter),
          1.35 + i % 2 * .45 + Math.sin(time * 3.5 + i) * .14 + 2.3 * Math.sin(scatter * Math.PI), -2 * scatter);
        crystal.scale.set(.85, 1.55, .72).multiplyScalar(1 - scatter);
      }
    }
    aura.visible = sealBroken;
    aura.material.opacity = diamondPlaced ? .75 : .24 * scatter;
    aura.scale.setScalar(diamondPlaced ? 4.8 + 1.1 * Math.sin(time * 4) : 2.5);
    altarDiamond.visible = diamondPlaced;
    altarDiamond.rotation.y = time * 3;
    altarDiamond.position.y = 3.35 + rebornProgress * (.49 + Math.sin(time * 3.2) * .2);
    altarRing.rotation.z = time * .6;
    altarRing.scale.setScalar(1.5 + .03 * Math.sin(time * 4) + rebornProgress * .22);
    beamGroup.visible = diamondPlaced;
    beamGroup.position.y = TERRACE + altarDiamond.position.y - .5;
    const flare = THREE.MathUtils.smoothstep(rebornProgress, 0, .1);
    beamGroup.scale.set(1, flare, 1);
    innerBeam.scale.set(.72 + .27 * flare, 1, .72 + .27 * flare);
    outerBeam.material.opacity = .19 + .03 * Math.sin(time * 8);
    radiance.visible = sealBroken;
    const wave = diamondPlaced ? Math.sqrt(rebornProgress) : scatter;
    radiance.position.z = diamondPlaced ? ALTAR_Z : sealPos.z;
    radiance.scale.setScalar(wave * (diamondPlaced ? 18 : 6.5));
    radiance.material.opacity = (1 - wave) * .87;

    // Fade petals out as they cross the foreground. The diamond and the
    // hero's face should remain visible during the handoff and celebration.
    for (let i = 0; i < petalCount; i++) {
      const ph = (time * .14 + rebornProgress * .63 + i / petalCount) % 1;
      const a = i * 2.399 + time * .25 + rebornProgress * 2;
      const r = THREE.MathUtils.lerp(6 + (i % 5) * 2.2, 2.5 + ph * 14, flare);
      pPose.position.set(Math.cos(a) * r, 2.3 + ph * 12, -12.5 + Math.sin(a) * r);
      pPose.rotation.set(time + i, time * 1.2, i * 0.5);
      const depth = 1 - THREE.MathUtils.smoothstep(pPose.position.z, -10, -3);
      const side = THREE.MathUtils.smoothstep(Math.abs(pPose.position.x), 1.8, 4.8);
      const size = Math.sin(ph * Math.PI) * Math.max(depth, side) * 1.12;
      pPose.scale.set(size, size * .45, size * .6);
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
    getFloorY: altarFloor,
    update,
  };
}
