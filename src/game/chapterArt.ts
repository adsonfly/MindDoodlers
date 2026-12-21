import * as THREE from "three";

type Surface = "meadow" | "limestone" | "clockwork" | "rift";

// Each chapter owns its samplers. disposeObject3D releases them with the level.
export function painted(surface: Surface, across = 1, along = across) {
  // Keep the very first frame readable while Android decodes the WebP.
  const colors = { meadow: "#82ae42", limestone: "#ddcdb4", clockwork: "#526c79", rift: "#423578" };
  const swatch = document.createElement("canvas");
  swatch.width = swatch.height = 2;
  const context = swatch.getContext("2d")!;
  context.fillStyle = colors[surface];
  context.fillRect(0, 0, 2, 2);
  const map = new THREE.Texture(swatch);
  map.needsUpdate = true;
  new THREE.ImageLoader().load("/art/" + surface + ".webp", image => {
    // WebGL2 uses immutable storage. Release the 2px placeholder before
    // uploading a full-size image if the first frame already rendered it.
    map.dispose();
    map.image = image;
    map.needsUpdate = true;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.repeat.set(across, along);
  map.anisotropy = 2;
  return map;
}

// One camera-relative sky dome. The four painted landscapes occupy a 2x2 atlas.
// Mirror alternate sections so a full camera orbit has no seam at the poles.
export function createHorizon() {
  const plate = new THREE.TextureLoader().load("/art/horizons.webp", () => {
    material.uniforms.loaded.value = 1;
  });
  plate.colorSpace = THREE.SRGBColorSpace;
  plate.minFilter = THREE.LinearFilter;
  plate.generateMipmaps = false;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      plate: { value: plate }, loaded: { value: 0 }, chapter: { value: 1 },
      c0: { value: new THREE.Color("#d8ecf7") }, c1: { value: new THREE.Color("#a8d6f6") },
      c2: { value: new THREE.Color("#6ab3f0") }, c3: { value: new THREE.Color("#3d8ee8") },
      c4: { value: new THREE.Color("#2674dd") },
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 c0, c1, c2, c3, c4;
      uniform sampler2D plate;
      uniform float loaded, chapter;
      void main() {
        vec3 dir = normalize(ray);
        float y = dir.y;
        vec3 sky = mix(c0, c1, smoothstep(0., .07, y));
        sky = mix(sky, c2, smoothstep(.07, .22, y));
        sky = mix(sky, c3, smoothstep(.22, .48, y));
        sky = mix(sky, c4, smoothstep(.48, .88, y));
        float lon = atan(dir.x, -dir.z);
        float u = 1. - abs(fract(.25 + lon / 3.141593) * 2. - 1.);
        float v = .51 + asin(clamp(y, -1., 1.)) * .98;
        vec2 panel = vec2(mod(chapter - 1., 2.), 1. - step(2.5, chapter));
        vec2 uv = .5 * (panel + clamp(vec2(u,v), vec2(.006,.012), vec2(.994,.988)));
        vec3 art = texture2D(plate, uv).rgb;
        float amount = smoothstep(-.08,.12,v) * (1. - smoothstep(.9,1.06,v));
        gl_FragColor = vec4(mix(sky, art, loaded * amount), 1.);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  material.addEventListener("dispose", () => plate.dispose());
  return material;
}

type Motif = "flower" | "clock" | "sun" | "rift";

// Rings are painted in local space, so the design stays attached to its surface
// as the player looks up, goes upside down or moves around an arena.
export function inlay(root: THREE.Object3D, motif: Motif, size: number,
  x: number, y: number, z: number, tint: string, opacity = .85) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d")!;
  pen.translate(256, 256);
  pen.strokeStyle = pen.fillStyle = tint;
  pen.shadowColor = tint;
  pen.shadowBlur = motif === "flower" ? 14 : 5;
  pen.lineWidth = motif === "flower" ? 5 : 2;
  const ring = (r: number) => {
    pen.beginPath(); pen.arc(0,0,r,0,Math.PI * 2); pen.stroke();
  };
  ring(238); ring(224);
  const count = motif === "clock" ? 60 : motif === "flower" ? 8 : 24;
  for (let i = 0; i < count; i++) {
    pen.rotate(Math.PI * 2 / count);
    if (motif === "clock") {
      pen.fillRect(-1.5, -222, 3, i % 5 === 0 ? 35 : 12);
      if (i % 5 === 0) {
        pen.fillRect(-7, -202, 14, 4);
        pen.beginPath(); pen.arc(0,-173,5,0,Math.PI*2); pen.fill();
      }
    } else {
      const point = motif === "flower" ? (i % 2 ? 98 : 27) : i % 3 ? 180 : 122;
      const w = motif === "flower" ? 35 : 14;
      pen.beginPath(); pen.moveTo(0, -213); pen.lineTo(w, -174);
      pen.lineTo(0, -point); pen.lineTo(-w, -174); pen.closePath(); pen.stroke();
      if (motif === "rift" && i % 3 === 0) {
        pen.beginPath(); pen.moveTo(-8,-95); pen.lineTo(0,-115);
        pen.lineTo(8,-95); pen.lineTo(0,-62); pen.fill();
      }
    }
  }
  ring(motif === "flower" ? 18 : 136);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({
    map, transparent: true, opacity, depthWrite: false, toneMapped: false,
  }));
  mesh.position.set(x, y, z);
  mesh.rotation.x = motif === "flower" ? Math.PI / 2 : -Math.PI / 2;
  root.add(mesh);
  return mesh;
}

export function flowerTrail(root: THREE.Group) {
  const petals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: "#9affff", toneMapped: false }), 17);
  const pose = new THREE.Object3D();
  // The entire ribbon fits in a small, fixed volume above the flower.
  petals.frustumCulled = false;
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(petals);
  return (time: number, inverted: boolean) => {
    petals.visible = !inverted;
    if (inverted) return;
    for (let i = 0; i < petals.count; i++) {
      const t = (i / petals.count + time * .27) % 1;
      const angle = t * Math.PI * 2.6 + time * .55;
      pose.position.set(-2.6 + 1.2 * t + Math.sin(angle) * .54, 1.12 + t * 4.97, 4 - .4 * t + Math.cos(angle) * .42);
      pose.rotation.set(.55 * Math.cos(angle), time + i, -.42 * Math.sin(angle));
      pose.scale.set(.07, .16, .055).multiplyScalar(.35 + Math.sin(t * Math.PI));
      pose.updateMatrix();
      petals.setMatrixAt(i, pose.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };
}

// Warm bulbs and ribbons across the market road, batched by material on load.
export function marketFlags(root: THREE.Object3D) {
  const flags = ["#fc735a", "#18b5b8", "#ffcb54", "#faf1ce"].map(color =>
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const line = new THREE.MeshBasicMaterial({ color: "#553c36" });
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute("position", new THREE.Float32BufferAttribute([-.36,0,0, .36,0,0, 0,-.66,0],3));
  triangle.computeVertexNormals();
  const post = new THREE.CylinderGeometry(.076,.094,5.7,7);
  const bulb = new THREE.SphereGeometry(.15,8,6);
  const light = new THREE.MeshBasicMaterial({ color: "#fff3ad" });
  for (const z of [24, 13, 3, -8, -20]) {
    for (const x of [-6.1,6.1]) {
      const pole = new THREE.Mesh(post,line);
      pole.position.set(x,2.8,z); root.add(pole);
      const tip = new THREE.Mesh(bulb,light);
      tip.position.set(x,5.68,z); root.add(tip);
    }
    const arc = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-6.1,5.5,z),
      new THREE.Vector3(0,2.8,z), new THREE.Vector3(6.1,5.5,z));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(arc,16,.025,4,false),line));
    for (let i=1; i<15; i++) {
      const banner = new THREE.Mesh(triangle,flags[i%4]);
      arc.getPoint(i/15,banner.position);
      banner.rotation.z = (i/15-.5)*.8;
      root.add(banner);
    }
  }
}
