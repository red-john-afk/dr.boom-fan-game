// 3d-shooter/src/core/shaders.js
// GLSL for the 4 isolated shader buckets (character, weapon, environment, vfx) + friend-or-foe rim pass.
// glslVersion = GLSL3 (Three.js converts classic attribute/varying/texture2D syntax).

export const GLSL_COMMON = /* glsl */`
vec3 srgbEncode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return pow(max(c, vec3(0.00001)), vec3(0.45454545));
}
`;

export const GLSL_ENV = /* glsl */`
uniform sampler2D uEnv0;
uniform sampler2D uEnv1;
uniform sampler2D uEnv2;
uniform sampler2D uEnv3;
vec2 envDirToUV(vec3 d) {
  return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
}
vec3 sampleEnv(vec3 dir, float roughness) {
  vec2 uv = envDirToUV(dir);
  float l = clamp(roughness, 0.0, 1.0) * 3.0;
  vec3 c0 = texture2D(uEnv0, uv).rgb;
  vec3 c1 = texture2D(uEnv1, uv).rgb;
  vec3 c2 = texture2D(uEnv2, uv).rgb;
  vec3 c3 = texture2D(uEnv3, uv).rgb;
  if (l < 1.0) return mix(c0, c1, l);
  if (l < 2.0) return mix(c1, c2, l - 1.0);
  return mix(c2, c3, clamp(l - 2.0, 0.0, 1.0));
}
`;

// Derivative cotangent frame so no tangent attributes are needed.
export const GLSL_NORMAL = /* glsl */`
vec3 perturbNormal(vec3 N, vec3 worldPos, vec2 uv, vec3 mapN, float scale) {
  vec3 dp1 = dFdx(worldPos);
  vec3 dp2 = dFdy(worldPos);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-10);
  vec3 n = normalize(vec3(mapN.xy * scale, mapN.z));
  vec3 outN = normalize(T * invmax * n.x + B * invmax * n.y + N * n.z);
  return dot(outN, outN) > 0.0001 ? outN : N;
}
`;

// ---------------------------------------------------------------------------
// CHARACTER bucket: Half-Lambert + Diffuse Falloff LUT + Skin LUT + wax underglow
// + MAER + panoramic HDR IBL specular. Also reused (isolated tuning + no skin) by WEAPON bucket.
// ---------------------------------------------------------------------------
export const CHARACTER_VERT = /* glsl */`
attribute vec3 zoneColor;
uniform vec2 uUvScale;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vZone;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vUv = uv * uUvScale;
  vZone = zoneColor;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CHARACTER_FRAG = /* glsl */`
precision highp float;

uniform sampler2D uAlbedo;
uniform sampler2D uMaer;
uniform sampler2D uNormal;
uniform sampler2D uDiffuseLUT;
uniform sampler2D uSkinLUT;

uniform vec3 uTint;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uEmissiveColor;

uniform float uMetallicScale;
uniform float uRoughnessScale;
uniform float uNormalScale;
uniform float uSpecGain;
uniform float uDiffuseGain;
uniform float uExposure;
uniform float uEmissiveGain;
uniform float uWaxGain;
uniform float uSkinMode;
uniform float uBoost;
uniform float uTime;
uniform float uRimGain;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vZone;

${GLSL_ENV}
${GLSL_NORMAL}
${GLSL_COMMON}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  vec3 mapN = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
  N = perturbNormal(N, vWorldPos, vUv, mapN, uNormalScale);

  // Albedo (hardware-decoded linear from sRGB texture) with tint + clamp to avoid pure black/white.
  vec3 albedo = texture2D(uAlbedo, vUv).rgb * uTint;
  albedo = clamp(albedo, vec3(0.012), vec3(0.95));

  vec4 maer = texture2D(uMaer, vUv);
  float metallic = clamp(maer.r * uMetallicScale, 0.0, 1.0);
  float ao = mix(1.0, maer.g, 0.88);
  float emissiveMask = maer.b;
  float roughness = clamp(maer.a * uRoughnessScale, 0.045, 1.0);

  // Half-Lambert diffuse: ((N.L) * 0.5 + 0.5)^2 sampled through the Diffuse Falloff Gradient LUT.
  float ndl = dot(N, uKeyDir);
  float halfLambert = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 falloff = texture2D(uDiffuseLUT, vec2(halfLambert, 0.5)).rgb;
  vec3 skinFalloff = texture2D(uSkinLUT, vec2(halfLambert, 0.5)).rgb;

  float skinMask = clamp(vZone.r * uSkinMode, 0.0, 1.0);
  vec3 ramp = mix(falloff, skinFalloff, skinMask);
  vec3 diffuse = albedo * ramp * uKeyColor * mix(1.0, 0.30, metallic) * ao * uDiffuseGain;

  // Skin: vertex-color-driven soft wax underglow around the terminator band.
  float wax = 0.0;
  if (skinMask > 0.001) {
    float termBand = smoothstep(0.08, 0.42, halfLambert) * (1.0 - smoothstep(0.46, 0.92, halfLambert));
    wax = vZone.g * (0.35 + 0.65 * termBand) * uWaxGain * skinMask;
    diffuse += albedo * vec3(1.0, 0.34, 0.20) * wax * 0.34;
  }

  // Panoramic HDR IBL specular (no per-light loops).
  vec3 R = reflect(-V, N);
  vec3 env = sampleEnv(R, roughness);
  float NoV = clamp(dot(N, V), 0.001, 1.0);
  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  vec3 F = F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(1.0 - NoV, 5.0);
  float envSpecScale = (0.62 + 0.38 * metallic) / (roughness * roughness + 0.45);
  vec3 spec = env * F * envSpecScale * uSpecGain * (0.30 + 0.70 * metallic);

  // Direct key glint (keeps steel / gold / car-coat razor sharp).
  vec3 H = normalize(uKeyDir + V);
  float NoH = max(dot(N, H), 0.0);
  float shininess = mix(220.0, 8.0, roughness * roughness);
  float specDirect = pow(NoH, shininess) * (shininess + 8.0) * 0.012;
  spec += uKeyColor * F * specDirect * max(ndl, 0.0) * uSpecGain * (1.0 - roughness * 0.6);

  // Emissive mask (MAER.B).
  vec3 emissive = uEmissiveColor * emissiveMask * uEmissiveGain * (0.55 + 0.45 * albedo);

  vec3 color = diffuse + spec + emissive;
  // stylized clarity: keep material hues saturated so shadows stay legible
  float lumaC = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(lumaC), color, 1.12);

  // r_player_visibility_mode equivalent: lifts character readability without washing out specular.
  vec3 boosted = (color - 0.16) * 1.10 + 0.16;
  boosted += vec3(0.020, 0.026, 0.034) * (0.35 + dot(clamp(color, 0.0, 1.0), vec3(0.3333)));
  color = mix(color, boosted, clamp(uBoost, 0.0, 1.0));

  gl_FragColor = vec4(srgbEncode(color * uExposure), 1.0);
}
`;

// ---------------------------------------------------------------------------
// WEAPON bucket: dedicated tuning + stronger anisotropic-like specular, no skin / wax.
// ---------------------------------------------------------------------------
export const WEAPON_FRAG = /* glsl */`
precision highp float;

uniform sampler2D uAlbedo;
uniform sampler2D uMaer;
uniform sampler2D uNormal;
uniform sampler2D uDiffuseLUT;
uniform sampler2D uSkinLUT;

uniform vec3 uTint;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uEmissiveColor;

uniform float uMetallicScale;
uniform float uRoughnessScale;
uniform float uNormalScale;
uniform float uSpecGain;
uniform float uDiffuseGain;
uniform float uExposure;
uniform float uEmissiveGain;
uniform float uWaxGain;
uniform float uSkinMode;
uniform float uBoost;
uniform float uTime;
uniform float uRimGain;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
varying vec3 vZone;

${GLSL_ENV}
${GLSL_NORMAL}
${GLSL_COMMON}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;

  vec3 mapN = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
  N = perturbNormal(N, vWorldPos, vUv, mapN, uNormalScale);

  vec3 albedo = clamp(texture2D(uAlbedo, vUv).rgb * uTint, vec3(0.012), vec3(0.95));
  vec4 maer = texture2D(uMaer, vUv);
  float metallic = clamp(maer.r * uMetallicScale, 0.0, 1.0);
  float ao = mix(1.0, maer.g, 0.85);
  float roughness = clamp(maer.a * uRoughnessScale, 0.04, 1.0);

  float ndl = dot(N, uKeyDir);
  float halfLambert = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 ramp = texture2D(uDiffuseLUT, vec2(halfLambert, 0.5)).rgb;
  vec3 diffuse = albedo * ramp * uKeyColor * mix(1.0, 0.42, metallic) * ao * uDiffuseGain;

  vec3 R = reflect(-V, N);
  vec3 env = sampleEnv(R, roughness);
  float NoV = clamp(dot(N, V), 0.001, 1.0);
  vec3 F0 = mix(vec3(0.05), albedo, metallic);
  vec3 F = F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(1.0 - NoV, 5.0);
  float envSpecScale = (0.75 + 0.45 * metallic) / (roughness * roughness + 0.38);
  vec3 spec = env * F * envSpecScale * uSpecGain;

  vec3 H = normalize(uKeyDir + V);
  float NoH = max(dot(N, H), 0.0);
  float shininess = mix(300.0, 10.0, roughness * roughness);
  float specDirect = pow(NoH, shininess) * (shininess + 8.0) * 0.011;
  spec += uKeyColor * F * specDirect * max(ndl, 0.0) * uSpecGain * (1.0 - roughness * 0.5);

  vec3 emissive = uEmissiveColor * maer.b * uEmissiveGain;
  vec3 color = diffuse + spec + emissive;
  color = mix(color, (color - 0.16) * 1.08 + 0.16, clamp(uBoost, 0.0, 1.0));
  gl_FragColor = vec4(srgbEncode(color * uExposure), 1.0);
}
`;

// ---------------------------------------------------------------------------
// ENVIRONMENT bucket: lower-saturation / lower-contrast architectural value frame.
// ---------------------------------------------------------------------------
export const ENV_VERT = /* glsl */`
attribute vec3 zoneColor;
uniform vec2 uUvScale;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vUv = uv * uUvScale;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ENV_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uAlbedo;
uniform sampler2D uMaer;
uniform sampler2D uNormal;
uniform sampler2D uDiffuseLUT;
uniform vec3 uTint;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uAmbient;
uniform float uDiffuseGain;
uniform float uSpecGain;
uniform float uNormalScale;
uniform float uExposure;
uniform float uSaturation;
uniform float uContrast;
uniform float uOpacity;
uniform vec2 uUvScale;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec2 vUv;

${GLSL_ENV}
${GLSL_NORMAL}
${GLSL_COMMON}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 mapN = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
  N = perturbNormal(N, vWorldPos, vUv, mapN, uNormalScale);

  vec3 albedo = texture2D(uAlbedo, vUv).rgb * uTint;
  albedo = clamp(albedo, vec3(0.02), vec3(0.9));
  float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  albedo = mix(vec3(luma), albedo, uSaturation);
  albedo = clamp((albedo - 0.5) * uContrast + 0.5, 0.02, 0.92);

  float ndl = dot(N, uKeyDir);
  float halfLambert = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 ramp = texture2D(uDiffuseLUT, vec2(halfLambert, 0.5)).rgb;
  vec4 maer = texture2D(uMaer, vUv);
  float ao = mix(1.0, maer.g, 0.7);
  vec3 color = albedo * (uAmbient + ramp * uKeyColor * uDiffuseGain * 0.55) * ao;

  vec3 R = reflect(-V, N);
  vec3 env = sampleEnv(R, clamp(maer.a * 1.2, 0.35, 1.0));
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  color += env * fres * uSpecGain * 0.25;

  gl_FragColor = vec4(srgbEncode(color * uExposure), uOpacity);
}
`;

// ---------------------------------------------------------------------------
// VFX bucket: unlit additive / emissive sockets and markers.
// ---------------------------------------------------------------------------
export const VFX_VERT = /* glsl */`
attribute vec3 zoneColor;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vZone;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vUv = uv;
  vZone = zoneColor;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const VFX_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
uniform float uPulse;
uniform float uRadial;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vZone;
${GLSL_COMMON}
void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  float pulse = 1.0 + uPulse * 0.35 * sin(uTime * 5.0);
  vec3 col = uColor * uIntensity * pulse;
  col += uColor * 0.25 * pow(max(vZone.r, 0.0), 2.0);
  // Soft round falloff for additive glow sprites (uRadial = 1); flat colour for socket markers.
  float radial = mix(1.0, smoothstep(1.0, 0.0, length(vUv - 0.5) * 2.0), clamp(uRadial, 0.0, 1.0));
  gl_FragColor = vec4(srgbEncode(col * radial), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Friend-or-Foe Fresnel rim pass (stencil-gated, additive, runs after the main pass).
// Rules: (1) up-facing grazing bias, (2) upper-body weight, (3) distance scaling,
//        (4) enemy dominance.
// ---------------------------------------------------------------------------
export const RIM_VERT = /* glsl */`
attribute vec3 zoneColor;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vZone;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vZone = zoneColor;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RIM_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uRimLUT;
uniform float uIntensity;
uniform float uDominance;
uniform float uPowerNear;
uniform float uPowerFar;
uniform float uGainNear;
uniform float uGainFar;
uniform float uDistNear;
uniform float uDistFar;
uniform float uHeight;
uniform float uGroundY;
uniform float uBoost;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vZone;

${GLSL_COMMON}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fres = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  float dist = distance(cameraPosition, vWorldPos);

  // (3) Distance scaling: wider + stronger rim as the target gets farther away.
  float dT = smoothstep(uDistNear, uDistFar, dist);
  float power = mix(uPowerNear, uPowerFar, dT);

  // (1) Up-facing grazing bias: brighter skyward rims.
  float upBias = mix(0.66, 1.26, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));

  // (2) Upper-body weight: strongest head / shoulders / torso, faded near the boots.
  float hN = clamp((vWorldPos.y - uGroundY) / max(uHeight, 0.01), 0.0, 1.0);
  float upperW = mix(0.10, 1.0, smoothstep(0.10, 0.80, hN));

  float rim = pow(clamp(fres, 0.0, 1.0), power);
  vec3 lutCol = texture2D(uRimLUT, vec2(clamp(pow(fres, 0.85), 0.0, 1.0), 0.5)).rgb;

  // (4) Enemy dominance: dominance / intensity uniforms differ sharply for enemy vs ally.
  // Cloth meshes carry ZONE.CLOTH in zoneColor.b (shading bias): calm the rim on draped fabric so large
  // grazing cloth surfaces keep their dark forest-green tone instead of flashing orange.
  float clothCalm = 1.0 - 0.90 * clamp(vZone.b * 4.0, 0.0, 1.0);
  float mask = rim * upBias * upperW * mix(uGainNear, uGainFar, dT) * uDominance * uIntensity * clothCalm * (1.0 + uBoost * 0.35);
  vec3 col = lutCol * mask;
  gl_FragColor = vec4(srgbEncode(col), 1.0);
}
`;
