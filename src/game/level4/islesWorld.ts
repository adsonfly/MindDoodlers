/**
 * Level 4 Zone 1 — Rift Sky-Isles (`src/game/level4/islesWorld.ts`).
 *
 * Floating crystal sky-islands with solid bridges, 3 Rift Beacons (2 normal gravity, 1 inverted
 * under the overhead Sky-Slab), glowing Gravity Flip Pads, and the Citadel Rift Gate.
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { RIFT_BEACONS, RIFT_GATE_POS, RIFT_GRAV_PADS } from "./level4Logic";

export interface IslesWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  update(timeSec: number, state: { activatedBeacons: ReadonlySet<string>; gateUnlocked: boolean }): void;
  dispose(): void;
}

export function buildIslesWorld(): IslesWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#475569", "#334155", "#0f172a", 41, [3, 3]),
    roughness: 0.78,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#fbbf24", roughness: 0.35, metalness: 0.65 });
  const slabMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#6366f1", "#4338ca", "#1e1b4b", 42, [2, 2]),
    roughness: 0.72,
    metalness: 0.18,
  });
  const cloudMat = new THREE.MeshBasicMaterial({ color: "#e0e7ff", transparent: true, opacity: 0.85 });

  const addBlock = (
    id: string,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    mat: THREE.Material,
    kind: BoxCollider["kind"] = "ground",
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(cx, cy, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
    colliders.push({
      id,
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minY: cy - sy / 2,
      maxY: cy + sy / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
      kind,
      active: true,
    });
    return mesh;
  };

  // Main central floating island & north bridge to Citadel Gate
  addBlock("isle_main", 0, -0.6, 2.0, 12.0, 1.2, 16.0, stoneMat, "ground");
  addBlock("isle_west", -9.5, -0.6, 2.0, 7.2, 1.2, 7.2, stoneMat, "ground");
  addBlock("isle_east", 9.5, -0.6, 2.0, 7.2, 1.2, 7.2, stoneMat, "ground");
  addBlock("bridge_west", -5.8, -0.5, 2.0, 3.2, 0.8, 3.2, trimMat, "ground");
  addBlock("bridge_east", 5.8, -0.5, 2.0, 3.2, 0.8, 3.2, trimMat, "ground");
  addBlock("isle_north", 0, -0.6, -13.0, 9.6, 1.2, 14.0, stoneMat, "ground");

  // Overhead inverted-gravity Sky-Slab (player flips UP onto its underside to reach the Sky Beacon!)
  addBlock("sky_slab", 0, 7.1, -6.5, 8.8, 1.0, 12.0, slabMat, "overhead");

  // Decorative glowing trim rails under Sky-Slab
  const slabGlow = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.16, 12.1),
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  slabGlow.position.set(0, 6.56, -6.5);
  markNoInk(slabGlow);
  root.add(slabGlow);

  // Solid underside crystal pillars along flanks for skyline silhouette
  const spireGeo = new THREE.ConeGeometry(2.6, 7.0, 5);
  spireGeo.rotateX(Math.PI);
  for (const [x, y, z] of [
    [-16, -2.5, -14],
    [16, -1.5, -14],
    [-15, 2.0, 12],
    [15, 1.5, 10],
    [-11, 5.5, -24],
    [11, 5.0, -24],
  ]) {
    const sp = new THREE.Mesh(spireGeo, slabMat);
    sp.position.set(x, y, z);
    root.add(sp);
  }

  // Soft stylized cloud puffs beneath the islands
  const cloudGeo = new THREE.SphereGeometry(3.8, 10, 8);
  for (let i = 0; i < 10; i++) {
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    puff.position.set(Math.sin(i * 1.9) * 20, -6.5 - (i % 3) * 1.4, -22 + i * 4.5);
    puff.scale.set(1.5 + (i % 2) * 0.4, 0.55, 1.2);
    markNoInk(puff);
    root.add(puff);
  }

  // Gravity Flip Pads (glowing cyan rings on center plaza & under return spot)
  const gravPadRings: THREE.Mesh[] = [];
  for (const pad of RIFT_GRAV_PADS) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.65, 0.18, 20),
      new THREE.MeshBasicMaterial({ color: "#0284c7" }),
    );
    base.position.set(pad.x, 0.09, pad.z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: "#7dd3fc" }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pad.x, 0.35, pad.z);
    markNoInk(base);
    markNoInk(ring);
    root.add(base, ring);
    gravPadRings.push(ring);
  }

  // 3 Rift Beacons (2 grounded, 1 hanging upside-down beneath Sky-Slab)
  const beaconMeshes = RIFT_BEACONS.map((b) => {
    const g = new THREE.Group();
    g.position.set(b.x, b.y, b.z);
    const isInverted = b.requiredGrav === 1;
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.9, 1.0, 8),
      trimMat,
    );
    ped.position.y = isInverted ? 0.35 : -0.4;
    const crystalMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), crystalMat);
    crystal.position.y = isInverted ? -0.35 : 0.65;
    const haloMat = new THREE.MeshBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 20), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = isInverted ? 0.72 : -0.82;
    markNoInk(crystal);
    markNoInk(halo);
    g.add(ped, crystal, halo);
    root.add(g);
    return { id: b.id, crystal, crystalMat, halo, haloMat };
  });

  // Grand Citadel Rift Gate at the north island
  const gateGroup = new THREE.Group();
  gateGroup.position.set(RIFT_GATE_POS.x, 0, RIFT_GATE_POS.z);
  const archLeft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 1.1), trimMat);
  archLeft.position.set(-2.6, 3.1, 0);
  const archRight = archLeft.clone();
  archRight.position.x = 2.6;
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.1, 1.3), trimMat);
  archTop.position.set(0, 6.2, 0);
  const portalMat = new THREE.MeshBasicMaterial({
    color: "#334155",
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.6), portalMat);
  portal.position.set(0, 2.9, 0);
  markNoInk(portal);
  gateGroup.add(archLeft, archRight, archTop, portal);
  root.add(gateGroup);

  return {
    root,
    colliders,
    update(timeSec, state) {
      for (let i = 0; i < gravPadRings.length; i++) {
        gravPadRings[i].position.y = 0.25 + Math.sin(timeSec * 3.8 + i) * 0.14;
        gravPadRings[i].rotation.z = timeSec * 1.4;
      }
      for (let i = 0; i < beaconMeshes.length; i++) {
        const bm = beaconMeshes[i];
        const active = state.activatedBeacons.has(bm.id);
        bm.crystal.rotation.y = timeSec * (active ? 4.2 : 1.6) + i;
        bm.crystal.scale.setScalar(active ? 1.2 + Math.sin(timeSec * 7) * 0.1 : 1.0);
        bm.crystalMat.color.set(active ? "#fde047" : "#38bdf8");
        bm.haloMat.color.set(active ? "#fde047" : "#7dd3fc");
        bm.haloMat.opacity = active ? 0.92 : 0.48 + Math.sin(timeSec * 3 + i) * 0.14;
      }
      if (state.gateUnlocked) {
        portalMat.color.set("#fde047");
        portalMat.opacity = 0.72 + Math.sin(timeSec * 5.0) * 0.14;
      } else {
        portalMat.color.set("#312e81");
        portalMat.opacity = 0.35;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
