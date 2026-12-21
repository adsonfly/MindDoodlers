import { propGeometry } from "../../engine/pbr_kit";
import { painted, inlay } from "../chapterArt";
/**
 * Level 4 Act 2 — The Rising Prism Elevator (`src/game/level4/smashArenaWorld.ts`).
 *
 * Colossal octagonal brass-and-slate Sky-Elevator rocketing straight up through the storm clouds:
 *  - 4 giant corner winch pillars with vertical rushing golden cables
 *  - 32 upward-rushing wind streaks & descending storm-ring arches for unmistakable upward speed
 *  - Hovering 3D Rift Drones with spinning halos and crisp floor laser-dash telegraph lines
 *  - North Crown Ascension Gate that blasts open in blazing gold after Wave 3
 */
import * as THREE from "three";
import { disposeObject3D, markNoInk } from "../../engine/style_core";
import { texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { ELEVATOR_RADIUS } from "./level4Logic";
import type { RiftDroneState } from "./types";

export interface SmashArenaWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  update(timeSec: number, state: { drones: ReadonlyArray<RiftDroneState>; gateOpen: boolean; wave: number }): void;
  dispose(): void;
}

export function buildSmashArenaWorld(): SmashArenaWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const deckMat = new THREE.MeshStandardMaterial({
    map: painted("rift", 3),
    emissive: "#2a1a5f", emissiveIntensity: .42,
    roughness: 0.68,
    metalness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: "#d97706", roughness: 0.34, metalness: 0.72 });
  const pillarMat = new THREE.MeshStandardMaterial({
    map: texAshlarStone("#4c1d95", "#2e1065", "#0a0414", 82, [1, 4]),
    roughness: 0.72,
    metalness: 0.22,
  });

  // Main octagonal Sky-Elevator platform
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(ELEVATOR_RADIUS, ELEVATOR_RADIUS + 0.9, 1.4, 8), deckMat);
  deck.position.y = -0.7;
  deck.receiveShadow = true;
  root.add(deck);
  inlay(root, "rift", 21, 0, .018, 0, "#80fffe", .36);
  colliders.push({
    id: "elevator_floor",
    minX: -ELEVATOR_RADIUS,
    maxX: ELEVATOR_RADIUS,
    minY: -1.4,
    maxY: 0,
    minZ: -ELEVATOR_RADIUS,
    maxZ: ELEVATOR_RADIUS,
    kind: "ground",
    active: true,
  });

  // Concentric glowing energy rune rings on the deck
  const ringMatA = new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.65, side: THREE.DoubleSide });
  const ringA = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.55, 24), ringMatA);
  ringA.rotation.x = -Math.PI / 2;
  ringA.position.y = 0.03;
  const ringMatB = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.65, side: THREE.DoubleSide });
  const ringB = new THREE.Mesh(new THREE.RingGeometry(ELEVATOR_RADIUS - 0.9, ELEVATOR_RADIUS - 0.45, 8), ringMatB);
  ringB.rotation.x = -Math.PI / 2;
  ringB.position.y = 0.04;
  markNoInk(ringA);
  markNoInk(ringB);
  root.add(ringA, ringB);

  // Outer glowing rim torus
  const rimMat = new THREE.MeshBasicMaterial({ color: "#a855f7" });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(ELEVATOR_RADIUS - 0.15, 0.2, 8, 8), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.3;
  markNoInk(rim);
  root.add(rim);

  // 4 towering winch corners with giant vertical elevator cables
  const cableBands: THREE.Mesh[] = [];
  const bandGeo = new THREE.TorusGeometry(0.42, 0.12, 6, 12);
  bandGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI * 0.25 + (i * Math.PI) / 2;
    const px = Math.cos(ang) * (ELEVATOR_RADIUS - 0.2);
    const pz = Math.sin(ang) * (ELEVATOR_RADIUS - 0.2);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 22, 8), pillarMat);
    col.position.set(px, 8, pz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.2, 8), brassMat);
    base.position.set(px, 0.6, pz);
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), brassMat);
    crown.position.set(px, 19.4, pz);
    root.add(col, base, crown);

    for (let b = 0; b < 4; b++) {
      const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color: "#fde047" }));
      band.position.set(px, b * 4.5, pz);
      markNoInk(band);
      root.add(band);
      cableBands.push(band);
    }
  }

  // Descending giant storm-ring arches rushing DOWN past the rising elevator!
  const dropRings: Array<{ mesh: THREE.Mesh; phase: number; speed: number }> = [];
  for (let i = 0; i < 5; i++) {
    const rMesh = new THREE.Mesh(
      new THREE.TorusGeometry(ELEVATOR_RADIUS + 5.8 + (i % 2) * 2.2, 0.34, 8, 28),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#818cf8" : "#c084fc",
        transparent: true,
        opacity: 0.45,
      }),
    );
    rMesh.rotation.x = Math.PI / 2;
    markNoInk(rMesh);
    root.add(rMesh);
    dropRings.push({ mesh: rMesh, phase: i * 0.2, speed: 0.28 });
  }

  // 28 rushing vertical wind/cloud streaks around perimeter (sells rocket-upward speed!)
  const streakGeo = new THREE.BoxGeometry(0.14, 3.6, 0.14);
  const streaks: Array<{ mesh: THREE.Mesh; yOffset: number; speed: number }> = [];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const rad = ELEVATOR_RADIUS + 2.6 + (i % 3) * 1.9;
    const s = new THREE.Mesh(
      streakGeo,
      new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? "#fde047" : "#e0f2fe",
        transparent: true,
        opacity: 0.62,
      }),
    );
    s.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    markNoInk(s);
    root.add(s);
    streaks.push({ mesh: s, yOffset: (i * 1.37) % 24, speed: 12 + (i % 4) * 3.5 });
  }

  // North Crown Ascension Gate (opens in blazing gold after Wave 3!)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, -ELEVATOR_RADIUS + 0.9);
  const gL = new THREE.Mesh(propGeometry(1.1, 6.4, 1.1), brassMat);
  gL.position.set(-2.6, 3.2, 0);
  const gR = gL.clone();
  gR.position.x = 2.6;
  const gTop = new THREE.Mesh(propGeometry(6.6, 1.1, 1.2), brassMat);
  gTop.position.set(0, 6.4, 0);
  const portalMat = new THREE.MeshBasicMaterial({
    color: "#334155",
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.7), portalMat);
  portal.position.set(0, 3.0, 0);
  markNoInk(portal);
  gateGroup.add(gL, gR, gTop, portal);
  root.add(gateGroup);

  // Pool of up to 4 hovering 3D Rift Drones with crisp dash telegraph floor lines
  const dronePool: Array<{
    group: THREE.Group;
    bodyMat: THREE.MeshStandardMaterial;
    eyeMat: THREE.MeshBasicMaterial;
    halo: THREE.Mesh;
    telegraphLine: THREE.Mesh;
  }> = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: "#1e1b4b", roughness: 0.3, metalness: 0.72 });
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), bodyMat);
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#fb7185" });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), eyeMat);
    eye.position.set(0, 0, 0.56);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.08, 6, 20),
      new THREE.MeshBasicMaterial({ color: "#e879f9" }),
    );
    halo.rotation.x = Math.PI / 2;
    const telegraphLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 7.2),
      new THREE.MeshBasicMaterial({ color: "#fb7185", transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    telegraphLine.rotation.x = -Math.PI / 2;
    telegraphLine.position.set(0, -1.2, 3.6);
    telegraphLine.visible = false;
    markNoInk(eye);
    markNoInk(halo);
    markNoInk(telegraphLine);
    g.add(body, eye, halo, telegraphLine);
    g.visible = false;
    root.add(g);
    dronePool.push({ group: g, bodyMat, eyeMat, halo, telegraphLine });
  }

  return {
    root,
    colliders,
    update(timeSec, state) {
      const waveSpeedMult = 0.85 + state.wave * 0.35;
      ringA.rotation.z = timeSec * 0.45 * waveSpeedMult;
      rimMat.color.set(state.wave === 3 ? "#fde047" : state.wave === 2 ? "#f97316" : "#a855f7");
      ringA.scale.setScalar(1 + Math.sin(timeSec * 3.5) * 0.03);

      // Winch cable bands rush DOWN past rising deck
      for (let i = 0; i < cableBands.length; i++) {
        const cb = cableBands[i];
        cb.position.y = 18 - ((timeSec * 6.5 * waveSpeedMult + i * 4.5) % 18);
      }

      // Storm rings drop smoothly past elevator
      for (let i = 0; i < dropRings.length; i++) {
        const dr = dropRings[i];
        const t = (dr.phase + timeSec * dr.speed * waveSpeedMult) % 1;
        dr.mesh.position.y = 20 - t * 28;
        dr.mesh.rotation.z = timeSec * (i % 2 === 0 ? 0.5 : -0.5);
      }

      // Vertical wind streaks shoot DOWN past elevator (makes YOU feel rocketing UP!)
      for (let i = 0; i < streaks.length; i++) {
        const st = streaks[i];
        st.mesh.position.y = 14 - ((timeSec * st.speed * waveSpeedMult + st.yOffset) % 24);
      }

      // Sync hovering Rift Drones
      for (let i = 0; i < dronePool.length; i++) {
        const dp = dronePool[i];
        const d = state.drones[i];
        if (!d || d.action === "defeated") {
          dp.group.visible = false;
          continue;
        }
        dp.group.visible = true;
        dp.group.position.set(d.x, d.y, d.z);
        dp.group.rotation.y = d.yaw;
        dp.halo.rotation.z = timeSec * 4.2 + i;
        dp.bodyMat.color.set(d.hitFlash > 0 ? "#fef08a" : d.action === "windup_dash" ? "#be123c" : "#1e1b4b");
        dp.eyeMat.color.set(d.action === "windup_dash" || d.action === "dash" ? "#fde047" : "#fb7185");
        dp.telegraphLine.visible = d.action === "windup_dash";
        dp.telegraphLine.position.y = -d.y + 0.05;
      }

      // Portal flare when Wave 3 clears
      portalMat.color.set(state.gateOpen ? "#fde047" : "#334155");
      portalMat.opacity = state.gateOpen ? 0.85 + Math.sin(timeSec * 8) * 0.1 : 0.35;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
