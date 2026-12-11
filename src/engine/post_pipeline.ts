/**
 * Native Three.js Reference Post-Processing Pipeline (`src/engine/post_pipeline.ts`).
 * Executes the exact reference visual order without extra dependencies:
 *   1. World-only Normal + Depth Pre-Pass (skips NOINK characters, sky, clouds, FX)
 *   2. Main HDR Scene Pass
 *   3. World-Only InkPass (silhouette + crease edge detection, character occlusion check, fog-faded far ink)
 *   4. Selective HDR Bloom (luminance > 1.05 only: emissives glow, white faces never wash out)
 *   5. Optional Thin-Lens Bokeh DOF (high GPU tier) + ACES Filmic ToneMapping + Stylized Color Grade + Vignette
 */
import * as THREE from "three";
import { STYLE_UNIFORMS, type QualityTier, type StylePreset } from "./style_core";

export interface PostRenderParams {
  preset: StylePreset;
  focusDist: number;
  /** 0 = off, 1 = full preset DOF blur (stronger during Story shots, subtle in gameplay) */
  dofScale: number;
}

const FULLSCREEN_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// ---- Pass 1: World-only InkPass (Normal creases + Depth silhouettes, NOINK occlusion, fog fade) ----
const INK_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tSceneDepth;
uniform sampler2D tWorldNormal;
uniform sampler2D tWorldDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform vec3 uInkColor;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uInkStrength;
uniform float uLineWidth;

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
}

void main() {
  vec4 base = texture2D(tColor, vUv);
  float rawWorldD = texture2D(tWorldDepth, vUv).r;
  float rawSceneD = texture2D(tSceneDepth, vUv).r;

  // If this pixel is sky or occluded by a NOINK foreground object (2D character / FX), skip ink!
  float worldLin = linearDepth(rawWorldD);
  float sceneLin = linearDepth(rawSceneD);
  if (rawWorldD >= 0.9995 || sceneLin < worldLin - 0.14) {
    gl_FragColor = base;
    return;
  }

  vec2 off = uTexel * uLineWidth;
  // 4-corner Roberts cross + cardinal samples for crisp constant-width architectural ink lines
  float dTL = linearDepth(texture2D(tWorldDepth, vUv + vec2(-off.x,  off.y)).r);
  float dTR = linearDepth(texture2D(tWorldDepth, vUv + vec2( off.x,  off.y)).r);
  float dBL = linearDepth(texture2D(tWorldDepth, vUv + vec2(-off.x, -off.y)).r);
  float dBR = linearDepth(texture2D(tWorldDepth, vUv + vec2( off.x, -off.y)).r);

  // Check if any neighbor is occluded by a foreground NOINK character so we never bleed ink across hero silhouette
  float sTL = linearDepth(texture2D(tSceneDepth, vUv + vec2(-off.x,  off.y)).r);
  float sTR = linearDepth(texture2D(tSceneDepth, vUv + vec2( off.x,  off.y)).r);
  float sBL = linearDepth(texture2D(tSceneDepth, vUv + vec2(-off.x, -off.y)).r);
  float sBR = linearDepth(texture2D(tSceneDepth, vUv + vec2( off.x, -off.y)).r);
  float charMask =
    step(dTL - 0.14, sTL) * step(dTR - 0.14, sTR) *
    step(dBL - 0.14, sBL) * step(dBR - 0.14, sBR);

  // Depth silhouette edge (normalized by distance so thickness & sensitivity stay uniform)
  float dDiag1 = abs(dTL - dBR);
  float dDiag2 = abs(dTR - dBL);
  float dEdge = max(dDiag1, dDiag2) / max(1.2, worldLin * 0.11);
  float sil = smoothstep(0.42, 1.05, dEdge);

  // Normal crease edge (thinner ~0.65x weight on interior corners, steps, roof ridges, planks)
  vec3 nTL = texture2D(tWorldNormal, vUv + vec2(-off.x * 0.72,  off.y * 0.72)).rgb * 2.0 - 1.0;
  vec3 nTR = texture2D(tWorldNormal, vUv + vec2( off.x * 0.72,  off.y * 0.72)).rgb * 2.0 - 1.0;
  vec3 nBL = texture2D(tWorldNormal, vUv + vec2(-off.x * 0.72, -off.y * 0.72)).rgb * 2.0 - 1.0;
  vec3 nBR = texture2D(tWorldNormal, vUv + vec2( off.x * 0.72, -off.y * 0.72)).rgb * 2.0 - 1.0;
  float nEdge = max(length(nTL - nBR), length(nTR - nBL));
  float crease = smoothstep(0.46, 1.08, nEdge) * 0.66;

  // Fade far ink smoothly into fog so distant hills & cliffs soften atmospherically
  float distFade = 1.0 - smoothstep(uFogNear * 0.7, uFogFar * 0.85, worldLin);
  float inkAmt = clamp(max(sil, crease), 0.0, 1.0) * uInkStrength * charMask * (0.25 + 0.75 * distFade);
  vec3 farInkCol = mix(uFogColor * 0.55, uInkColor, distFade);

  vec3 outCol = mix(base.rgb, farInkCol, inkAmt);
  gl_FragColor = vec4(outCol, base.a);
}
`;

// ---- Pass 2: Selective HDR Bloom Extract (threshold > 1.05 so white faces NEVER bloom) ----
const BLOOM_EXTRACT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform float uThreshold;

void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.25;
  float soft = clamp((lum - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  soft = soft * soft * knee;
  float contrib = max(lum - uThreshold, soft) / max(lum, 0.0001);
  gl_FragColor = vec4(max(c * contrib, 0.0), 1.0);
}
`;

// ---- Pass 3: Separable 9-tap Gaussian Blur for Bloom ----
const BLUR_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uDir;

void main() {
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
  sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}
`;

// ---- Pass 4: Final Composite (Optional Thin-Lens DOF + Bloom + Filmic ToneMap + Stylized Grade) ----
const COMPOSITE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uDofStrength;
uniform float uBloomStrength;
uniform vec3 uShadowLift;
uniform vec3 uGain;
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
}

vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 col = texture2D(tColor, vUv).rgb;

  // Thin-Lens Bokeh DOF (active on high tier when uDofStrength > 0.01)
  if (uDofStrength > 0.01) {
    float centerD = linearDepth(texture2D(tDepth, vUv).r);
    // Gentle focus band around subject so hero & immediate platform stay razor sharp
    float distErr = abs(centerD - uFocusDist) / max(4.5, uFocusDist * 0.85);
    float coc = smoothstep(0.28, 1.45, distErr) * uDofStrength;
    if (coc > 0.02) {
      float radius = coc * 4.2;
      vec3 acc = col;
      float totalW = 1.0;
      // 8-tap golden-angle bokeh disk
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 2.39996323;
        float rad = sqrt((float(i) + 0.5) / 8.0) * radius;
        vec2 suv = vUv + vec2(cos(ang), sin(ang)) * uTexel * rad;
        float sd = linearDepth(texture2D(tDepth, suv).r);
        // Prevent crisp foreground from bleeding heavily onto blurred background
        float w = (sd + 0.6 >= centerD) ? 1.0 : 0.35;
        acc += texture2D(tColor, suv).rgb * w;
        totalW += w;
      }
      col = acc / totalW;
    }
  }

  // Selective HDR Bloom addition (only emissives > 1.05)
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  col += bloom * uBloomStrength;

  // ACES Filmic ToneMapping + sRGB conversion
  col = acesFilmic(col * 1.04);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));

  // Stylized GradePass (lifted warm/violet shadow floor, clean gain, punchy mid/high saturation)
  col = col * uGain + uShadowLift * (1.0 - col);
  col = (col - 0.5) * uContrast + 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);

  // Subtle framing vignette (never heavy dark borders)
  vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
  float vig = 1.0 - dot(centered, centered) * uVignette;
  col *= clamp(vig, 0.78, 1.0);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class StylePostPipeline {
  private renderer: THREE.WebGLRenderer;
  private tier: QualityTier;
  private postScale = 1.0;
  private cssWidth = 1;
  private cssHeight = 1;
  private width = 1;
  private height = 1;
  private rtType: THREE.TextureDataType = THREE.UnsignedByteType;
  private hasTargets = false;

  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private worldNormalRT: THREE.WebGLRenderTarget | null = null;
  private inkedRT: THREE.WebGLRenderTarget | null = null;
  private bloomRT1: THREE.WebGLRenderTarget | null = null;
  private bloomRT2: THREE.WebGLRenderTarget | null = null;

  private normalOverrideMat: THREE.MeshNormalMaterial | null = null;
  private quadScene: THREE.Scene | null = null;
  private quadCam: THREE.OrthographicCamera | null = null;
  private quadMesh: THREE.Mesh | null = null;

  private inkMat: THREE.ShaderMaterial | null = null;
  private bloomExtractMat: THREE.ShaderMaterial | null = null;
  private blurMat: THREE.ShaderMaterial | null = null;
  private compositeMat: THREE.ShaderMaterial | null = null;

  private hiddenNoInk: THREE.Object3D[] = [];
  private tempClearColor = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number, tier: QualityTier, postScale = 1.0) {
    this.renderer = renderer;
    this.tier = tier;
    this.postScale = postScale;
    this.cssWidth = Math.max(2, Math.floor(width));
    this.cssHeight = Math.max(2, Math.floor(height));

    if (!this.isDirectTier(tier)) {
      this.allocateTargets();
    }
  }

  private isDirectTier(tier: QualityTier): boolean {
    return tier === "mobile_fast" || tier === "software";
  }

  private computeTargetDims(): { pw: number; ph: number } {
    const dpr = this.renderer.getPixelRatio();
    const scale = this.tier === "medium" ? Math.min(1, this.postScale) : 1;
    return {
      pw: Math.max(2, Math.floor(this.cssWidth * dpr * scale)),
      ph: Math.max(2, Math.floor(this.cssHeight * dpr * scale)),
    };
  }

  private allocateTargets(): void {
    this.disposeTargets();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const hasHalfFloat =
      isWebGL2 &&
      (this.renderer.extensions.has("EXT_color_buffer_float") ||
        this.renderer.extensions.has("EXT_color_buffer_half_float"));
    // Use HalfFloatType ONLY on high tier; medium uses UnsignedByteType (50% less GPU memory & bandwidth!)
    this.rtType = hasHalfFloat && this.tier === "high" ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const { pw, ph } = this.computeTargetDims();
    this.width = pw;
    this.height = ph;

    const makeDepthRT = (w: number, h: number, type: THREE.TextureDataType) => {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type,
        depthBuffer: true,
        stencilBuffer: false,
      });
      rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      return rt;
    };

    const makeColorRT = (w: number, h: number, type: THREE.TextureDataType) =>
      new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type,
        depthBuffer: false,
        stencilBuffer: false,
      });

    this.sceneRT = makeDepthRT(pw, ph, this.rtType);
    this.worldNormalRT = makeDepthRT(pw, ph, THREE.UnsignedByteType);
    this.inkedRT = makeColorRT(pw, ph, this.rtType);

    const bw = Math.max(2, Math.floor(pw / 2));
    const bh = Math.max(2, Math.floor(ph / 2));
    this.bloomRT1 = makeColorRT(bw, bh, this.rtType);
    this.bloomRT2 = makeColorRT(bw, bh, this.rtType);

    this.normalOverrideMat = new THREE.MeshNormalMaterial({ side: THREE.FrontSide });

    this.inkMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: INK_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.sceneRT.texture },
        tSceneDepth: { value: this.sceneRT.depthTexture },
        tWorldNormal: { value: this.worldNormalRT.texture },
        tWorldDepth: { value: this.worldNormalRT.depthTexture },
        uTexel: { value: new THREE.Vector2(1 / pw, 1 / ph) },
        uNear: { value: 0.2 },
        uFar: { value: 400 },
        uInkColor: { value: new THREE.Color("#0e0c14") },
        uFogColor: { value: new THREE.Color("#cce6f7") },
        uFogNear: { value: 26 },
        uFogFar: { value: 170 },
        uInkStrength: { value: 0.88 },
        uLineWidth: { value: 1.35 },
      },
    });

    this.bloomExtractMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.inkedRT.texture },
        uThreshold: { value: this.rtType === THREE.HalfFloatType ? 1.05 : 0.86 },
      },
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: this.bloomRT1.texture },
        uDir: { value: new THREE.Vector2(1 / bw, 0) },
      },
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.inkedRT.texture },
        tBloom: { value: this.bloomRT1.texture },
        tDepth: { value: this.sceneRT.depthTexture },
        uTexel: { value: new THREE.Vector2(1 / pw, 1 / ph) },
        uNear: { value: 0.2 },
        uFar: { value: 400 },
        uFocusDist: { value: 6.5 },
        uDofStrength: { value: 0 },
        uBloomStrength: { value: 0.42 },
        uShadowLift: { value: new THREE.Vector3(0.014, 0.012, 0.022) },
        uGain: { value: new THREE.Vector3(1.03, 1.01, 0.99) },
        uSaturation: { value: 1.14 },
        uContrast: { value: 1.04 },
        uVignette: { value: 0.14 },
      },
    });

    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadScene = new THREE.Scene();
    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
    this.hasTargets = true;
  }

  private disposeTargets(): void {
    this.sceneRT?.dispose();
    this.worldNormalRT?.dispose();
    this.inkedRT?.dispose();
    this.bloomRT1?.dispose();
    this.bloomRT2?.dispose();
    this.normalOverrideMat?.dispose();
    this.inkMat?.dispose();
    this.bloomExtractMat?.dispose();
    this.blurMat?.dispose();
    this.compositeMat?.dispose();
    if (this.quadMesh) {
      (this.quadMesh.geometry as THREE.BufferGeometry).dispose();
    }
    this.sceneRT = null;
    this.worldNormalRT = null;
    this.inkedRT = null;
    this.bloomRT1 = null;
    this.bloomRT2 = null;
    this.normalOverrideMat = null;
    this.inkMat = null;
    this.bloomExtractMat = null;
    this.blurMat = null;
    this.compositeMat = null;
    this.quadScene = null;
    this.quadCam = null;
    this.quadMesh = null;
    this.hasTargets = false;
  }

  /** Switch post-processing tier live (immediately freeing all 5 offscreen GPU targets when entering mobile_fast/software). */
  setTier(nextTier: QualityTier, width: number, height: number, postScale = 1.0): void {
    const prevDirect = this.isDirectTier(this.tier);
    const nextDirect = this.isDirectTier(nextTier);
    const tierChanged = this.tier !== nextTier || this.postScale !== postScale;
    this.tier = nextTier;
    this.postScale = postScale;
    this.cssWidth = Math.max(2, Math.floor(width));
    this.cssHeight = Math.max(2, Math.floor(height));

    if (nextDirect) {
      if (this.hasTargets) this.disposeTargets();
      return;
    }

    if (prevDirect || !this.hasTargets || tierChanged) {
      this.allocateTargets();
    } else {
      this.resize(this.cssWidth, this.cssHeight);
    }
  }

  resize(width: number, height: number): void {
    this.cssWidth = Math.max(2, Math.floor(width));
    this.cssHeight = Math.max(2, Math.floor(height));
    if (!this.hasTargets || !this.sceneRT || !this.worldNormalRT || !this.inkedRT || !this.bloomRT1 || !this.bloomRT2) {
      return;
    }
    const { pw, ph } = this.computeTargetDims();
    if (pw === this.width && ph === this.height) return;
    this.width = pw;
    this.height = ph;

    this.sceneRT.setSize(pw, ph);
    this.worldNormalRT.setSize(pw, ph);
    this.inkedRT.setSize(pw, ph);

    const bw = Math.max(2, Math.floor(pw / 2));
    const bh = Math.max(2, Math.floor(ph / 2));
    this.bloomRT1.setSize(bw, bh);
    this.bloomRT2.setSize(bw, bh);

    this.inkMat?.uniforms.uTexel.value.set(1 / pw, 1 / ph);
    this.compositeMat?.uniforms.uTexel.value.set(1 / pw, 1 / ph);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, params: PostRenderParams): void {
    // ---- FAST SINGLE-PASS DIRECT PATH (Mobile Thermal-Safe & Software WebGL) ----
    // Zero offscreen render targets, zero 2nd scene draw, zero 14-tap ink pass, zero bloom passes!
    if (this.isDirectTier(this.tier) || !this.hasTargets) {
      STYLE_UNIFORMS.uDirectOutput.value = 1.0;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    STYLE_UNIFORMS.uDirectOutput.value = 0.0;
    const { preset, focusDist, dofScale } = params;
    const prevToneMapping = this.renderer.toneMapping;
    const prevAutoClear = this.renderer.autoClear;
    const prevOverride = scene.overrideMaterial;
    const prevBg = scene.background;

    const sceneRT = this.sceneRT!;
    const worldNormalRT = this.worldNormalRT!;
    const inkedRT = this.inkedRT!;
    const bloomRT1 = this.bloomRT1!;
    const bloomRT2 = this.bloomRT2!;
    const inkMat = this.inkMat!;
    const bloomExtractMat = this.bloomExtractMat!;
    const blurMat = this.blurMat!;
    const compositeMat = this.compositeMat!;
    const quadMesh = this.quadMesh!;
    const quadScene = this.quadScene!;
    const quadCam = this.quadCam!;

    // Keep linear HDR values inside render targets; composite pass applies ACES + sRGB once
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = true;

    // 1. Render full scene into sceneRT (color + sceneDepth)
    this.renderer.setRenderTarget(sceneRT);
    this.renderer.render(scene, camera);

    // 2. Render world-only geometry normals + depth (hide NOINK objects so characters/sky/clouds aren't boxed)
    this.hiddenNoInk.length = 0;
    scene.traverse((obj) => {
      if (obj.visible && obj.userData && obj.userData.noInk === true) {
        obj.visible = false;
        this.hiddenNoInk.push(obj);
      }
    });
    scene.background = null;
    scene.overrideMaterial = this.normalOverrideMat;
    const prevClearAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this.tempClearColor);
    this.renderer.setClearColor(0x8080ff, 1);
    this.renderer.setRenderTarget(worldNormalRT);
    this.renderer.render(scene, camera);

    // Restore scene visibility & state
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
    this.renderer.setClearColor(this.tempClearColor, prevClearAlpha);
    for (let i = 0; i < this.hiddenNoInk.length; i++) {
      this.hiddenNoInk[i].visible = true;
    }
    this.hiddenNoInk.length = 0;

    // 3. World-Only InkPass -> inkedRT
    const inkU = inkMat.uniforms;
    inkU.uNear.value = camera.near;
    inkU.uFar.value = camera.far;
    (inkU.uInkColor.value as THREE.Color).set(preset.inkCol);
    (inkU.uFogColor.value as THREE.Color).set(preset.fogCol);
    inkU.uFogNear.value = preset.fogNear;
    inkU.uFogFar.value = preset.fogFar;
    inkU.uInkStrength.value = preset.inkStrength;
    const dpr = this.renderer.getPixelRatio();
    inkU.uLineWidth.value = Math.max(1.1, Math.min(2.1, 1.32 * dpr));

    quadMesh.material = inkMat;
    this.renderer.setRenderTarget(inkedRT);
    this.renderer.render(quadScene, quadCam);

    // 4. Selective HDR Bloom (extract + separable H/V blur on half-res targets; skipped on medium for extra speed if subtle)
    const doBloom = preset.bloomStrength > 0.02 && this.tier === "high";
    if (doBloom) {
      quadMesh.material = bloomExtractMat;
      this.renderer.setRenderTarget(bloomRT1);
      this.renderer.render(quadScene, quadCam);

      const bw = bloomRT1.width;
      const bh = bloomRT1.height;
      // Single clean separable H+V blur pass (halves bloom GPU fill cost with smooth glow!)
      const step = 1.45;
      blurMat.uniforms.tInput.value = bloomRT1.texture;
      blurMat.uniforms.uDir.value.set(step / bw, 0);
      quadMesh.material = blurMat;
      this.renderer.setRenderTarget(bloomRT2);
      this.renderer.render(quadScene, quadCam);

      blurMat.uniforms.tInput.value = bloomRT2.texture;
      blurMat.uniforms.uDir.value.set(0, step / bh);
      this.renderer.setRenderTarget(bloomRT1);
      this.renderer.render(quadScene, quadCam);
    }

    // 5. Final Composite (Cinematic Bokeh DOF only when dofScale >= 0.7 + Bloom + ACES + Grade) -> Screen
    const compU = compositeMat.uniforms;
    compU.uNear.value = camera.near;
    compU.uFar.value = camera.far;
    compU.uFocusDist.value = Math.max(1.5, focusDist);
    compU.uDofStrength.value = this.tier === "high" && dofScale >= 0.7 ? preset.dofBlur * dofScale : 0.0;
    compU.uBloomStrength.value = doBloom ? preset.bloomStrength * (this.rtType === THREE.HalfFloatType ? 1.0 : 0.45) : 0.0;
    (compU.uShadowLift.value as THREE.Vector3).set(...preset.gradeShadowLift);
    (compU.uGain.value as THREE.Vector3).set(...preset.gradeGain);
    compU.uSaturation.value = preset.gradeSaturation;
    compU.uContrast.value = preset.gradeContrast;
    compU.uVignette.value = preset.gradeVignette;

    quadMesh.material = compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(quadScene, quadCam);

    this.renderer.toneMapping = prevToneMapping;
    this.renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.disposeTargets();
  }
}
