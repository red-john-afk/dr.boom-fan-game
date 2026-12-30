// 3d-shooter/src/core/textures.js
// Procedural offscreen texture generators, pre-baked once at startup and cached.
// - RGBA MAER textures: R = Metallic, G = Baked Crease AO, B = Emissive Mask, A = Roughness
// - Tileable micro-normal maps (tangent space)
// - Albedo textures (neutral / tintable, clamped so no pure #000000 or #FFFFFF)
// - Vertex-color zone masks (skin subsurface + wax underglow)

import * as THREE from 'three';
import { DIFFUSE_LUT_STOPS, SKIN_LUT_STOPS, RIM_LUT_STOPS } from './config.js';

// ---------------------------------------------------------------------------
// Small math helpers (shared by other foundation modules)
// ---------------------------------------------------------------------------
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function clamp01(v) { return clamp(v, 0, 1); }
export function sstep(e0, e1, x) { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
export function mix(a, b, t) { return a + (b - a) * t; }
export function fract(x) { return x - Math.floor(x); }
export function wrapPi(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }
export function lerpAngle(a, b, t) { return a + wrapPi(b - a) * clamp01(t); }

function hash2(x, y, seed = 0) {
  let h = Math.imul((x | 0) + 374761393, 668265263) ^ Math.imul((y | 0) + 1442695041, 2246822519) ^ Math.imul((seed | 0) + 1, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function tileNoise(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(u, v, base, octaves, seed) {
  let amp = 0.5, sum = 0, norm = 0, f = base;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u * f, v * f, f, f, seed + i * 37);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

// Tileable honeycomb (micro-hex) border field: 1 on cell borders, 0 inside cells.
function hexBorder(u, v, N, M) {
  const cx = u * N, cy = v * M;
  const col = Math.floor(cx), row = Math.floor(cy);
  let f1 = 9, f2 = 9;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr, c = col + dc;
      const ri = ((r % M) + M) % M;
      const parity = (ri & 1) ? 0.5 : 0.0;
      let dx = (c + parity) - cx;
      const dy = (r * 0.8660254) - (cy / M) * M * 0.8660254;
      // wrap horizontally in lattice units
      dx = dx % N; if (dx > N / 2) dx -= N; if (dx < -N / 2) dx += N;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
  }
  return 1.0 - sstep(0.02, 0.12, f2 - f1);
}

// ---------------------------------------------------------------------------
// Surface recipes (albedo pattern + MAER + micro-normal height fields)
// ---------------------------------------------------------------------------
const RECIPES = {
  panelSuit: {
    base: [0.62, 0.64, 0.68], metallic: 0.18, roughness: 0.42, metalVar: 0.05, roughVar: 0.08, aoDepth: 0.4,
    normStrength: 1.5, albedoContrast: 0.22,
    height(u, v) {
      const gu = 1 - sstep(0.0, 0.022, Math.abs(fract(u * 2 + 0.5) - 0.5));
      const gv = 1 - sstep(0.0, 0.022, Math.abs(fract(v * 2 + 0.5) - 0.5));
      const seam = Math.max(gu, gv);
      const micro = tileNoise(u * 64, v * 64, 64, 64, 5);
      return clamp01(0.58 + 0.20 * fbm(u, v, 6, 3, 11) - seam * 0.32 + micro * 0.08);
    },
  },
  brushedSteel: {
    base: [0.60, 0.64, 0.70], metallic: 0.94, roughness: 0.30, metalVar: 0.03, roughVar: 0.10, aoDepth: 0.25,
    normStrength: 1.35, albedoContrast: 0.16,
    height(u, v) {
      const streak = tileNoise(u * 2, v * 96, 2, 96, 3) * 0.6 + tileNoise(u * 4, v * 160, 4, 160, 9) * 0.4;
      const broad = fbm(u, v, 4, 2, 21);
      return clamp01(0.35 + streak * 0.5 + broad * 0.15);
    },
  },
  darkSteel: {
    base: [0.30, 0.33, 0.38], metallic: 0.90, roughness: 0.42, metalVar: 0.04, roughVar: 0.08, aoDepth: 0.35,
    normStrength: 1.1, albedoContrast: 0.2,
    height(u, v) {
      const streak = tileNoise(u * 2, v * 80, 2, 80, 13);
      return clamp01(0.4 + 0.32 * streak + 0.28 * fbm(u, v, 8, 3, 17));
    },
  },
  goldPlate: {
    base: [0.84, 0.62, 0.22], metallic: 1.0, roughness: 0.24, metalVar: 0.02, roughVar: 0.06, aoDepth: 0.4,
    normStrength: 1.9, albedoContrast: 0.18,
    height(u, v) {
      const band = Math.abs(fract(v * 4 + Math.sin(u * Math.PI * 2) * 0.10) - 0.5) * 2.0; // 0 center, 1 edges
      const groove = 1 - sstep(0.0, 0.16, band);
      const fine = fbm(u, v, 12, 2, 31);
      return clamp01(0.60 - groove * 0.30 + fine * 0.14 + Math.sin(band * Math.PI) * 0.08);
    },
  },
  carCoatFlake: {
    base: [0.62, 0.12, 0.13], metallic: 0.42, roughness: 0.18, metalVar: 0.12, roughVar: 0.08, aoDepth: 0.15,
    normStrength: 0.42, albedoContrast: 0.1,
    height(u, v) {
      const flake = hash2(Math.floor(u * 128), Math.floor(v * 128), 7);
      return clamp01(0.5 + (flake - 0.5) * 0.5 + fbm(u, v, 6, 2, 41) * 0.12);
    },
  },
  leatherGrain: {
    base: [0.28, 0.21, 0.16], metallic: 0.0, roughness: 0.56, metalVar: 0.0, roughVar: 0.10, aoDepth: 0.45,
    normStrength: 1.6, albedoContrast: 0.24,
    height(u, v) {
      const cells = fbm(u, v, 14, 3, 53);
      const pores = hash2(Math.floor(u * 96), Math.floor(v * 96), 59) > 0.94 ? 0.25 : 0.0;
      return clamp01(0.42 + cells * 0.48 - pores * 0.18);
    },
  },
  microHexWeave: {
    base: [0.64, 0.65, 0.67], metallic: 0.08, roughness: 0.46, metalVar: 0.03, roughVar: 0.06, aoDepth: 0.42,
    normStrength: 2.5, albedoContrast: 0.26,
    height(u, v) {
      const border = hexBorder(u, v, 14, 14);
      return clamp01(0.32 + 0.30 * border + 0.22 * fbm(u, v, 8, 2, 61));
    },
  },
  basketballDimple: {
    base: [0.60, 0.58, 0.56], metallic: 0.04, roughness: 0.62, metalVar: 0.02, roughVar: 0.07, aoDepth: 0.45,
    normStrength: 2.7, albedoContrast: 0.26,
    height(u, v) {
      const N = 18;
      const du = fract(u * N) - 0.5, dv = fract(v * N) - 0.5;
      const d = Math.sqrt(du * du + dv * dv);
      const dimple = 1 - sstep(0.06, 0.40, d);
      return clamp01(0.70 - dimple * 0.55 + fbm(u, v, 8, 2, 67) * 0.10);
    },
  },
  diamondLinen: {
    base: [0.70, 0.69, 0.67], metallic: 0.0, roughness: 0.84, metalVar: 0.0, roughVar: 0.06, aoDepth: 0.4,
    normStrength: 2.2, albedoContrast: 0.24,
    height(u, v) {
      const N = 9;
      const a = Math.sin((u + v) * Math.PI * 2 * N);
      const b = Math.cos((u - v) * Math.PI * 2 * N);
      const weave = 0.5 + 0.5 * a * b;
      const threads = tileNoise(u * 128, v * 128, 128, 128, 71) * 0.12;
      return clamp01(0.22 + weave * 0.55 + threads);
    },
  },
  ribbedKnit: {
    base: [0.62, 0.63, 0.66], metallic: 0.0, roughness: 0.78, metalVar: 0.0, roughVar: 0.06, aoDepth: 0.4,
    normStrength: 2.0, albedoContrast: 0.24,
    height(u, v) {
      const ribs = Math.cos(u * Math.PI * 2 * 26);
      const stitch = Math.sin((v * 46 + Math.sin(u * Math.PI * 2 * 26) * 0.8) * Math.PI * 2);
      const fine = tileNoise(u * 96, v * 96, 96, 96, 73) * 0.08;
      return clamp01(0.45 + ribs * 0.24 + stitch * 0.12 + fine);
    },
  },
  striatedMuscle: {
    base: [0.68, 0.60, 0.56], metallic: 0.0, roughness: 0.48, metalVar: 0.0, roughVar: 0.08, aoDepth: 0.5,
    normStrength: 2.6, albedoContrast: 0.30,
    height(u, v) {
      const N = 18;
      const wave = Math.sin(v * Math.PI * 2 * 2) * 0.9;
      const fibers = Math.pow(Math.abs(Math.sin((u * N + wave) * Math.PI)), 0.65);
      const bundle = 1 - sstep(0.80, 1.0, Math.abs(Math.sin((u * N / 4 + wave * 0.4) * Math.PI)));
      const fine = tileNoise(u * 72, v * 72, 72, 72, 79) * 0.10;
      return clamp01(0.18 + fibers * 0.42 + bundle * 0.30 + fine);
    },
  },
  matteCloth: {
    base: [0.52, 0.53, 0.56], metallic: 0.0, roughness: 0.88, metalVar: 0.0, roughVar: 0.05, aoDepth: 0.36,
    normStrength: 1.3, albedoContrast: 0.20,
    height(u, v) {
      const weave = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 44) * Math.sin(v * Math.PI * 2 * 44);
      const fold = fbm(u, v, 5, 3, 83);
      return clamp01(weave * 0.45 + fold * 0.55);
    },
  },
  goldOrnament: {
    base: [0.82, 0.64, 0.26], metallic: 1.0, roughness: 0.22, metalVar: 0.02, roughVar: 0.05, aoDepth: 0.45,
    normStrength: 2.1, albedoContrast: 0.2,
    height(u, v) {
      const radial = Math.sin(Math.sqrt((u - 0.5) ** 2 + (v - 0.5) ** 2) * 90);
      const lattice = Math.sin(u * Math.PI * 2 * 10) * Math.sin(v * Math.PI * 2 * 10);
      return clamp01(0.5 + radial * 0.22 + lattice * 0.28);
    },
  },
  // Coarse jet-black matted hair: thick strand clumps with ragged direction changes (Hulk, Prompt 4).
  coarseHair: {
    base: [0.20, 0.195, 0.185], metallic: 0.0, roughness: 0.78, metalVar: 0.0, roughVar: 0.07, aoDepth: 0.55,
    normStrength: 2.4, albedoContrast: 0.30,
    height(u, v) {
      const strand = Math.pow(Math.abs(Math.sin((u * 22 + Math.sin(v * Math.PI * 2 * 3) * 1.5) * Math.PI)), 0.55);
      const clump = fbm(u, v, 6, 3, 127);
      const frizz = tileNoise(u * 96, v * 96, 96, 96, 131) * 0.14;
      return clamp01(0.15 + strand * 0.42 + clump * 0.34 + frizz);
    },
  },
  // Doctor Doom gauntlet palm vent: MAER.B emissive mask is fully lit for the emerald arcane glow.
  arcaneEmerald: {
    base: [0.16, 0.70, 0.34], metallic: 0.18, roughness: 0.34, metalVar: 0.03, roughVar: 0.06, aoDepth: 0.3,
    normStrength: 1.8, albedoContrast: 0.2, emissive: 0.92,
    height(u, v) {
      const slot = Math.abs(fract(u * 5) - 0.5);
      const groove = 1 - sstep(0.02, 0.16, Math.abs(slot - 0.25));
      const band = Math.sin(v * Math.PI);
      const fine = fbm(u, v, 14, 2, 97);
      return clamp01(0.44 - groove * 0.30 + band * 0.22 + fine * 0.12);
    },
  },
  // Dark organic eye behind the mask cavities: near-black iris with a faint amber emissive glint.
  eyeOrganic: {
    base: [0.10, 0.075, 0.05], metallic: 0.0, roughness: 0.10, metalVar: 0.0, roughVar: 0.05, aoDepth: 0.5,
    normStrength: 1.2, albedoContrast: 0.2, emissive: 0.42,
    height(u, v) {
      const dx = u - 0.5, dy = v - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2.0;
      const iris = 1 - sstep(0.10, 0.34, r);
      const pupil = 1 - sstep(0.0, 0.16, r);
      return clamp01(0.55 - pupil * 0.40 + iris * 0.18 + fbm(u, v, 10, 2, 113) * 0.12);
    },
  },
  // Human skin: soft pores, faint crease network, low-frequency mottling (Strange, Reed, Wanda, Stark).
  skinOrganic: {
    base: [0.78, 0.58, 0.47], metallic: 0.0, roughness: 0.62, metalVar: 0.0, roughVar: 0.06, aoDepth: 0.22,
    normStrength: 1.1, albedoContrast: 0.16,
    height(u, v) {
      const pores = tileNoise(u * 72, v * 72, 72, 72, 173) * 0.35;
      const mottle = fbm(u, v, 8, 3, 149) * 0.45;
      const crease = 1 - sstep(0.0, 0.06, Math.abs(Math.sin((u * 3 + fbm(u, v, 5, 2, 157) * 0.6) * Math.PI)));
      return clamp01(0.42 + pores + mottle * 0.4 - crease * 0.10);
    },
  },
  // Anisotropic hair strands: long combed grooves running along V (Coven hair).
  anisotropicHair: {
    base: [0.36, 0.15, 0.11], metallic: 0.08, roughness: 0.46, metalVar: 0.02, roughVar: 0.05, aoDepth: 0.5,
    normStrength: 2.0, albedoContrast: 0.24,
    height(u, v) {
      const strand = Math.pow(Math.abs(Math.sin((u * 30 + Math.sin(v * Math.PI * 4) * 1.2) * Math.PI)), 0.6);
      const wave = fbm(u, v * 0.35, 6, 3, 191);
      return clamp01(0.2 + strand * 0.5 + wave * 0.3);
    },
  },
};

const SURFACE_SETS = new Map();
const TEXTURE_CACHE = new Map();

function toAlbedoByte(c) { return Math.max(10, Math.min(240, Math.round(clamp01(c) * 255))); }

function buildSurfaceSet(name) {
  const recipe = RECIPES[name];
  if (!recipe) throw new Error(`Unknown surface recipe: ${name}`);
  const size = recipe.size || 256;
  const count = size * size;
  const heights = new Float32Array(count);

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      heights[y * size + x] = recipe.height(u, v);
    }
  }

  const albedo = new Uint8Array(count * 4);
  const maer = new Uint8Array(count * 4);
  const normal = new Uint8Array(count * 4);

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    const ym = (y - 1 + size) % size, yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const i = y * size + x;
      const h = heights[i];
      const i4 = i * 4;

      // --- Albedo (sRGB bytes, clamped 10..240 so no pure black / white) ---
      const shade = 0.80 + 0.36 * h + (fbm(u, v, 4, 2, 101) - 0.5) * 0.10;
      const streak = recipe === RECIPES.brushedSteel ? (tileNoise(u * 2, v * 96, 2, 96, 3) - 0.5) * 0.12 : 0;
      for (let c = 0; c < 3; c++) {
        albedo[i4 + c] = toAlbedoByte(recipe.base[c] * (shade + streak));
      }
      albedo[i4 + 3] = 255;

      // --- MAER: R metallic, G baked crease AO, B emissive mask, A roughness ---
      const n1 = fbm(u, v, 8, 2, 131);
      const metal = clamp01(recipe.metallic + (n1 - 0.5) * recipe.metalVar * 2);
      const crease = sstep(0.30, 0.85, h);
      const ao = clamp01(0.50 + 0.50 * crease) * (1 - (1 - h) * recipe.aoDepth);
      const rough = clamp01(recipe.roughness + (n1 - 0.5) * recipe.roughVar * 2);
      maer[i4 + 0] = Math.round(metal * 255);
      maer[i4 + 1] = Math.round(clamp01(ao) * 255);
      maer[i4 + 2] = Math.round(clamp01(recipe.emissive ?? 0) * 255); // emissive mask (MAER.B)
      maer[i4 + 3] = Math.round(rough * 255);

      // --- Tangent-space micro-normal from height field ---
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * recipe.normStrength * 5.0;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * recipe.normStrength * 5.0;
      let nx = -dx, ny = -dy, nz = 1.0;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv; ny *= inv; nz *= inv;
      normal[i4 + 0] = Math.round(clamp01(nx * 0.5 + 0.5) * 255);
      normal[i4 + 1] = Math.round(clamp01(ny * 0.5 + 0.5) * 255);
      normal[i4 + 2] = Math.round(clamp01(nz * 0.5 + 0.5) * 255);
      normal[i4 + 3] = 255;
    }
  }

  const tex = (data, srgb, mips) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.generateMipmaps = mips;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  const set = {
    name,
    albedo: tex(albedo, true, true),
    maer: tex(maer, false, true),
    normal: tex(normal, false, true),
    meta: { base: recipe.base, metallic: recipe.metallic, roughness: recipe.roughness },
  };
  SURFACE_SETS.set(name, set);
  return set;
}

export function getSurfaceSet(name) {
  return SURFACE_SETS.get(name) || buildSurfaceSet(name);
}

export function surfaceNames() { return Object.keys(RECIPES); }

// ---------------------------------------------------------------------------
// LUTs (Half-Lambert diffuse falloff, skin, rim gradients)
// ---------------------------------------------------------------------------
function buildGradientLUT(stops, size = 256) {
  const data = new Uint8Array(size * 4);
  const n = stops.length - 1;
  for (let i = 0; i < size; i++) {
    const t = i / (size - 1);
    const f = t * n;
    const k = Math.min(n - 1, Math.floor(f));
    const a = f - k;
    const s0 = stops[k], s1 = stops[k + 1];
    for (let c = 0; c < 3; c++) {
      data[i * 4 + c] = Math.round(clamp01(mix(s0[c], s1[c], a)) * 255);
    }
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

let LUTS = null;
export function getLUTs() {
  if (!LUTS) {
    LUTS = {
      diffuse: buildGradientLUT(DIFFUSE_LUT_STOPS),
      skin: buildGradientLUT(SKIN_LUT_STOPS),
      rimEnemy: buildGradientLUT(RIM_LUT_STOPS.enemy),
      rimAlly: buildGradientLUT(RIM_LUT_STOPS.ally),
    };
  }
  return LUTS;
}

// ---------------------------------------------------------------------------
// Environment floor grid texture (low-saturation architectural value frame)
// ---------------------------------------------------------------------------
export function getFloorTexture() {
  const key = 'floor_grid';
  if (TEXTURE_CACHE.has(key)) return TEXTURE_CACHE.get(key);
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const i4 = (y * size + x) * 4;
      const nx = u - 0.5, ny = v - 0.5;
      const r = Math.sqrt(nx * nx + ny * ny) * 2;
      // dark slate base with soft lifted center disc under the character
      const lift = 1 - sstep(0.10, 0.62, r);
      let base = 0.115 + 0.075 * lift;
      // large grid every 1/4, fine grid every 1/16
      const gu = Math.abs(fract(u * 8 + 0.5) - 0.5), gv = Math.abs(fract(v * 8 + 0.5) - 0.5);
      const lineW = 0.006;
      const g1 = sstep(lineW, 0.0, Math.min(gu, gv));
      const fu = Math.abs(fract(u * 32 + 0.5) - 0.5), fv = Math.abs(fract(v * 32 + 0.5) - 0.5);
      const g2 = sstep(0.004, 0.0, Math.min(fu, fv)) * 0.35;
      const ring = sstep(0.006, 0.0, Math.abs(r - 0.34)) * 0.8 + sstep(0.004, 0.0, Math.abs(r - 0.20)) * 0.5;
      const grain = (hash2(x, y, 211) - 0.5) * 0.02;
      const teal = [0.20, 0.52, 0.58];
      const grey = [0.42, 0.47, 0.55];
      let cr = base + grain, cg = base * 1.06 + grain, cb = base * 1.22 + grain;
      const glow = clamp01(g1 * 0.55 + g2 * 0.25 + ring * 0.5);
      cr = mix(cr, teal[0], glow * 0.55); cg = mix(cg, teal[1], glow * 0.55); cb = mix(cb, teal[2], glow * 0.55);
      cr += grey[0] * 0.04 * lift; cg += grey[1] * 0.04 * lift; cb += grey[2] * 0.04 * lift;
      data[i4 + 0] = toAlbedoByte(cr);
      data[i4 + 1] = toAlbedoByte(cg);
      data[i4 + 2] = toAlbedoByte(cb);
      data[i4 + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  TEXTURE_CACHE.set(key, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Vertex-color zone masks (skin subsurface + soft wax underglow)
// R = skin mask, G = wax underglow weight, B = reserved shading bias
// ---------------------------------------------------------------------------
export const ZONE = Object.freeze({
  NONE: Object.freeze([0, 0, 0]),
  HARD: Object.freeze([0, 0, 0]),
  SKIN: Object.freeze([1.0, 0.35, 0.0]),
  SKIN_SOFT: Object.freeze([1.0, 0.75, 0.0]),
  CLOTH: Object.freeze([0.0, 0.0, 0.25]),
});

export function applyVertexZone(geometry, zone = ZONE.NONE) {
  const count = geometry.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3 + 0] = zone[0]; arr[i * 3 + 1] = zone[1]; arr[i * 3 + 2] = zone[2];
  }
  geometry.setAttribute('zoneColor', new THREE.BufferAttribute(arr, 3));
  return geometry;
}

// Bake everything once at startup so gameplay never generates textures mid-frame.
export function prebakeTextures() {
  const names = surfaceNames();
  for (const n of names) getSurfaceSet(n);
  getLUTs();
  getFloorTexture();
  return names.length;
}
