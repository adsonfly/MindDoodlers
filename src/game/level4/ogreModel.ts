/**
 * Articulated 3D Red Ogre Giant (`src/game/level4/ogreModel.ts`).
 *
 * Faithfully matches the user's attached character reference:
 * `/public/assets/aistudio/orc-cartoon-character-isolated_1308-119811_6a15719a.png`
 *   - Crimson-red muscular torso, thick arms/legs, freckles/bumps texture
 *   - Pointed ears, spiky brown mohawk hair tuft
 *   - Gold hoop earring on the left ear
 *   - White fang tooth necklace draped across chest
 *   - Ragged open olive-brown leather vest
 *   - White cloth wrist/forearm wraps on both arms
 *   - Slate-purple ragged loincloth
 *   - Giant tapered brown wooden club in his left hand (matches image!)
 *
 * Also exports `loadTransparentOgrePortrait()` which strips the white background
 * from the source PNG into a cached transparent data URL for crisp HUD/danger badges.
 */
import * as THREE from "three";
import { makeCanvasTex } from "../../engine/pbr_kit";

export type OgrePoseMode = "sleep" | "wake" | "chase" | "swing" | "skid" | "fall";

export interface OgreRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  eyeMat: THREE.MeshStandardMaterial;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  armLeft: THREE.Group; // holds wooden club
  armRight: THREE.Group;
  foreLeft: THREE.Group;
  foreRight: THREE.Group;
  legLeft: THREE.Group;
  legRight: THREE.Group;
  club: THREE.Group;
  zzzGroup: THREE.Group;
  setPose: (mode: OgrePoseMode, time: number, intensity?: number) => void;
}

export const OGRE_PORTRAIT_SRC =
  "/assets/aistudio/orc-cartoon-character-isolated_1308-119811_6a15719a.png";

let cachedPortraitPromise: Promise<string | null> | null = null;

/**
 * Loads the Red Ogre PNG and removes the solid white background via flood-fill
 * from the image edges so white fangs/wrist wraps inside the silhouette stay 100% intact!
 */
export function loadTransparentOgrePortrait(): Promise<string | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return Promise.resolve(null);
  }
  if (cachedPortraitPromise) return cachedPortraitPromise;
  cachedPortraitPromise = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = Math.min(256, img.naturalWidth || 256);
        const h = Math.min(256, img.naturalHeight || 256);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let qHead = 0;
        let qTail = 0;

        const isNearWhite = (idx: number) => {
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          return r > 224 && g > 224 && b > 224 && Math.abs(r - g) < 20 && Math.abs(r - b) < 20;
        };

        const enqueue = (x: number, y: number) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const idx = y * w + x;
          if (visited[idx] || !isNearWhite(idx)) return;
          visited[idx] = 1;
          queue[qTail++] = idx;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (qHead < qTail) {
          const idx = queue[qHead++];
          const p = idx * 4;
          data[p + 3] = 0;
          const x = idx % w;
          const y = (idx - x) / w;
          enqueue(x + 1, y);
          enqueue(x - 1, y);
          enqueue(x, y + 1);
          enqueue(x, y - 1);
        }

        // Soft anti-alias halo removal on pixels bordering transparency
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if (visited[idx]) continue;
            const p = idx * 4;
            const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
            if (
              lum > 205 &&
              (visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w])
            ) {
              data[p + 3] = Math.round(data[p + 3] * 0.25);
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        // Crop tightly around the head/shoulders so the HUD badge looks sharp & heroic
        const headCanvas = document.createElement("canvas");
        headCanvas.width = 160;
        headCanvas.height = 160;
        const hctx = headCanvas.getContext("2d");
        if (hctx) {
          hctx.drawImage(canvas, Math.round(w * 0.14), Math.round(h * 0.02), Math.round(w * 0.72), Math.round(h * 0.56), 0, 0, 160, 160);
          resolve(headCanvas.toDataURL("image/png"));
        } else {
          resolve(canvas.toDataURL("image/png"));
        }
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = OGRE_PORTRAIT_SRC;
  });
  return cachedPortraitPromise;
}

function makeSkinTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#d92b32";
    ctx.fillRect(0, 0, w, h);
    // Warm highlights and subtle freckle spots like the attached artwork
    const grad = ctx.createRadialGradient(w * 0.45, h * 0.3, 8, w * 0.5, h * 0.5, w * 0.7);
    grad.addColorStop(0, "rgba(255, 96, 86, 0.35)");
    grad.addColorStop(1, "rgba(128, 14, 24, 0.28)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(120, 16, 20, 0.55)";
    for (let i = 0; i < 42; i++) {
      const x = ((i * 37) % 116) + 6;
      const y = ((i * 53) % 116) + 6;
      const r = 1.2 + (i % 3) * 0.9;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function makeWrapTexture(): THREE.CanvasTexture {
  return makeCanvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#e8e4dc";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#8a8275";
    ctx.lineWidth = 2.5;
    for (let y = 6; y < h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + ((y / 9) % 2 === 0 ? 3 : -2));
      ctx.stroke();
    }
  });
}

function makeClubTexture(): THREE.CanvasTexture {
  return makeCanvasTex(64, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#5c391f");
    grad.addColorStop(0.45, "#9c6838");
    grad.addColorStop(1, "#4a2c16");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(45, 22, 8, 0.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const x = 6 + i * 5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 3, h * 0.35, x - 3, h * 0.65, x + 2, h);
      ctx.stroke();
    }
    // Scar notches near heavy end
    ctx.fillStyle = "rgba(38, 18, 8, 0.65)";
    ctx.fillRect(8, 82, 24, 4);
    ctx.fillRect(26, 94, 28, 3);
  });
}

export function createRedOgreRig(scale = 1.0): OgreRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const skinTex = makeSkinTexture();
  const wrapTex = makeWrapTexture();
  const clubTex = makeClubTexture();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: skinTex,
    roughness: 0.62,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x5d5e31,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const loinMat = new THREE.MeshStandardMaterial({
    color: 0x6f6880,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x9b6d3b,
    roughness: 0.78,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wrapTex,
    roughness: 0.85,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    color: 0xfbf7ec,
    roughness: 0.35,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffc633,
    roughness: 0.25,
    metalness: 0.85,
    emissive: 0x5c3600,
    emissiveIntensity: 0.25,
  });
  const clubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: clubTex,
    roughness: 0.82,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffb800,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x2b0a0a,
    roughness: 0.3,
  });

  const body = new THREE.Group();
  body.position.set(0, 2.35, 0);
  root.add(body);

  // Broad muscular torso
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.18, 14, 12), skinMat);
  chest.scale.set(1.18, 1.05, 0.78);
  chest.position.set(0, 0.92, 0);
  body.add(chest);

  // Belly / abs block
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.82, 1.35, 12), skinMat);
  belly.scale.set(1.06, 1, 0.76);
  belly.position.set(0, 0.15, 0.04);
  body.add(belly);

  // Ragged olive-brown open vest (back panel behind torso + two wide-open side flaps so red chest & fang necklace show!)
  const vestBack = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 0.98, 1.52, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9),
    vestMat,
  );
  vestBack.scale.set(1.12, 1, 0.84);
  vestBack.position.set(0, 0.62, -0.08);
  body.add(vestBack);

  for (const side of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.48, 0.14), vestMat);
    flap.position.set(side * 0.94, 0.64, 0.56);
    flap.rotation.y = side * -0.58;
    flap.rotation.z = side * -0.14;
    body.add(flap);

    // Shoulder straps connecting front flap cleanly over the shoulders
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.72), vestMat);
    strap.position.set(side * 0.86, 1.48, 0.12);
    strap.rotation.z = side * -0.22;
    body.add(strap);

    // Jagged lower teeth hem
    for (let j = 0; j < 3; j++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), vestMat);
      spike.position.set(side * (0.82 + j * 0.14), -0.18, 0.54 + (1 - j) * 0.08);
      spike.rotation.z = Math.PI;
      body.add(spike);
    }
  }

  // Fang necklace (white conical teeth strung clearly across the exposed red chest!)
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 6, 18, Math.PI * 1.15), hairMat);
  cord.position.set(0, 1.48, 0.42);
  cord.rotation.set(Math.PI * 0.38, 0, Math.PI * -0.08);
  body.add(cord);
  for (let i = 0; i < 7; i++) {
    const a = -0.95 + (i / 6) * 1.9;
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 5), fangMat);
    fang.position.set(Math.sin(a) * 0.74, 1.32 - Math.cos(a) * 0.2, 0.78 + Math.cos(a) * 0.22);
    fang.rotation.set(Math.PI * 0.88, 0, -a * 0.55);
    body.add(fang);
  }

  // Slate-purple loincloth skirt
  const loinBand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.85, 12), loinMat);
  loinBand.scale.set(1.06, 1, 0.82);
  loinBand.position.set(0, -0.66, 0);
  body.add(loinBand);
  const frontTab = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 4), loinMat);
  frontTab.rotation.set(0, Math.PI * 0.25, Math.PI);
  frontTab.position.set(0.08, -1.16, 0.68);
  body.add(frontTab);

  // ---- HEAD ----
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0.18);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.76, 14, 12), skinMat);
  cranium.scale.set(0.96, 1.05, 0.94);
  head.add(cranium);

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), skinMat);
  nose.scale.set(1.2, 0.8, 1.1);
  nose.position.set(0, -0.02, 0.72);
  head.add(nose);

  // Pointed ears + left gold hoop earring!
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 6), skinMat);
    ear.position.set(side * 0.78, 0.08, -0.02);
    ear.rotation.z = side * -1.25;
    ear.rotation.y = side * 0.25;
    head.add(ear);
  }
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.042, 8, 16), goldMat);
  hoop.position.set(0.84, -0.24, 0.04); // character's left ear (+X when facing +Z)
  hoop.rotation.y = Math.PI * 0.18;
  head.add(hoop);

  // Full swept spiky brown mohawk tuft matching the reference artwork
  for (let i = 0; i < 5; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.025, 0.78 - i * 0.08, 7), hairMat);
    tuft.position.set((i % 2 === 0 ? -0.06 : 0.06), 0.84 - i * 0.05, 0.26 - i * 0.17);
    tuft.rotation.x = -0.45 - i * 0.18;
    tuft.rotation.z = (i % 2 === 0 ? -0.18 : 0.18);
    head.add(tuft);
  }

  // Expressive eyes + glowing pupils + angry brows
  const eyeGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.scale.set(1.25, 0.85, 0.65);
  eyeLeft.position.set(-0.26, 0.16, 0.64);
  head.add(eyeLeft);

  const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
  eyeRight.scale.set(1.25, 0.85, 0.65);
  eyeRight.position.set(0.26, 0.16, 0.64);
  head.add(eyeRight);

  for (const sx of [-0.26, 0.26]) {
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), pupilMat);
    pupil.position.set(sx, 0.16, 0.72);
    head.add(pupil);
  }

  const browGeo = new THREE.BoxGeometry(0.38, 0.1, 0.12);
  const browLeft = new THREE.Mesh(browGeo, hairMat);
  browLeft.position.set(-0.28, 0.34, 0.68);
  browLeft.rotation.z = -0.28;
  head.add(browLeft);

  const browRight = new THREE.Mesh(browGeo, hairMat);
  browRight.position.set(0.28, 0.34, 0.68);
  browRight.rotation.z = 0.28;
  head.add(browRight);

  // Articulated jaw with clenched teeth / roaring mouth
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.34, 0.28);
  head.add(jaw);

  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.62), skinMat);
  chin.position.set(0, -0.05, 0.2);
  jaw.add(chin);

  const mouthInner = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.18, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x2a0608, roughness: 0.9 }),
  );
  mouthInner.position.set(0, 0.08, 0.44);
  jaw.add(mouthInner);

  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 4), fangMat);
    tooth.position.set(t * 0.1, 0.11, 0.54);
    jaw.add(tooth);
  }

  // ---- ARMS & WRIST WRAPS & CLUB ----
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 1.48, 1.38, 0);
    body.add(shoulder);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), skinMat);
    shoulder.add(delt);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 1.15, 10), skinMat);
    upper.position.set(0, -0.56, 0);
    shoulder.add(upper);

    const fore = new THREE.Group();
    fore.position.set(0, -1.16, 0);
    shoulder.add(fore);

    const foreSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.24, 0.68, 10), skinMat);
    foreSkin.position.set(0, -0.26, 0);
    fore.add(foreSkin);

    // White cloth wrist wraps matching reference!
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.255, 0.48, 10), wrapMat);
    wrap.position.set(0, -0.68, 0);
    fore.add(wrap);

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), skinMat);
    fist.position.set(0, -1.04, 0.04);
    fore.add(fist);

    return { shoulder, fore };
  };

  // Character's left arm (+X) holds the club, matching the artwork
  const left = makeArm(1);
  const right = makeArm(-1);

  const club = new THREE.Group();
  club.position.set(0.08, -1.04, 0.12);
  club.rotation.set(Math.PI * 0.18, 0, -0.48);
  left.fore.add(club);

  const clubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.44, 2.95, 10), clubMat);
  clubShaft.position.set(0, 1.05, 0);
  club.add(clubShaft);
  const clubTip = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), clubMat);
  clubTip.scale.set(1, 0.78, 1);
  clubTip.position.set(0, 2.48, 0);
  club.add(clubTip);

  // ---- LEGS ----
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.58, -0.82, 0);
    body.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.3, 1.08, 10), skinMat);
    thigh.position.set(0, -0.5, 0);
    hip.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.85, 10), skinMat);
    shin.position.set(0, -1.25, 0);
    hip.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.96), skinMat);
    foot.position.set(0, -1.72, 0.2);
    hip.add(foot);

    return hip;
  };
  const legLeft = makeLeg(1);
  const legRight = makeLeg(-1);

  // ---- Floating Zzz icons for Cave Heist sleeping pose ----
  const zzzGroup = new THREE.Group();
  zzzGroup.position.set(0.8, 3.2, 0.6);
  root.add(zzzGroup);
  const zMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.82 });
  for (let i = 0; i < 3; i++) {
    const zBlock = new THREE.Mesh(new THREE.PlaneGeometry(0.45 + i * 0.14, 0.45 + i * 0.14), zMat);
    const zCanvas = makeCanvasTex(64, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = "900 54px sans-serif";
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 6;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeText("Z", w / 2, h / 2);
      ctx.fillText("Z", w / 2, h / 2);
    });
    zBlock.material = new THREE.MeshBasicMaterial({
      map: zCanvas,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    zBlock.position.set(i * 0.52, i * 0.62, 0);
    zzzGroup.add(zBlock);
  }
  zzzGroup.visible = false;

  const setPose = (mode: OgrePoseMode, time: number, intensity = 1) => {
    zzzGroup.visible = mode === "sleep";
    if (mode === "sleep") {
      // Seated heavy slumber facing camera so crimson face, mohawk, gold hoop, fang necklace & club shine!
      const breath = Math.sin(time * 1.45);
      body.position.set(0, 1.85 + breath * 0.08, 0);
      body.rotation.set(-0.26, 0.08, 0.04);
      head.rotation.set(0.34 + breath * 0.06, 0.12, -0.18);
      jaw.position.y = -0.35 - Math.max(0, breath) * 0.06;
      jaw.rotation.x = 0.36 + Math.max(0, breath) * 0.12;
      eyeLeft.scale.y = 0.14;
      eyeRight.scale.y = 0.14;
      eyeMat.emissive.setHex(0x220808);
      eyeMat.emissiveIntensity = 0.05;
      browLeft.rotation.z = -0.05;
      browRight.rotation.z = 0.05;
      left.shoulder.rotation.set(0.55, 0.15, 0.42);
      left.fore.rotation.set(-0.55, 0, 0);
      right.shoulder.rotation.set(0.42, -0.12, -0.48);
      right.fore.rotation.set(-0.45, 0, 0);
      legLeft.rotation.set(1.22, 0.18, 0.22);
      legRight.rotation.set(1.28, -0.18, -0.22);
      club.rotation.set(Math.PI * 0.48, 0, -0.32);

      for (let i = 0; i < zzzGroup.children.length; i++) {
        const z = zzzGroup.children[i];
        const phase = (time * 0.65 + i * 0.33) % 1;
        z.position.set(0.3 + phase * 1.1 + Math.sin(phase * 6) * 0.18, phase * 2.2, 0.2);
        z.scale.setScalar(0.55 + phase * 0.75);
        (z as THREE.Mesh).material = (z as THREE.Mesh).material;
        const mat = (z as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(phase * Math.PI) * 0.9;
      }
      return;
    }

    if (mode === "wake") {
      const roar = Math.sin(time * 14);
      const t = THREE.MathUtils.clamp(intensity, 0, 1);
      body.position.set(0, THREE.MathUtils.lerp(1.5, 2.45, t), 0);
      body.rotation.set(THREE.MathUtils.lerp(-1.1, 0.22, t), 0, 0);
      head.rotation.set(-0.18 + roar * 0.04, 0, roar * 0.05);
      jaw.rotation.x = 0.68 + Math.abs(roar) * 0.14;
      eyeLeft.scale.y = 1.08;
      eyeRight.scale.y = 1.08;
      eyeMat.emissive.setHex(0xff3b00);
      eyeMat.emissiveIntensity = 1.65;
      browLeft.rotation.z = -0.52;
      browRight.rotation.z = 0.52;
      left.shoulder.rotation.set(-2.3 * t + roar * 0.08, 0.15, 0.58);
      left.fore.rotation.set(-0.3, 0, 0);
      right.shoulder.rotation.set(-1.9 * t - roar * 0.08, -0.15, -0.68);
      right.fore.rotation.set(-0.45, 0, 0);
      legLeft.rotation.set(-0.1, 0, 0.12);
      legRight.rotation.set(0.1, 0, -0.12);
      club.rotation.set(Math.PI * 0.2, 0, -0.12);
      return;
    }

    if (mode === "chase") {
      const stride = time * (8.5 + intensity * 2.5);
      const s = Math.sin(stride);
      const c = Math.cos(stride);
      body.position.set(0, 2.38 + Math.abs(s) * 0.28, 0);
      body.rotation.set(0.28, s * 0.12, -s * 0.07);
      head.rotation.set(-0.18 + c * 0.06, -s * 0.1, 0);
      jaw.rotation.x = 0.34 + Math.max(0, c) * 0.2;
      eyeLeft.scale.y = 0.92;
      eyeRight.scale.y = 0.92;
      eyeMat.emissive.setHex(0xff5a00);
      eyeMat.emissiveIntensity = 1.15;
      browLeft.rotation.z = -0.45;
      browRight.rotation.z = 0.45;

      legLeft.rotation.set(s * 0.72, 0, 0.08);
      legRight.rotation.set(-s * 0.72, 0, -0.08);
      left.shoulder.rotation.set(-s * 0.65 - 0.55, 0, 0.35);
      left.fore.rotation.set(-0.65 - Math.max(0, s) * 0.25, 0, 0);
      right.shoulder.rotation.set(s * 0.85 - 0.25, 0, -0.35);
      right.fore.rotation.set(-0.75 + Math.min(0, s) * 0.25, 0, 0);
      club.rotation.set(Math.PI * 0.38, 0, -0.15);
      return;
    }

    if (mode === "swing") {
      const p = THREE.MathUtils.clamp(intensity, 0, 1);
      const arc = p < 0.45 ? -2.4 * (p / 0.45) : -2.4 + 3.25 * ((p - 0.45) / 0.55);
      body.position.set(0, 2.35 + (p < 0.45 ? p * 0.4 : -0.18), 0);
      body.rotation.set(0.18 + (p > 0.45 ? 0.38 : -0.15), -0.25 + p * 0.5, 0);
      head.rotation.set(-0.1, 0, 0);
      jaw.rotation.x = 0.62;
      eyeMat.emissive.setHex(0xff2200);
      eyeMat.emissiveIntensity = 1.9;
      left.shoulder.rotation.set(arc, 0.1, 0.28);
      left.fore.rotation.set(-0.25, 0, 0);
      right.shoulder.rotation.set(0.45, 0, -0.55);
      legLeft.rotation.set(-0.45, 0, 0.1);
      legRight.rotation.set(0.42, 0, -0.1);
      club.rotation.set(Math.PI * 0.25, 0, 0);
      return;
    }

    if (mode === "skid") {
      body.position.set(0, 2.15, 0);
      body.rotation.set(-0.32, 0.12, Math.sin(time * 22) * 0.1);
      head.rotation.set(0.25, 0, 0);
      jaw.rotation.x = 0.72;
      eyeLeft.scale.y = 1.35;
      eyeRight.scale.y = 1.35;
      eyeMat.emissive.setHex(0xffdd00);
      eyeMat.emissiveIntensity = 1.5;
      browLeft.rotation.z = 0.32;
      browRight.rotation.z = -0.32;
      left.shoulder.rotation.set(-1.55 + Math.sin(time * 18) * 0.4, 0.2, 0.75);
      right.shoulder.rotation.set(-1.55 - Math.sin(time * 18) * 0.4, -0.2, -0.75);
      legLeft.rotation.set(-0.55, 0, 0.2);
      legRight.rotation.set(0.65, 0, -0.2);
      club.rotation.set(0.4, 0, 0.4);
      return;
    }

    // fall — flailing cartoon plunge down the Trap Pit!
    const flail = Math.sin(time * 18);
    body.position.set(0, 2.2, 0);
    body.rotation.set(-0.55 + flail * 0.22, time * 1.1, flail * 0.35);
    head.rotation.set(0.2, 0, -flail * 0.18);
    jaw.rotation.x = 0.85;
    eyeLeft.scale.y = 1.4;
    eyeRight.scale.y = 1.4;
    browLeft.rotation.z = 0.35;
    browRight.rotation.z = -0.35;
    left.shoulder.rotation.set(-2.6 + flail * 0.6, 0, 0.9);
    right.shoulder.rotation.set(-2.6 - flail * 0.6, 0, -0.9);
    legLeft.rotation.set(flail * 0.8, 0, 0.25);
    legRight.rotation.set(-flail * 0.8, 0, -0.25);
    club.rotation.set(0.2, time * 4, 0.6);
  };

  setPose("sleep", 0, 0);

  return {
    root,
    body,
    head,
    jaw,
    eyeLeft,
    eyeRight,
    eyeMat,
    browLeft,
    browRight,
    armLeft: left.shoulder,
    armRight: right.shoulder,
    foreLeft: left.fore,
    foreRight: right.fore,
    legLeft,
    legRight,
    club,
    zzzGroup,
    setPose,
  };
}
