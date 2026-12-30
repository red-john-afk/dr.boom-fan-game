// 3d-shooter/src/game/postfx.js
// Post pipeline for Doom's Campaign 3D (no addons, Three.js r188):
//   1. Sun shadow map: hero + enemy rigs (layer 3) rendered from a fitted ortho light
//      camera into a 2048² RGBA-packed depth map.
//   2. Scene pass: game draws world + friend/foe rim passes into an HDR target that
//      keeps stencil (rim pass) and a depth-stencil texture (world-position rebuild).
//   3. Bloom: half-res bright pass + separable gaussian blur (two iterations).
//   4. Composite: FXAA, screen-space shadow lookup, ACES filmic tone map, grade,
//      vignette, grain and a chromatic pulse on hits.
// The source shaders already write sRGB-encoded colour, so every pass linearises
// before doing light math and encodes back once, in the composite.

import * as THREE from 'three';

export const SHADOW_LAYER = 3;

const QUAD_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BRIGHT_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
void main() {
  // 4-tap box downsample in linear light, then soft-threshold on peak channel.
  vec3 c = toLin(texture2D(tScene, vUv + uTexel * vec2(-0.5, -0.5)).rgb);
  c += toLin(texture2D(tScene, vUv + uTexel * vec2(0.5, -0.5)).rgb);
  c += toLin(texture2D(tScene, vUv + uTexel * vec2(-0.5, 0.5)).rgb);
  c += toLin(texture2D(tScene, vUv + uTexel * vec2(0.5, 0.5)).rgb);
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float w = smoothstep(uThreshold, uThreshold + uKnee, br);
  gl_FragColor = vec4(c * w, 1.0);
}`;

const BLUR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tInput;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb * 0.227027;
  c += (texture2D(tInput, vUv + uDir * 1.3846).rgb + texture2D(tInput, vUv - uDir * 1.3846).rgb) * 0.3162162;
  c += (texture2D(tInput, vUv + uDir * 3.2308).rgb + texture2D(tInput, vUv - uDir * 3.2308).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const COMPOSITE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform sampler2D tShadow;
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform mat4 uLightVP;
uniform vec2 uRes;
uniform float uExposure;
uniform float uBloom;
uniform float uGrain;
uniform float uVignette;
uniform float uShadowStr;
uniform float uShadowTexel;
uniform float uSat;
uniform float uContrast;
uniform float uLift;
uniform float uHit;
uniform float uTime;
uniform vec3 uShadowTint;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 srgbToLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
vec3 linToSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
// Three.js RGBADepthPacking unpack (must run on nearest-filtered samples).
float unpackDepth(vec4 v) {
  vec4 f = vec4(1.0 / (256.0 * 256.0 * 256.0), 1.0 / (256.0 * 256.0), 1.0 / 256.0, 1.0) * (255.0 / 256.0);
  return dot(v, f);
}
// Compact FXAA (luma edge direction, 5-tap local average).
vec3 fxaa(sampler2D tex, vec2 uv, vec2 rcp, vec3 rgbM, float lM) {
  float lNW = luma(texture2D(tex, uv + vec2(-1.0, -1.0) * rcp).rgb);
  float lNE = luma(texture2D(tex, uv + vec2( 1.0, -1.0) * rcp).rgb);
  float lSW = luma(texture2D(tex, uv + vec2(-1.0,  1.0) * rcp).rgb);
  float lSE = luma(texture2D(tex, uv + vec2( 1.0,  1.0) * rcp).rgb);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * rcp * 1.4;
  vec3 rgbA = 0.5 * (texture2D(tex, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tex, uv + dir * -0.5).rgb + texture2D(tex, uv + dir * 0.5).rgb);
  float lB = luma(rgbB);
  return (lB < lMin || lB > lMax) ? rgbA : rgbB;
}
float sampleShadow(vec3 wp) {
  vec4 sc = uLightVP * vec4(wp, 1.0);
  if (sc.w <= 0.0) return 1.0;
  vec3 s = sc.xyz / sc.w * 0.5 + 0.5;
  if (s.z >= 1.0 || s.z <= 0.0) return 1.0;
  float border = min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y));
  if (border <= 0.0) return 1.0;
  float bias = 0.0014;
  vec2 t = vec2(uShadowTexel);
  float lit = 0.0;
  lit += step(s.z - bias, unpackDepth(texture2D(tShadow, s.xy + vec2(-1.0, -1.0) * t)));
  lit += step(s.z - bias, unpackDepth(texture2D(tShadow, s.xy + vec2( 1.0, -1.0) * t)));
  lit += step(s.z - bias, unpackDepth(texture2D(tShadow, s.xy + vec2(-1.0,  1.0) * t)));
  lit += step(s.z - bias, unpackDepth(texture2D(tShadow, s.xy + vec2( 1.0,  1.0) * t)));
  lit *= 0.25;
  return mix(1.0, lit, smoothstep(0.0, 0.04, border));
}
void main() {
  vec2 rcp = 1.0 / uRes;
  vec2 cuv = vUv - 0.5;
  float rawD = texture2D(tDepth, vUv).x;

  vec3 rgbM = texture2D(tScene, vUv).rgb;
  vec3 col = fxaa(tScene, vUv, rcp, rgbM, luma(rgbM));

  // Hit chroma: split R/B along the radial axis. Cheap, readable, zero at rest.
  if (uHit > 0.001) {
    float amt = uHit * 0.009;
    vec3 ca = vec3(
      texture2D(tScene, vUv + cuv * amt).r,
      col.g,
      texture2D(tScene, vUv - cuv * amt).b
    );
    col = mix(col, ca, clamp(uHit, 0.0, 1.0));
  }

  // Sun shadow from the packed depth map, looked up by reconstructed world position.
  float sh = 1.0;
  if (rawD < 0.99999) {
    vec4 ndc = vec4(vUv * 2.0 - 1.0, rawD * 2.0 - 1.0, 1.0);
    vec4 vp = uProjInv * ndc;
    vp /= vp.w;
    vec3 wp = (uCamWorld * vp).xyz;
    sh = sampleShadow(wp);
  }

  vec3 lin = srgbToLin(col);
  lin *= mix(vec3(1.0), uShadowTint, (1.0 - sh) * uShadowStr);
  lin += texture2D(tBloom, vUv).rgb * uBloom;
  lin *= uExposure;
  lin = aces(lin);

  // Grade: saturation, contrast around mid grey, lifted cool blacks.
  float l = luma(lin);
  lin = mix(vec3(l), lin, uSat);
  lin = (lin - 0.5) * uContrast + 0.5;
  lin = max(lin, vec3(0.0));

  float vig = clamp(1.0 - dot(cuv, cuv) * uVignette, 0.0, 1.0);
  lin *= vig;

  vec3 outc = linToSrgb(lin);
  // Display-space toe lift: ACES crushes near-black, lifted cool blacks keep comic shadows readable.
  outc = outc * (1.0 - uLift) + uLift * vec3(0.42, 0.50, 0.72);
  float g = fract(sin(dot(vUv * uRes + uTime * 37.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  outc += g * uGrain;
  gl_FragColor = vec4(outc, 1.0);
}`;

const _tmpColor = new THREE.Color();
const _center = new THREE.Vector3(0, 1, 0);
const _sunDir = new THREE.Vector3();

export function createPostFX(renderer, opts = {}) {
  const shadowSize = opts.shadowSize || 2048;
  const params = {
    enabled: true,
    bloom: 0.6,
    threshold: 0.7,
    knee: 0.5,
    exposure: 1.08,
    saturation: 1.04,
    contrast: 1.01,
    lift: 0.05,
    vignette: 0.6,
    grain: 0.014,
    shadowStrength: 0.75,
  };
  const shadowTint = new THREE.Color(0.44, 0.50, 0.72);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(quadGeo, null);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const rtOpts = {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  };
  const sceneRT = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: true, stencilBuffer: true });
  sceneRT.depthTexture = makeDepthStencilTexture(2, 2);
  const bloomA = new THREE.WebGLRenderTarget(2, 2, rtOpts);
  const bloomB = new THREE.WebGLRenderTarget(2, 2, rtOpts);
  const shadowRT = new THREE.WebGLRenderTarget(shadowSize, shadowSize, {
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, uTexel: { value: new THREE.Vector2() },
      uThreshold: { value: params.threshold }, uKnee: { value: params.knee },
    },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
  });
  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT, fragmentShader: COMPOSITE_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null }, tShadow: { value: null },
      uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
      uLightVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(1, 1) },
      uExposure: { value: params.exposure }, uBloom: { value: params.bloom }, uGrain: { value: params.grain },
      uVignette: { value: params.vignette }, uShadowStr: { value: params.shadowStrength },
      uShadowTexel: { value: 1.5 / shadowSize }, uSat: { value: params.saturation },
      uContrast: { value: params.contrast }, uLift: { value: params.lift }, uHit: { value: 0 },
      uTime: { value: 0 }, uShadowTint: { value: shadowTint },
    },
  });

  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const shadowCam = new THREE.OrthographicCamera(-20, 20, 15, -15, 1, 80);
  shadowCam.layers.set(SHADOW_LAYER);

  const clearColor = new THREE.Color(0x06080d);
  const focus = { halfX: 20, halfY: 15, range: 36 };
  const sun = [0.45, 0.8, 0.5];
  let width = 2, height = 2;
  let hitPulse = 0;

  function makeDepthStencilTexture(w, h) {
    return new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type, undefined, undefined, undefined,
      THREE.NearestFilter, THREE.NearestFilter, undefined, THREE.DepthStencilFormat);
  }

  function configureLight() {
    _sunDir.set(sun[0], sun[1], sun[2]);
    if (_sunDir.lengthSq() < 1e-6) _sunDir.set(0.4, 0.8, 0.5);
    _sunDir.normalize();
    shadowCam.left = -focus.halfX;
    shadowCam.right = focus.halfX;
    shadowCam.top = focus.halfY;
    shadowCam.bottom = -focus.halfY;
    shadowCam.near = 1;
    shadowCam.far = focus.range * 2;
    shadowCam.position.copy(_center).addScaledVector(_sunDir, focus.range);
    shadowCam.up.set(0, 1, 0);
    if (Math.abs(_sunDir.y) > 0.97) shadowCam.up.set(0, 0, 1);
    shadowCam.lookAt(_center);
    shadowCam.updateMatrixWorld(true);
    shadowCam.updateProjectionMatrix();
    compositeMat.uniforms.uLightVP.value.multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse);
  }
  configureLight();

  function setSize(w, h, dpr) {
    const pw = Math.max(2, Math.floor(w * dpr));
    const ph = Math.max(2, Math.floor(h * dpr));
    if (pw === width && ph === height) return;
    width = pw; height = ph;
    sceneRT.setSize(pw, ph);
    // Render-target size changes do not resize an attached depth texture; rebuild it.
    if (sceneRT.depthTexture) sceneRT.depthTexture.dispose();
    sceneRT.depthTexture = makeDepthStencilTexture(pw, ph);
    const bw = Math.max(2, Math.floor(pw * 0.5)), bh = Math.max(2, Math.floor(ph * 0.5));
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    compositeMat.uniforms.uRes.value.set(pw, ph);
  }

  function blurPass(src, dst, dx, dy) {
    quad.material = blurMat;
    blurMat.uniforms.tInput.value = src.texture;
    blurMat.uniforms.uDir.value.set(dx / dst.width, dy / dst.height);
    renderer.setRenderTarget(dst);
    renderer.render(quadScene, quadCam);
  }

  /**
   * render(scene, camera, drawHook, casters)
   * drawHook() must draw the world (+ rim) passes into whatever target is bound.
   * casters: array of Object3D roots that carry SHADOW_LAYER meshes (non-empty enables the shadow pass).
   */
  function render(scene, camera, drawHook, casters, opts2 = {}) {
    if (!params.enabled) {
      renderer.setRenderTarget(null);
      drawHook();
      return;
    }
    // --- 1) sun shadow map (casters only) ---
    if (casters && casters.length) {
      renderer.getClearColor(_tmpColor);
      const prevAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(shadowRT);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear(true, true, true);
      scene.overrideMaterial = depthMat;
      renderer.render(scene, shadowCam);
      scene.overrideMaterial = null;
      renderer.setClearColor(_tmpColor, prevAlpha);
    }

    // --- 2) main scene + rim ---
    renderer.setRenderTarget(sceneRT);
    renderer.setClearColor(clearColor, 1);
    renderer.clear(true, true, true);
    drawHook();

    // --- 3) bloom: bright half-res + two separable blur iterations ---
    quad.material = brightMat;
    brightMat.uniforms.tScene.value = sceneRT.texture;
    brightMat.uniforms.uTexel.value.set(1 / width, 1 / height);
    brightMat.uniforms.uThreshold.value = params.threshold;
    brightMat.uniforms.uKnee.value = params.knee;
    renderer.setRenderTarget(bloomA);
    renderer.render(quadScene, quadCam);
    blurPass(bloomA, bloomB, 1, 0);
    blurPass(bloomB, bloomA, 0, 1);
    blurPass(bloomA, bloomB, 2.2, 0);
    blurPass(bloomB, bloomA, 0, 2.2);

    // --- 4) composite to the canvas ---
    const cu = compositeMat.uniforms;
    cu.tScene.value = sceneRT.texture;
    cu.tBloom.value = bloomA.texture;
    cu.tDepth.value = sceneRT.depthTexture;
    cu.tShadow.value = shadowRT.texture;
    cu.uProjInv.value.copy(camera.projectionMatrixInverse);
    cu.uCamWorld.value.copy(camera.matrixWorld);
    cu.uExposure.value = params.exposure;
    cu.uBloom.value = params.bloom;
    cu.uGrain.value = params.grain;
    cu.uVignette.value = params.vignette;
    cu.uShadowStr.value = params.shadowStrength;
    cu.uSat.value = params.saturation;
    cu.uContrast.value = params.contrast;
    cu.uLift.value = params.lift;
    cu.uHit.value = hitPulse;
    cu.uTime.value = opts2.time || 0;
    quad.material = compositeMat;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);
  }

  return {
    params,
    shadowCam,
    shadowSize,
    setSize,
    render,
    setClearColor(hex) { clearColor.set(hex); },
    setSun(dirArr) { if (dirArr) { sun[0] = dirArr[0]; sun[1] = dirArr[1]; sun[2] = dirArr[2]; configureLight(); } },
    setFocus(centerX, centerZ, halfX, halfY, range = 36) {
      _center.set(centerX, 1, centerZ);
      focus.halfX = halfX; focus.halfY = halfY; focus.range = range;
      configureLight();
    },
    setHit(v) { hitPulse = Math.max(0, Math.min(1.5, v)); },
    /** QA helper: set any tuning param live (see `params`). */
    setParam(key, value) { if (key in params) params[key] = value; },
    get info() { return { width, height, shadowSize, bloom: [bloomA.width, bloomA.height] }; },
    dispose() {
      for (const rt of [sceneRT, bloomA, bloomB, shadowRT]) {
        if (rt.depthTexture) rt.depthTexture.dispose();
        rt.dispose();
      }
      for (const m of [brightMat, blurMat, compositeMat, depthMat]) m.dispose();
      quadGeo.dispose();
    },
  };
}
