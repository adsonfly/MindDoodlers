/**
 * Level 4 Zone 2 — Rift Block-Smash Arena (`src/game/level4/smashArenaWorld.ts`).
 *
 * Dedicated Candy-Crush Action Sub-Game dome: circular crystal grid floor, 4 solid corner pylons,
 * overhead prism ribs, North Exit Gate (unlocks golden after Wave 3), and solid Mirror Clone meshes.
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { SMASH_ARENA_RADIUS } from "./level4Logic";
import type { MirrorCloneState } from "./types";

export interface SmashArenaWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  update(timeSec: number, state: { clones: ReadonlyArray<MirrorCloneState>; gateOpen: boolean; wave: number }): void;
  dispose(): void;
}

export function buildSmashArenaWorld(): SmashArenaWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const floorMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#334155", "#1e293b", "#0f172a", 43, [6, 6]),
    roughness: 0.76,
    metalness: 0.15,
  });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(SMASH_ARENA_RADIUS, SMASH_ARENA_RADIUS + 0.8, 1.0, 28), floorMat);
  floor.position.y = -0.5;
  floor.receiveShadow = true;
  root.add(floor);

  // Candy-Crush-inspired glowing concentric grid rings on floor
  for (const [r, col] of [
    [3.8, "#38bdf8"],
    [7.2, "#fbbf24"],
    [SMASH_ARENA_RADIUS - 0.35, "#818cf8"],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.14, r + 0.14, 36),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    markNoInk(ring);
    root.add(ring);
  }

  // 4 solid crystal corner pylons (add tactical cover & real obstacle collision)
  const pylonMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#4f46e5", "#312e81", "#1e1b4b", 44, [2, 2]),
    roughness: 0.68,
    metalness: 0.22,
  });
  const capMat = new THREE.MeshBasicMaterial({ color: "#fbbf24" });
  const pylonSpots: Array<[number, number]> = [
    [-6.8, -6.2],
    [6.8, -6.2],
    [-6.8, 6.2],
    [6.8, 6.2],
  ];
  for (let i = 0; i < pylonSpots.length; i++) {
    const [x, z] = pylonSpots[i];
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.2, 1.5), pylonMat);
    p.position.set(x, 2.6, z);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), capMat);
    cap.position.set(x, 5.8, z);
    markNoInk(cap);
    root.add(p, cap);
    colliders.push({
      id: `smash_pylon_${i}`,
      minX: x - 0.75,
      maxX: x + 0.75,
      minY: 0,
      maxY: 5.2,
      minZ: z - 0.75,
      maxZ: z + 0.75,
      kind: "wall",
      active: true,
    });
  }

  // Elegant translucent dome arches overhead framing the sub-game
  const archMat = new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.35 });
  for (let i = 0; i < 3; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(SMASH_ARENA_RADIUS + 0.2, 0.14, 6, 36, Math.PI), archMat);
    arch.rotation.y = (i * Math.PI) / 3;
    markNoInk(arch);
    root.add(arch);
  }

  // North Gate to the Architect Sanctum
  const gateTrim = new THREE.MeshStandardMaterial({ color: "#fbbf24", roughness: 0.35, metalness: 0.65 });
  const gateFrame = new THREE.Group();
  gateFrame.position.set(0, 0, -SMASH_ARENA_RADIUS + 0.5);
  const gL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.95), gateTrim);
  gL.position.set(-2.2, 2.6, 0);
  const gR = gL.clone();
  gR.position.x = 2.2;
  const gT = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.95, 1.1), gateTrim);
  gT.position.set(0, 5.2, 0);
  const portalMat = new THREE.MeshBasicMaterial({ color: "#334155", transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 4.7), portalMat);
  portal.position.set(0, 2.4, 0);
  markNoInk(portal);
  gateFrame.add(gL, gR, gT, portal);
  root.add(gateFrame);

  // Pool of up to 3 solid Mirror Clone visual actors
  const clonePool: Array<{
    group: THREE.Group;
    bodyMat: THREE.MeshBasicMaterial;
    telegraph: THREE.Mesh;
  }> = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const bodyMat = new THREE.MeshBasicMaterial({ color: "#a855f7" });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 4, 8), bodyMat);
    torso.position.y = 0.92;
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshBasicMaterial({ color: "#f43f5e" }));
    head.position.y = 1.72;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.25), new THREE.MeshBasicMaterial({ color: "#fda4af" }));
    blade.position.set(0.45, 1.0, 0.55);
    const telegraph = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.12, 20),
      new THREE.MeshBasicMaterial({ color: "#f43f5e", side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
    );
    telegraph.rotation.x = -Math.PI / 2;
    telegraph.position.y = 0.06;
    telegraph.visible = false;
    g.add(torso, head, blade, telegraph);
    markNoInk(g);
    root.add(g);
    clonePool.push({ group: g, bodyMat, telegraph });
  }

  return {
    root,
    colliders,
    update(timeSec, state) {
      portalMat.color.set(state.gateOpen ? "#fde047" : "#4c1d95");
      portalMat.opacity = state.gateOpen ? 0.78 + Math.sin(timeSec * 5.2) * 0.14 : 0.35;
      archMat.color.set(state.wave === 3 ? "#fde047" : state.wave === 2 ? "#c084fc" : "#38bdf8");

      for (let i = 0; i < clonePool.length; i++) {
        const vis = clonePool[i];
        const c = state.clones[i];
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
