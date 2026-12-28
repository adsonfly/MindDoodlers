import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeCanvasTex } from "../../engine/pbr_kit";
import { painted } from "../chapterArt";
import { createRedOgreRig } from "./ogreModel";
import { createTrail } from "./trail";
import { fern, halo, mist } from "./trailArt";

export interface TrapBridgeSetpiece {
  group: THREE.Group;
  planks: THREE.Mesh[];
  ropeLeft: THREE.Mesh;
  ropeRight: THREE.Mesh;
  latchCrystal: THREE.Mesh;
  latchRing: THREE.Mesh;
  dustBurst: THREE.InstancedMesh;
  update: (time: number, ropeCut: boolean, fallTimer: number) => void;
}


export type OzChaseWorldBuild = ReturnType<typeof buildOzChaseWorld>;

function makeWoodPlankTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#754724";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3f220e";
    ctx.lineWidth = 4;
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? "#85522c" : "#6c4020";
      ctx.fillRect(0, y + 2, w, 28);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // iron nail dots
    ctx.fillStyle = "#2b2520";
    for (let y = 14; y < h; y += 32) {
      ctx.beginPath();
      ctx.arc(14, y, 3, 0, Math.PI * 2);
      ctx.arc(w - 14, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}


export function buildOzChaseWorld(){
  const group=new THREE.Group(), trackRoot=new THREE.Group();
  group.add(trackRoot);
  const trail=createTrail(trackRoot,group);
  const ogre=createRedOgreRig(1);
  group.add(ogre.root);
  const stoneBlockMat=new THREE.MeshStandardMaterial({map:painted("limestone",3,5),color:0xd1b485});
  const woodMat=new THREE.MeshStandardMaterial({map:makeWoodPlankTex(),color:0xffcd96});
  const trapGroup = new THREE.Group();
  trapGroup.visible = false;
  group.add(trapGroup);

  const safeNearLedge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.0, 12), stoneBlockMat);
  safeNearLedge.position.set(0, -2.0, 12);
  trapGroup.add(safeNearLedge);

  const safeFarLedge = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.0, 16), stoneBlockMat);
  safeFarLedge.position.set(0, -2.0, -14);
  trapGroup.add(safeFarLedge);

  // Textured Trap Pit canyon walls descending cleanly BELOW bridge level so sky vista shines!
  const pitWallMat = new THREE.MeshStandardMaterial({
    color: 0x544a58,
    map: painted("limestone", 2, 3),
    roughness: 0.94,
  });
  for (const sx of [-11.5, 11.5]) {
    const pw = new THREE.Mesh(new THREE.BoxGeometry(8, 28, 24), pitWallMat);
    pw.position.set(sx, -16.5, 0);
    trapGroup.add(pw);
  }
  // Rock faces continue underneath the two landings. The crane shot sees
  // all the way down the chasm as debris falls past the camera.
  for(const z of [-10,10]){
    const wall = new THREE.Mesh(new THREE.BoxGeometry(16,27,8),pitWallMat);
    wall.position.set(0,-17.44,z);
    trapGroup.add(wall);
  }
  const trim = new THREE.MeshStandardMaterial({color:0xd89336,metalness:.33,roughness:.39});
  const edge = new THREE.MeshStandardMaterial({color:0x35534e,roughness:.7});
  const leaf = new THREE.MeshBasicMaterial({map:fern(),side:THREE.DoubleSide,alphaTest:.39});
  const accents = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),leaf,28);
  const rimStone = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.54,1),pitWallMat,28);
  const pose = new THREE.Object3D();
  let cursor=0;
  for(const side of [-1,1]){
    for(let j=0;j<14;j++){
      const z=j<7 ? -6.55-j*1.7 : 6.6+(j-7)*1.7;
      const x=side*(j<7 ? 5.4 : 4.55);
      const h=.88+.41*(j%4);
      pose.position.set(x,.15,z);pose.rotation.set(.1*j,.31*j,side*.18);
      pose.scale.set(2.2,h,2.9);pose.updateMatrix();rimStone.setMatrixAt(cursor,pose.matrix);
      pose.position.set(x-side*.67,h*.45,z);
      pose.rotation.set(0,side*.39,.27*side);
      pose.scale.set(2.31,h,1);pose.updateMatrix();accents.setMatrixAt(cursor++,pose.matrix);
    }
  }
  trapGroup.add(accents,rimStone);
  const pitGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x0b0816, side: THREE.DoubleSide }),
  );
  pitGlow.rotation.x = -Math.PI / 2;
  pitGlow.position.set(0, -22, 0);
  trapGroup.add(pitGlow);

  // 8 wooden bridge planks that shatter & fall downward when rope latch is cut!
  const planks: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const plank = new THREE.Mesh(new RoundedBoxGeometry(5.6, .36, 1.38, 2, .09), woodMat);
    plank.position.set(0, -0.18, 5.25 - i * 1.5);
    plank.receiveShadow=true;
    trapGroup.add(plank);
    planks.push(plank);
  }

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.5,
  });
  const ropeLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 14.5, 6), ropeMat);
  ropeLeft.rotation.x = Math.PI / 2;
  ropeLeft.position.set(-2.95, 1.35, -0.4);
  trapGroup.add(ropeLeft);

  const ropeRight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 14.5, 6), ropeMat);
  ropeRight.rotation.x = Math.PI / 2;
  ropeRight.position.set(2.95, 1.35, -0.4);
  trapGroup.add(ropeRight);

  // Anchor post & glowing Rune Latch Crystal at the safe far ledge!
  const anchorPost = new THREE.Mesh(new RoundedBoxGeometry(1.07,2.8,1.07,2,.08),edge);
  anchorPost.position.set(2.95, 1.4, -7.2);
  trapGroup.add(anchorPost);
  for(const h of [.22,.6,2.24,2.65]){
    const band=new THREE.Mesh(new RoundedBoxGeometry(1.31,.24,1.31,2,.05),trim);
    band.position.set(2.95,h,-7.2);trapGroup.add(band);
  }
  const sigil=new THREE.Mesh(new THREE.OctahedronGeometry(.3),trim);
  sigil.scale.y=1.98;sigil.position.set(2.95,1.45,-7.73);trapGroup.add(sigil);
  const flare=new THREE.Sprite(new THREE.SpriteMaterial({map:halo(),color:0xffc235,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
  flare.position.set(2.95,3.21,-7.44);flare.scale.setScalar(3.4);trapGroup.add(flare);

  const latchCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.1,
    }),
  );
  latchCrystal.position.set(2.95, 2.95, -7.2);
  trapGroup.add(latchCrystal);

  const latchRing = new THREE.Mesh(
    new THREE.RingGeometry(.89, .97, 38),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, toneMapped: false }),
  );
  latchRing.position.set(2.95, 2.95, -7.2);
  trapGroup.add(latchRing);

  // Dust plume bursting out of Trap Pit when bridge collapses
  const dustCount = 26;
  const dustBurst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.81,2.2),
    new THREE.MeshBasicMaterial({map:mist(),color:0xf1be88,transparent:true,depthWrite:false,side:THREE.DoubleSide,opacity:.44}),
    dustCount,
  );
  dustBurst.frustumCulled = false;
  dustBurst.visible = false;
  trapGroup.add(dustBurst);

  const poseTmp = new THREE.Object3D();

  const trapBridge: TrapBridgeSetpiece = {
    group: trapGroup,
    planks,
    ropeLeft,
    ropeRight,
    latchCrystal,
    latchRing,
    dustBurst,
    update(time: number, ropeCut: boolean, fallTimer: number) {
      flare.visible=!ropeCut;
      latchRing.position.y=latchCrystal.position.y=3.44+.065*Math.sin(time*5.6);
      latchCrystal.rotation.y = time * 3.2;
      latchRing.scale.setScalar(1 + Math.sin(time * 7) * 0.18);
      latchRing.visible = !ropeCut;
      latchCrystal.visible = !ropeCut;

      if (!ropeCut) {
        ropeLeft.rotation.set(Math.PI / 2, 0, 0);
        ropeRight.rotation.set(Math.PI / 2, 0, 0);
        ropeLeft.position.set(-2.95, 1.35, -0.4);
        ropeRight.position.set(2.95, 1.35, -0.4);
        dustBurst.visible = false;
        for (let i = 0; i < planks.length; i++) {
          const jitter = Math.sin(time * 24 + i * 1.4) * 0.03;
          planks[i].position.set(0, -0.18 + jitter, 5.25 - i * 1.5);
          planks[i].rotation.set(0, 0, jitter * 0.4);
        }
      } else {
        // Ropes whip aside, planks splinter & plunge into the Trap Pit!
        const ft = Math.max(0, fallTimer);
        ropeLeft.position.set(-2.95 - ft * 1.1, 1.35 - ft * ft * 2.5, -0.4);
        ropeRight.position.set(2.95 + ft * 1.4, 1.35 - ft * ft * 3.1, -0.4);
        ropeRight.rotation.z = ft * 1.4;
        ropeLeft.rotation.z = -ft * 1.1;

        for (let i = 0; i < planks.length; i++) {
          const delay = Math.abs(i - 3.5) * 0.08;
          const pt = Math.max(0, ft - delay);
          const fallY = -0.18 - pt * pt * 7.8;
          planks[i].position.set(
            Math.sin(i * 2.1) * pt * 0.9,
            fallY,
            5.25 - i * 1.5,
          );
          planks[i].rotation.set(pt * (i % 2 === 0 ? 1.8 : -1.6), pt * 0.7, pt * (i - 3.5) * 0.4);
        }

        dustBurst.visible = ft > .35 && ft < 1.73;
        dustBurst.material.opacity=.36*(1-THREE.MathUtils.smoothstep(ft,.68,1.73));
        for (let i = 0; i < dustCount; i++) {
          const p = Math.min(1, Math.max(0, (ft - 0.35) / 2.2));
          const ang = (i / dustCount) * Math.PI * 2;
          const r = 1.4 + p * (4.5 + (i % 3) * 1.4);
          poseTmp.position.set(Math.cos(ang) * r, -1.2 + p * (4.8 + (i % 4) * 1.2), -0.5 + Math.sin(ang) * r * 0.9);
          poseTmp.scale.setScalar((0.8 + (i % 3) * 0.45) * (1 - p * 0.55));
          poseTmp.rotation.set(.8*p,Math.PI+(i%3-1)*.51,.24*Math.sin(time+i));
          poseTmp.updateMatrix();
          dustBurst.setMatrixAt(i, poseTmp.matrix);
        }
        dustBurst.instanceMatrix.needsUpdate = true;
      }
    },
  };


  return {group,trackRoot,ogre,trapBridge,...trail};
}
