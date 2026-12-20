// Shared GLSL. Every material uses the same wind, lighting and fog so the scene reads as one place.

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
`;

// Wind: a slow gust field rolling across the valley plus per-plant sway.
// Returns a horizontal offset per metre of plant height (squared falloff is applied by callers).
export const WIND = /* glsl */ `
uniform float uTime;
uniform vec2 uWind;
uniform float uGust;
vec3 windOffset(vec3 p, float phase) {
  float t = uTime;
  float sway = sin(t * 1.7 + p.x * 0.31 + p.z * 0.23 + phase) * 0.55
             + sin(t * 3.1 + p.x * 0.8 - p.z * 0.5 + phase * 2.3) * 0.2;
  float gust = sin(t * 0.45 + p.x * 0.06 + p.z * 0.045) * 0.5 + 0.5;
  gust = gust * gust * uGust;
  float amt = 0.25 + sway * 0.45 + gust * 0.9;
  vec2 perp = vec2(-uWind.y, uWind.x);
  vec2 o = uWind * amt + perp * sin(t * 2.3 + phase * 3.1) * 0.35;
  return vec3(o.x, -length(o) * 0.3, o.y);
}
`;

export const LIGHT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFlash;
uniform float uWet;
float gSunVis = 1.0; // set from cloudShadow() by callers that want moving cloud shadows
vec3 shade(vec3 albedo, vec3 n, vec3 wp, float wrap, float trans) {
  vec3 V = normalize(cameraPosition - wp);
  float sunUp = smoothstep(-0.04, 0.05, uSunDir.y);
  float diff = max((dot(n, uSunDir) + wrap) / (1.0 + wrap), 0.0) * sunUp;
  float back = pow(max(dot(V, -uSunDir), 0.0), 4.0) * trans * sunUp;
  float moonUp = smoothstep(-0.05, 0.08, uMoonDir.y);
  float mdiff = max((dot(n, uMoonDir) + wrap) / (1.0 + wrap), 0.0) * moonUp;
  vec3 hemi = mix(uGroundAmb, uSkyAmb, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  // Wet leaves and petals: a little darker, with a glossy glint and a sheen of sky.
  vec3 wetAlb = albedo * (1.0 - uWet * 0.22);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 wetSpec = (uSunColor * pow(max(dot(reflect(-uSunDir, n), V), 0.0), 48.0) * 0.35 * gSunVis + uSkyAmb * fres * 0.12) * uWet;
  return wetAlb * (hemi + uSunColor * (diff + back) * gSunVis + uMoonColor * mdiff + vec3(uFlash)) + wetSpec;
}
vec3 fogged(vec3 c, vec3 wp) {
  float d = length(wp - cameraPosition);
  float f = 1.0 - exp(-pow(d * uFogDensity, 1.5));
  return mix(c, uFogColor, clamp(f, 0.0, 1.0));
}
`;

// Shadows of drifting clouds on the ground. Needs uCloud + uTime, so it's a separate chunk.
export const CLOUD_SHADOW = /* glsl */ `
uniform float uCloud;
uniform float uTime;
float csHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float csNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(csHash(i), csHash(i + vec2(1.0, 0.0)), f.x), mix(csHash(i + vec2(0.0, 1.0)), csHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloudShadow(vec3 wp) {
  vec2 q = wp.xz * 0.022 + vec2(uTime * 0.011, uTime * 0.0045);
  float n = csNoise(q) * 0.62 + csNoise(q * 2.3 + 7.0) * 0.38;
  float cover = mix(0.8, 0.3, uCloud);
  return 1.0 - smoothstep(cover, cover + 0.2, n) * 0.7;
}
`;

// Per-flower state (openness, growth, brush) lives in a float texture, one texel per flower.
export const FLOWER_DATA = /* glsl */ `
uniform sampler2D uData;
uniform float uDataW;
vec4 flowerData(float idx) {
  return texelFetch(uData, ivec2(int(mod(idx, uDataW)), int(floor(idx / uDataW))), 0);
}
`;

export const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
