// 3d-shooter/src/core/ibl.js
// One shared procedural HDR panoramic studio/sky environment per lighting preset.
// Pre-baked once per preset into 4 roughness levels (sampled in shaders instead of looping dynamic lights).

import * as THREE from 'three';
import { LIGHTING_PRESETS } from './config.js';
import { clamp, clamp01, sstep } from './textures.js';

const LEVEL_WIDTHS = [512, 256, 128, 64]; // roughness 0.0, 0.33, 0.66, 1.0
const cache = new Map();

function nrm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function radiance(preset, dx, dy, dz) {
  const sky = sstep(-0.08, 0.10, dy);
  const up = clamp01(dy);
  const skyCol = [
    preset.horizon[0] + (preset.zenith[0] - preset.horizon[0]) * Math.pow(up, 0.55),
    preset.horizon[1] + (preset.zenith[1] - preset.horizon[1]) * Math.pow(up, 0.55),
    preset.horizon[2] + (preset.zenith[2] - preset.horizon[2]) * Math.pow(up, 0.55),
  ];
  const down = sstep(0.02, -0.32, dy);
  const gndCol = [
    preset.horizon[0] * 0.45 + (preset.groundCol[0] - preset.horizon[0] * 0.45) * down,
    preset.horizon[1] * 0.45 + (preset.groundCol[1] - preset.horizon[1] * 0.45) * down,
    preset.horizon[2] * 0.45 + (preset.groundCol[2] - preset.horizon[2] * 0.45) * down,
  ];
  let r = (gndCol[0] + (skyCol[0] - gndCol[0]) * sky) * preset.skyGain;
  let g = (gndCol[1] + (skyCol[1] - gndCol[1]) * sky) * preset.skyGain;
  let b = (gndCol[2] + (skyCol[2] - gndCol[2]) * sky) * preset.skyGain;

  // soft horizon band
  const band = Math.exp(-dy * dy * 26) * 0.35;
  r += preset.horizon[0] * band; g += preset.horizon[1] * band; b += preset.horizon[2] * band;

  const blob = (dirArr, colorArr, sharp, intensity) => {
    const d = nrm(dirArr);
    const c = Math.max(0, dx * d[0] + dy * d[1] + dz * d[2]);
    if (c <= 0) return;
    const p = Math.pow(c, sharp) * intensity;
    r += colorArr[0] * p; g += colorArr[1] * p; b += colorArr[2] * p;
  };
  blob(preset.sunDir, preset.sunColor, preset.sunSharp, preset.sunIntensity);
  blob(preset.fillDir, preset.fillColor, preset.fillSharp, preset.fillIntensity);
  blob(preset.rimDir, preset.rimColor, preset.rimSharp, preset.rimIntensity);

  return [r, g, b];
}

function toTexture(rgb, w, h) {
  const data = new Uint16Array(w * h * 4);
  const tf = THREE.DataUtils.toHalfFloat;
  for (let i = 0, n = w * h; i < n; i++) {
    data[i * 4 + 0] = tf(rgb[i * 3 + 0]);
    data[i * 4 + 1] = tf(rgb[i * 3 + 1]);
    data[i * 4 + 2] = tf(rgb[i * 3 + 2]);
    data[i * 4 + 3] = tf(1.0);
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function downsampleBlur(src, sw, sh) {
  const dw = Math.floor(sw / 2), dh = Math.floor(sh / 2);
  const tmp = new Float32Array(dw * dh * 3);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      for (let c = 0; c < 3; c++) {
        const a = src[((y * 2) * sw + x * 2) * 3 + c];
        const b = src[((y * 2) * sw + x * 2 + 1) * 3 + c];
        const d = src[((y * 2 + 1) * sw + x * 2) * 3 + c];
        const e = src[((y * 2 + 1) * sw + x * 2 + 1) * 3 + c];
        tmp[(y * dw + x) * 3 + c] = (a + b + d + e) * 0.25;
      }
    }
  }
  // separable 3-tap box blur (horizontal wrap, vertical clamp) applied twice
  const out = new Float32Array(dw * dh * 3);
  for (let pass = 0; pass < 2; pass++) {
    const src2 = pass === 0 ? tmp : out.slice();
    for (let y = 0; y < dh; y++) {
      const ym = Math.max(0, y - 1), yp = Math.min(dh - 1, y + 1);
      for (let x = 0; x < dw; x++) {
        const xm = (x - 1 + dw) % dw, xp = (x + 1) % dw;
        for (let c = 0; c < 3; c++) {
          const v = (src2[(y * dw + xm) * 3 + c] + src2[(y * dw + x) * 3 + c] + src2[(y * dw + xp) * 3 + c]) / 3;
          const w = (src2[(ym * dw + x) * 3 + c] + src2[(y * dw + x) * 3 + c] + src2[(yp * dw + x) * 3 + c]) / 3;
          out[(y * dw + x) * 3 + c] = (v + w) * 0.5;
        }
      }
    }
  }
  return { pixels: out, w: dw, h: dh };
}

function buildEnvironment(name) {
  const preset = LIGHTING_PRESETS[name];
  if (!preset) throw new Error(`Unknown lighting preset: ${name}`);
  let pixels = null, w = 0, h = 0;
  const levels = [];
  for (let l = 0; l < LEVEL_WIDTHS.length; l++) {
    if (l === 0) {
      w = LEVEL_WIDTHS[0]; h = w / 2;
      pixels = new Float32Array(w * h * 3);
      for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h;
        const theta = (v - 0.5) * Math.PI; // -pi/2 .. pi/2 (bottom -> top)
        const ty = Math.sin(theta), rad = Math.cos(theta);
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5) / w;
          const phi = (u - 0.5) * Math.PI * 2;
          const dir = [Math.cos(theta) * Math.cos(phi), ty, Math.cos(theta) * Math.sin(phi)];
          const rgb = radiance(preset, dir[0], dir[1], dir[2]);
          const i = (y * w + x) * 3;
          pixels[i] = rgb[0]; pixels[i + 1] = rgb[1]; pixels[i + 2] = rgb[2];
        }
      }
    } else {
      const r = downsampleBlur(pixels, w, h);
      pixels = r.pixels; w = r.w; h = r.h;
    }
    levels.push(toTexture(pixels, w, h));
  }
  const keyDir = nrm(preset.keyDir);
  const env = {
    name, preset, levels,
    keyDir,
    keyColor: preset.keyColor,
  };
  cache.set(name, env);
  return env;
}

export function getEnvironment(name) {
  return cache.get(name) || buildEnvironment(name);
}

export function prebakeEnvironments() {
  const names = Object.keys(LIGHTING_PRESETS);
  for (const n of names) getEnvironment(n);
  return names;
}
