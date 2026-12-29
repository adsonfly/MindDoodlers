import * as THREE from "three";
import { mergeStaticMeshesByMaterial } from "../../engine/style_core";
import { addContactShadowDisc, createStylizedPool } from "../../engine/stylized_kit";
import { inlay, painted } from "../chapterArt";
import { ALTAR_Z, PLAZA, RAMP_END, RAMP_START, TERRACE, altarFloor } from "./altarMotion";

// Batch the trim, garden and colonnade once. Only the seal, lights and sun
// mechanism need to move after the player arrives.
export function buildSanctuary(parent: THREE.Group, stone: THREE.Material, gold: THREE.Material) {
  const shadowPool = createStylizedPool();
  const root = new THREE.Group();
  parent.add(root);
  const enamel = new THREE.MeshStandardMaterial({ color: 0x10374b, roughness: .42, metalness: .16 });
  const jade = new THREE.MeshStandardMaterial({ color: 0x147476, roughness: .66 });
  const moss = new THREE.MeshStandardMaterial({ color: 0x246245, flatShading: true });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x639538, flatShading: true });
  const rose = new THREE.MeshStandardMaterial({ color: 0xd33b63, flatShading: true });
  const blush = new THREE.MeshStandardMaterial({ color: 0xff8995, flatShading: true });
  const bark = new THREE.MeshStandardMaterial({ color: 0x5e3934 });
  const lantern = new THREE.MeshBasicMaterial({ color: 0xffed99, toneMapped: false });
  const sunFire = new THREE.MeshStandardMaterial({ color: 0xd6942c, emissive: 0xffb945, emissiveIntensity: .15 });
  const stonePaving = new THREE.MeshStandardMaterial({color: 0xeee4d5, map: painted("limestone", 1.6, 2)});
  const cube = new THREE.BoxGeometry(), bud = new THREE.OctahedronGeometry(1);
  const crown = new THREE.DodecahedronGeometry(1, 0);
  const column = new THREE.CylinderGeometry(.84, 1, 1, 12);
  function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, parentObject: THREE.Object3D = root) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.receiveShadow = true;
    mesh.castShadow = h > .8 || (geo === crown && w > .45);
    parentObject.add(mesh);
    return mesh;
  }
  const pi = Math.PI;
  const rise = TERRACE - PLAZA, run = RAMP_START - RAMP_END;
  const slope = Math.atan2(rise, run);
  const length = Math.hypot(rise, run);
  const middle = (RAMP_START + RAMP_END) / 2;
  function ramp(mat: THREE.Material, x: number, w: number, h: number, offset: number) {
    const mesh = part(cube, mat, x, (TERRACE + PLAZA) / 2 + offset - h / (2 * Math.cos(slope)),
      middle, w, h, length);
    mesh.rotation.x = slope;
  }
  ramp(stonePaving, 0, 8.7, .34, 0);
  ramp(enamel, 0, 3.5, .04, .012);
  ramp(jade, 0, 3.02, .04, .019);
  for (let i = 0; i < 8; i++) {
    const z = RAMP_START - (i + .5) * run / 8;
    const y = altarFloor(0, z);
    const gem = part(cube, i % 2 === 0 ? gold : sunFire, 0, y + .028, z, .28, .012, .28);
    gem.rotation.set(slope, pi / 4, 0);
    for (const side of [-1, 1]) {
      const height = y + .14;
      part(cube, stone, side * 4.99, height / 2, z, 1.36, height, run / 8 + .03);
      part(cube, enamel, side * 4.99, height - .07, z + run / 16, 1.36, .068, .038);
      part(cube, gold, side * 1.32, y + .036, z, .13, .016, .13).rotation.set(slope, pi / 4, 0);
    }
  }
  for (const side of [-1, 1]) {
    ramp(gold, side * 1.57, .07, .045, .03);
    ramp(enamel, side * 4.25, .36, .42, .24);
    ramp(gold, side * 4.25, .4, .08, .28);
    for (const z of [5.05, 1, -3.6, -7.9]) {
      const x = side * 4.35, y = altarFloor(x, z);
      part(column, enamel, x, y + .34, z, .39, .94, .39);
      part(column, gold, x, y + .87, z, .46, .18, .46);
      part(bud, lantern, x, y + 1.3, z, .22, .4, .22);
    }
    for (const [x, z, h] of [[6.7,-6.9,6.5],[9,-12.7,7.7],[7.3,-19.8,9],[4.35,-22.4,7.7]]) {
      const px = x * side;
      const y = TERRACE + h;
      addContactShadowDisc(root, px, TERRACE, z, 2.2, shadowPool);
      part(column, stone, px, TERRACE + h / 2, z, .72, h, .72);
      for (const [off, radius, height, mat] of [
        [TERRACE, 1.02, .63, enamel], [TERRACE + .4, .91, .16, gold],
        [TERRACE + .66, .79, .24, jade], [y - .7, .69, .24, jade],
        [y - .48, .72, .13, gold], [y, .99, .75, enamel], [y + .42, 1.04, .14, gold],
      ] as const) part(column, mat, px, off, z, radius, height, radius);
      part(bud, sunFire, px, y + 1.08, z, .41, .82, .41);
      // Teal pennants with gilded hems and a cut crystal motif.
      const flagX = px - side * 1.29;
      part(cube, gold, flagX, y - .34, z, 2.18, .095, .1);
      part(cube, jade, flagX, y - 1.72, z, 1.05, 2.7, .06);
      part(cube, gold, flagX, y - 2.88, z + .06, 1.04, .079, .06);
      part(bud, gold, flagX, y - 1.72, z + .08, .29, .67, .085);
    }
  }
  // Gardens frame the playable path. Cluster a mix of blossom and evergreen
  // canopies at different depths so their silhouettes separate as the camera moves.
  for (const side of [-1, 1]) {
    for (const [x,z,s] of [[12.4,6,1],[11.1,-2,.95],[14,-13,1.6],[15.5,-23,1.3],[9,-28,.95],[23,-4,1.2]]) {
      const px = x * side;
      addContactShadowDisc(root, px, 0, z, 5 * s, shadowPool);
      part(column, bark, px, 2.56 * s, z, .62 * s, 5.4 * s, .56 * s).rotation.z = side * .13;
      for (let i = 0; i < 7; i++) {
        const theta = i * 2.4;
        part(crown, i % 3 === 1 ? moss : leaf, px + Math.sin(theta) * s, .1, z + Math.cos(theta) * s, s, .88 * s, s);
      }
      const flowers = x < 13;
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + side, r = Math.sqrt(i) * .89 * s;
        const tx = px + Math.cos(a) * r - side * .6, tz = z + Math.sin(a) * r;
        const y = (7.1 - i * .18 + .55 * Math.sin(i * 4)) * s;
        const bright = i % 3 === 0;
        const mat = flowers ? (bright ? blush : rose) : (bright ? leaf : moss);
        part(crown, mat, tx, y, tz, 2.28 * s, 1.38 * s, 2.08 * s).rotation.y = a;
        if (i >= 9) {
          const twig = part(column, bark, (px + tx) / 2, (y + 2.5 * s) / 2, (tz + z) / 2, .16, 1, .16);
          const axis = new THREE.Vector3(tx - px, y - 2.5 * s, tz - z);
          twig.scale.y = axis.length();
          twig.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
        }
      }
    }
    for (let i = 0; i < 64; i++) {
      const z = 8 - i * .46, s = .64 + .26 * Math.cos(i * 7.33);
      const x = side * (z > -3.8 ? 6.25 + Math.max(0, z - 3) : 5.35 + 1.7 * Math.sin((z + 4) * -.17));
      const y = z > -3.8 ? .13 : TERRACE;
      if (i % 3 === 0) addContactShadowDisc(root, x, y, z, 1.6, shadowPool);
      part(crown, i % 3 ? moss : leaf, x, y + s * .32, z, s * 1.41, s, s * 1.32);
      for (let j = 0; j < 3; j++) {
        const r = .105 + .068 * Math.sin(i + j);
        part(crown, j === 2 ? lantern : i % 3 ? rose : blush, x - .48 * side + .29 * Math.sin(i * j),
          y + s * (1.02 + .09 * j), z + .15 * j, r, r, r);
      }
    }
  }

  // A radial sun dial behind the altar answers the diamond's light.
  const dial = new THREE.Group();
  parent.add(dial);
  dial.position.set(0, 6.08, -18.35);
  for (const [r, width, material] of [[2.44,.095,gold],[2.72,.15,enamel],[2.91,.055,sunFire],[3.48,.036,gold]] as const) {
    dial.add(new THREE.Mesh(new THREE.TorusGeometry(r, width, 6, 64), material));
  }
  for (let i = 0; i < 24; i++) {
    const a = i * pi / 12, long = i % 3 === 0;
    part(bud, long ? sunFire : gold, Math.sin(a) * 3.23, Math.cos(a) * 3.23, .13,
      long ? .23 : .145, long ? .89 : .48, .15, dial).rotation.z = -a;
  }
  // Radial paving and gold bands around the dais.
  for (const [y, top, h, mat] of [[2.24, 2.96, .19, enamel], [2.58, 2.52, .12, gold],
    [2.85, 1.7, .25, enamel],[3.76, 1.38, .22, jade],[3.97, 1.45, .12, gold]] as const) {
    part(new THREE.CylinderGeometry(top, top + .07, h, 12), mat, 0, y, ALTAR_Z, 1, 1, 1);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6;
    part(bud, sunFire, Math.sin(a) * 1.44, 3.32, ALTAR_Z + Math.cos(a) * 1.44, .13, .34, .13);
  }
  for (const side of [-1, 1]) {
    part(cube, enamel, side * 1.66, TERRACE + .008, -7.05, .2, .014, 6.45);
    part(cube, gold, side * 1.66, TERRACE + .02, -7.05, .075, .014, 6.45);
  }
  addContactShadowDisc(root, 0, TERRACE, ALTAR_Z, 4.7, shadowPool);
  mergeStaticMeshesByMaterial(root);
  mergeStaticMeshesByMaterial(dial);
  inlay(parent, "sun", 5.45, 0, .103, 8.58, "#087d87", .82);
  inlay(parent, "sun", 11.2, 0, 2.138, ALTAR_Z, "#aa6b1e", .73);

  return (time: number, bloom: number, sealAge: number) => {
    dial.rotation.z = .03 * time + bloom * pi / 2;
    sunFire.emissiveIntensity = .08 + Math.min(1, sealAge * 1.5) * .42 + bloom * 1.75;
  };
}
