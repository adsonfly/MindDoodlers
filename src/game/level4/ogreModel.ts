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
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeCanvasTex } from "../../engine/pbr_kit";

export type OgrePoseMode = "sleep" | "wake" | "chase" | "swing" | "threat" | "skid" | "fall";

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
    ctx.fillStyle = "rgba(120, 16, 20, 0.32)";
    for (let i = 0; i < 42; i++) {
      const x = ((i * 37) % 116) + 6;
      const y = ((i * 53) % 116) + 6;
      const r = .55 + (i % 3) * .57;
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

  const smooth = new THREE.SphereGeometry(1,18,12);
  const dark = new THREE.MeshStandardMaterial({color:0x81121b});
  function oval(parent: THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const o=new THREE.Mesh(smooth,mat);
    o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o;
  }
  for(const side of [-1,1]){
    oval(body,skinMat,side*.48,.8,.65,.63,.47,.31).rotation.z=side*.14;
    oval(body,skinMat,side*.25,.25,.69,.29,.24,.13);
    oval(body,skinMat,side*.25,-.09,.68,.29,.22,.12);
  }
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
    const flap = new THREE.Mesh(new RoundedBoxGeometry(0.53, 1.62, 0.21, 2, .085), vestMat);
    flap.position.set(side * 0.94, 0.65, 0.76);
    flap.rotation.y = side * -0.58;
    flap.rotation.z = side * -0.14;
    body.add(flap);

    // Shoulder straps connecting front flap cleanly over the shoulders
    const strap = new THREE.Mesh(new RoundedBoxGeometry(0.49, 0.27, 1.16, 2, .085), vestMat);
    strap.position.set(side * 0.86, 1.48, 0.12);
    strap.rotation.z = side * -0.22;
    body.add(strap);

    // Jagged lower teeth hem
    for (let j = 0; j < 3; j++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), vestMat);
      spike.position.set(side * (0.82 + j * 0.14), -0.18, 0.76 + (1 - j) * 0.08);
      spike.rotation.z = Math.PI;
      body.add(spike);
    }
  }

  // Fang necklace (white conical teeth strung clearly across the exposed red chest!)
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.83,1.49,.71),new THREE.Vector3(-.52,1.32,.96),
    new THREE.Vector3(0,1.25,1.05),new THREE.Vector3(.52,1.32,.96),new THREE.Vector3(.83,1.49,.71),
  ]),20,.034,6,false),hairMat);
  cord.position.y=-.11;
  body.add(cord);
  for (let i = 0; i < 7; i++) {
    const a = -0.95 + (i / 6) * 1.9;
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.38, 12), fangMat);
    fang.position.set(Math.sin(a) * 0.74, 1.21 - Math.cos(a) * 0.2, 0.70 + Math.cos(a) * 0.35);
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
  head.position.set(0, 2.18, 0.18);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.76, 32, 24), skinMat);
  cranium.scale.set(0.96, 1.05, 0.94);
  head.add(cranium);
  head.scale.setScalar(1.11);
  for(const side of [-1,1]){
    oval(head,skinMat,.34*side,-.085,.43,.31,.24,.21);
    oval(head,dark,.76*side,.07,.096,.205,.078,.052).rotation.z=.32*side;
    oval(head,dark,.106*side,-.083,.873,.043,.03,.014);
    for(let i=0;i<3;i++)oval(head,dark,(.327+i*.058)*side,-.04-i%2*.064,.645-i*.011,.016,.018,.012);
  }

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

  // Sweep the locks back along separate curved, tapered spines.
  const honey=new THREE.MeshStandardMaterial({color:0xde9e50,roughness:.78});
  for(let j=0;j<7;j++){
    const x=(j-3)*.076;
    const line=new THREE.CatmullRomCurve3([
      new THREE.Vector3(x*.4,.49,.53),new THREE.Vector3(x,.79,.38),
      new THREE.Vector3(x*.82+.1,1.03-Math.abs(x)*.68,.14),
      new THREE.Vector3(x*.53-.065,1.19-Math.abs(x)*.86,-.12),
    ]);
    const geo=new THREE.TubeGeometry(line,12,.103,8,false);
    const v=geo.getAttribute("position");
    for(let k=0;k<v.count;k++){
      const t=Math.floor(k/9)/12, p=line.getPointAt(t);
      const q=new THREE.Vector3().fromBufferAttribute(v,k).lerp(p,t**4+(1-t)**12*.84);
      v.setXYZ(k,q.x,q.y,q.z);
    }
    geo.computeVertexNormals();
    head.add(new THREE.Mesh(geo,j%3===1?honey:hairMat));
  }
  // Expressive eyes + glowing pupils + angry brows
  const eyeGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.scale.set(1.25, 0.85, 0.65);
  eyeLeft.position.set(-0.26, 0.16, 0.665);
  head.add(eyeLeft);

  const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
  eyeRight.scale.set(1.25, 0.85, 0.65);
  eyeRight.position.set(0.26, 0.16, 0.665);
  head.add(eyeRight);

  const glint=new THREE.MeshBasicMaterial({color:0xfff9da});
  for(const eye of [eyeLeft,eyeRight]){
    oval(eye,pupilMat,eye===eyeLeft?.012:-.012,0,.098,.052,.082,.038);
    oval(eye,glint,-.02,.031,.131,.018,.022,.016);
  }
  const browGeo = new RoundedBoxGeometry(0.455, 0.132, 0.16, 2, .085);
  const browLeft = new THREE.Mesh(browGeo, dark);
  browLeft.position.set(-0.28, 0.31, 0.704);
  browLeft.rotation.z = -0.28;
  head.add(browLeft);

  const browRight = new THREE.Mesh(browGeo, dark);
  browRight.position.set(0.28, 0.31, 0.704);
  browRight.rotation.z = 0.28;
  head.add(browRight);

  // Articulated jaw with clenched teeth / roaring mouth
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.34, 0.28);
  head.add(jaw);

  const chin = new THREE.Mesh(new RoundedBoxGeometry(.92,.39,.72,3,.17), skinMat);
  chin.position.set(0, -0.05, 0.2);
  jaw.add(chin);
  for(const side of [-1,1]){
    const tusk=new THREE.Mesh(new THREE.ConeGeometry(.067,.196,10),fangMat);
    tusk.position.set(side*.275,.15,.577);
    tusk.rotation.z=-side*.25;
    jaw.add(tusk);
  }

  const mouthInner = new THREE.Mesh(
    new RoundedBoxGeometry(0.662, 0.21, 0.24, 2, .085),
    new THREE.MeshStandardMaterial({ color: 0x2a0608, roughness: 0.9 }),
  );
  mouthInner.position.set(0,.09,.475);
  jaw.add(mouthInner);

  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new RoundedBoxGeometry(.091,.084,.068,2,.018), fangMat);
    tooth.position.set(t * 0.1, .152, .596);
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
    oval(shoulder,skinMat,.055*side,-.52,.015,.413,.651,.405);

    const fore = new THREE.Group();
    fore.position.set(0, -1.16, 0);
    shoulder.add(fore);

    const foreSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.24, 0.68, 10), skinMat);
    foreSkin.position.set(0, -0.26, 0);
    fore.add(foreSkin);

    // White cloth wrist wraps matching reference!
    oval(fore,skinMat,0,-.25,0,.34,.46,.334);
    for(let k=0;k<4;k++){
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.315-k*.008,.309-k*.008,.134,16),wrapMat);
      band.position.y=-.49-k*.116;
      band.rotation.z=(k%2?-.07:.1)*side;
      fore.add(band);
    }
    for(let k=-1;k<3;k++)oval(fore,skinMat,k*.105-.055,-1.117,.202,.087,.163,.103);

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

  const clubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.446, 0.107, 2.95, 18), clubMat);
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
    oval(hip,skinMat,0,-.46,0,.435,.577,.43);

    const knee = new THREE.Group(), ankle = new THREE.Group();
    knee.position.y = -.9;
    ankle.position.y = -.78;
    hip.add(knee);
    knee.add(ankle);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.85, 10), skinMat);
    shin.position.set(0, -.35, 0);
    knee.add(shin);
    oval(knee,skinMat,0,-.29,-.035,.307,.414,.287);
    oval(knee,skinMat,0,0,.03,.316,.29,.311);

    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.28, 0.96, 2, .085), skinMat);
    foot.position.set(0, -.04, 0.2);
    ankle.add(foot);
    for(let k=-1;k<3;k++)oval(ankle,skinMat,k*.134-.065,-.08,.61,.09,.104,.14);

    return {hip,knee,ankle};
  };
  const leading = makeLeg(1), trailing = makeLeg(-1);
  const legLeft = leading.hip, legRight = trailing.hip;

  // A heel recovers under the body before the next step. The planted
  // foot counter-rotates as the hips pitch and the knee straightens.
  function strideLeg(leg:typeof leading, side:number, swing:number, lift:number){
    const recovery=Math.max(0,lift);
    const flex=.18+1.12*recovery;
    const hip=.72*swing-.35-.45*recovery;
    leg.hip.rotation.set(hip,0,.078*side);
    leg.knee.rotation.x=flex;
    leg.ankle.rotation.x=-.28-hip-flex+.67*recovery;
  }

  root.traverse(o=>{ if(o instanceof THREE.Mesh)o.castShadow=true; });
  const setPose = (mode: OgrePoseMode, time: number, intensity = 1) => {
    leading.knee.rotation.x=trailing.knee.rotation.x=0;
    leading.ankle.rotation.x=trailing.ankle.rotation.x=0;
    hoop.rotation.set(.09*Math.cos(time*5),Math.PI*.18,.12*Math.sin(time*5));
    jaw.position.y=-.34;
    eyeLeft.scale.y=eyeRight.scale.y=.91;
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

      eyeLeft.scale.y=eyeRight.scale.y=.034;
      return;
    }

    if (mode === "wake") {
      const roar = Math.sin(time * 14);
      const t = THREE.MathUtils.clamp(intensity, 0, 1);
      body.position.set(0, THREE.MathUtils.lerp(1.85, 2.63, t), 0);
      body.rotation.set(THREE.MathUtils.lerp(-.26,.13,t), 0, 0);
      head.rotation.set(.34-.49*t+roar*.03*t,.12-.42*t,-.18*(1-t)+roar*.05*t);
      jaw.rotation.x = .22 + t * (.48 + Math.abs(roar)*.14);
      eyeLeft.scale.y = 1.08;
      eyeRight.scale.y = 1.08;
      eyeMat.emissive.setHex(0xff3b00);
      eyeMat.emissiveIntensity = .25;
      browLeft.rotation.z = -0.52;
      browRight.rotation.z = 0.52;
      left.shoulder.rotation.set(.55 - 2.85 * t + roar * 0.08, 0.15, 0.58);
      left.fore.rotation.set(-0.3, 0, 0);
      right.shoulder.rotation.set(.42 - 2.32 * t - roar * 0.08, -0.15, -0.68);
      right.fore.rotation.set(-0.45, 0, 0);
      legLeft.rotation.set(1.22-1.32*t, 0, 0.12);
      legRight.rotation.set(1.28-1.18*t, 0, -0.12);
      club.rotation.set(Math.PI * 0.2, 0, -0.12);
      return;
    }

    if (mode === "chase") {
      const stride = time * (8.5 + intensity * 2.5);
      const s = Math.sin(stride);
      const c = Math.cos(stride);
      body.position.set(.095*c, 2.49 + .17*s*s, 0);
      body.rotation.set(.28+.04*Math.cos(2*stride-.4), s*.15, -c*.067);
      head.rotation.set(-.18+.055*Math.sin(2*stride-.93), -s*.12, c*.045);
      hoop.rotation.x=.37*Math.sin(stride-.55);
      hoop.rotation.z=.19*Math.cos(2*stride-.8);
      jaw.rotation.x = 0.34 + Math.max(0, c) * 0.2;
      eyeLeft.scale.y = 0.92;
      eyeRight.scale.y = 0.92;
      eyeMat.emissive.setHex(0xff5a00);
      eyeMat.emissiveIntensity = 1.15;
      browLeft.rotation.z = -0.45;
      browRight.rotation.z = 0.45;

      strideLeg(leading,1,s,-c);
      strideLeg(trailing,-1,-s,c);
      left.shoulder.rotation.set(-s * 0.65 - 0.55, 0, 0.35);
      left.fore.rotation.set(-0.65 - Math.max(0, s) * 0.25, 0, 0);
      right.shoulder.rotation.set(s * 0.85 - 0.25, 0, -0.35);
      right.fore.rotation.set(-0.75 + Math.min(0, s) * 0.25, 0, 0);
      club.rotation.set(Math.PI*.38+.17*Math.sin(stride-.68),.08*c,-.15);
      return;
    }

    if (mode === "swing") {
      const p = THREE.MathUtils.clamp(intensity, 0, 1);
      const windup=THREE.MathUtils.smoothstep(p,0,.45);
      const strike=THREE.MathUtils.smoothstep(p,.45,.88);
      const arc=-2.4*windup+3.25*strike-.33*THREE.MathUtils.smoothstep(p,.88,1);
      leading.knee.rotation.x=.14+.34*strike;
      trailing.knee.rotation.x=.11+.21*windup;
      hoop.rotation.x=.4*Math.sin(strike*4.2);
      body.position.set(0, 2.52 + .12*Math.sin(p*Math.PI*2), 0);
      body.rotation.set(.18-.15*windup+.53*strike, -.25+p*.5, -.07*strike);
      head.rotation.set(-0.1, 0, 0);
      jaw.rotation.x = 0.62;
      eyeMat.emissive.setHex(0xff2200);
      eyeMat.emissiveIntensity = .21;
      left.shoulder.rotation.set(arc, 0.1, 0.28);
      left.fore.rotation.set(-0.25, 0, 0);
      right.shoulder.rotation.set(0.45, 0, -0.55);
      legLeft.rotation.set(-0.45, 0, 0.1);
      legRight.rotation.set(0.42, 0, -0.1);
      club.rotation.set(Math.PI * 0.25, 0, 0);
      return;
    }

    if (mode === "threat") {
      // Brace on the bridge and draw the club back while waiting for the cut.
      const load=THREE.MathUtils.smoothstep(time,0,.62);
      const breath=Math.sin(time*4.4);
      body.position.set(0,2.62+.046*breath,0);
      body.rotation.set(.18-.12*load+.03*breath,-.19*load,0);
      head.rotation.set(.04+.035*breath,.15*load,-.05);
      jaw.rotation.x=.37+.18*breath;
      browLeft.rotation.z=-.47;
      browRight.rotation.z=.47;
      eyeMat.emissive.setHex(0xff5900);
      eyeMat.emissiveIntensity=.42;
      left.shoulder.rotation.set(-.76-1.42*load,.05,.4);
      right.shoulder.rotation.set(-.48-.38*load,0,-.53);
      left.fore.rotation.set(-.62,0,0);
      right.fore.rotation.set(-.4,0,0);
      legLeft.rotation.set(-.28,0,.16);
      legRight.rotation.set(.16,0,-.16);
      leading.knee.rotation.x=.29;
      trailing.knee.rotation.x=.09;
      club.rotation.set(1.35+.17*load,0,-.32);
      return;
    }

    if (mode === "skid") {
      leading.knee.rotation.x=.46;
      trailing.knee.rotation.x=.23;
      const skidWave = Math.sin(time*18)*intensity;
      body.position.set(0, 2.15+.06*skidWave, 0);
      body.rotation.set(-0.32, 0.12, Math.sin(time * 22) * 0.1);
      head.rotation.set(0.25, 0, 0);
      jaw.rotation.x = 0.72;
      eyeLeft.scale.y = 1.35;
      eyeRight.scale.y = 1.35;
      eyeMat.emissive.setHex(0xffdd00);
      eyeMat.emissiveIntensity = 1.5;
      browLeft.rotation.z = 0.32;
      browRight.rotation.z = -0.32;
      left.shoulder.rotation.set(-1.55 + skidWave*.4, 0.2, 0.75);
      right.shoulder.rotation.set(-1.55 - skidWave*.4, -0.2, -0.75);
      legLeft.rotation.set(-0.55, 0, 0.2);
      legRight.rotation.set(0.65, 0, -0.2);
      left.fore.rotation.x=-.48;
      right.fore.rotation.x=-.37;
      club.rotation.set(1.75+.15*Math.sin(time*12),0,-.74);
      return;
    }

    // fall — flailing cartoon plunge down the Trap Pit!
    const flail = Math.sin(time * 18);
    leading.knee.rotation.x=.49+.43*flail;
    trailing.knee.rotation.x=.49-.43*flail;
    hoop.rotation.z=.29*Math.sin(time*13);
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
    setPose,
  };
}
