import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CircleGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, FloatType, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedBufferGeometry, NearestFilter, PlaneGeometry, RGBAFormat,
  ShaderMaterial, Vector3,
} from 'three';
import { SPECIES, LEAF } from '../lib/species.js';
import { heightAt, WORLD } from '../lib/terrain.js';
import { gardenAt } from '../lib/garden.js';
import { clamp, lerp, mulberry32, smoothstep } from '../lib/random.js';
import { env, U } from '../state/env.js';
import { GROW_MS, useStore } from '../state/store.js';
import { CLOUD_SHADOW, FLOWER_DATA, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { audio } from '../audio/engine.js';
import { BUD_CELLS, BUD_MEAN, PHOTO_COLS, PHOTO_ROWS, PHOTO_SCALE, hasPhoto, photoFor, photoTexture } from '../lib/photos.js';

const DATA_W = 64;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°
const KIND = { petal: 0, leaf: 1, bud: 2 };

// Every species' own foliage, so a bed reads as tulips or poppies before you see a single head.
//   len/width in metres, pow shapes the outline (under 1: widest near the base; over 1: toward the tip),
//   edge: 0 smooth, 1 toothed, 2 cut into leaflets, 3 lobed, 4 fine and feathery. tone tints the green.
const LEAF_FORM = {
  default: { len: 0.16, width: 0.034, pow: 1.0, curl: 1, angle: 1, edge: 0, tone: [1, 1, 1] },
  rose: { len: 0.11, width: 0.05, pow: 0.9, curl: 0.6, angle: 1.1, edge: 1, tone: [0.82, 0.86, 0.84] }, // dark, glossy, serrated
  tulip: { len: 0.21, width: 0.055, pow: 0.75, curl: 1.15, angle: 0.75, edge: 0, tone: [0.86, 1.02, 1.08] }, // broad blue-green straps
  sunflower: { len: 0.19, width: 0.095, pow: 0.62, curl: 0.7, angle: 1.2, edge: 1, tone: [1.12, 1.08, 0.9] }, // big coarse hearts
  lavender: { len: 0.07, width: 0.009, pow: 1.0, curl: 0.5, angle: 0.8, edge: 0, tone: [1.3, 1.22, 1.25] }, // needle-thin, silver-grey
  daisy: { len: 0.1, width: 0.022, pow: 1.4, curl: 0.8, angle: 1.0, edge: 1, tone: [1, 1.04, 0.95] }, // narrow and toothed
  poppy: { len: 0.13, width: 0.045, pow: 1.0, curl: 0.7, angle: 1.1, edge: 3, tone: [1.12, 1.1, 1.08] }, // lobed, grey-green
  lily: { len: 0.13, width: 0.019, pow: 0.9, curl: 0.6, angle: 0.9, edge: 0, tone: [1.05, 1.06, 0.94] }, // slim lances
  peony: { len: 0.14, width: 0.06, pow: 0.9, curl: 0.7, angle: 1.1, edge: 3, tone: [0.8, 0.88, 0.9] }, // deep lobes, dark
  marigold: { len: 0.1, width: 0.05, pow: 1.0, curl: 0.7, angle: 1.0, edge: 2, tone: [0.82, 0.9, 0.82] }, // fern-like leaflets
  cornflower: { len: 0.12, width: 0.012, pow: 1.1, curl: 0.6, angle: 0.8, edge: 0, tone: [1.2, 1.15, 1.15] }, // grey threads
  moonflower: { len: 0.12, width: 0.085, pow: 0.55, curl: 0.8, angle: 1.15, edge: 0, tone: [1, 1.05, 0.98] }, // broad hearts
  ranunculus: { len: 0.09, width: 0.05, pow: 0.9, curl: 0.7, angle: 1.1, edge: 3, tone: [1, 1.04, 0.98] },
  cosmos: { len: 0.1, width: 0.06, pow: 1.0, curl: 0.6, angle: 1.0, edge: 4, tone: [1.12, 1.12, 0.96] }, // fine as fennel
  dahlia: { len: 0.13, width: 0.055, pow: 0.85, curl: 0.7, angle: 1.05, edge: 1, tone: [0.86, 0.92, 0.86] },
  zinnia: { len: 0.11, width: 0.045, pow: 0.75, curl: 0.7, angle: 1.0, edge: 0, tone: [1.05, 1.05, 0.92] }, // rough ovals
};
// Photos taken face-on: these heads look up at the sky. The rest (roses, tulips…) are side views.
const OPEN_FACED = new Set(['daisy', 'poppy', 'cosmos', 'zinnia', 'marigold', 'dahlia', 'cornflower', 'moonflower', 'lily']);

// ── Shaders ────────────────────────────────────────────────────────────────────────────────

const STEM = /* glsl */ `
uniform vec3 uSunDir;
uniform float uLodNear;
uniform float uLodFar;
// Flowers past uLodFar are left to the flower carpet; they shrink away before that.
float lodFade(vec3 base) { return 1.0 - smoothstep(uLodFar - 6.0, uLodFar, distance(base, cameraPosition)); }
#define HIDE { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
vec3 stemPoint(vec3 base, float stemH, float phase, float s) {
  // No stem grows dead straight: each leans a little its own way and bows toward the top.
  vec2 lean = vec2(cos(phase * 7.13), sin(phase * 7.13)) * (0.05 + 0.07 * fract(phase * 3.7));
  return base + vec3(lean.x * s * s, s, lean.y * s * s) * stemH + windOffset(base, phase) * stemH * s * s;
}
float grownStem(float g) { return g <= 0.0 ? 0.0 : mix(0.06, 1.0, smoothstep(0.0, 0.6, g)); }
vec3 rotAxis(vec3 p, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c);
}
// Which way a head nods: its own direction, or toward the sun for sunflowers (east at night).
vec3 nodAxis(float seed, float faceSun) {
  vec2 d = vec2(cos(seed), sin(seed));
  if (faceSun > 0.5) {
    float up = smoothstep(-0.05, 0.12, uSunDir.y);
    vec2 sun = length(uSunDir.xz) > 1e-3 ? normalize(uSunDir.xz) : vec2(1.0, 0.0);
    d = normalize(mix(vec2(1.0, 0.0), sun, up) + 1e-4);
  }
  return normalize(cross(vec3(0.0, 1.0, 0.0), vec3(d.x, 0.0, d.y)));
}
`;

const petalVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;   // stemH, phase, scale, nod seed
attribute vec4 aSlot;   // yaw, ring, anchor on stem (0..1), kind (0 petal, 1 leaf, 2 bud)
attribute vec4 aShape;  // length, width, cup, curl
attribute vec4 aOpen;   // closed angle, open angle, width power, roll
attribute vec4 aLayer;  // shrink per ring, tighten per ring, nod angle, rounded petal
attribute vec3 aColA;
attribute vec3 aColB;
attribute vec4 aStyle;  // pattern, glow, faces sun, ruffle
varying vec2 vUv;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vN;
varying vec3 vW;
varying vec3 vStyle;
varying float vOpen;
varying float vBrush;
varying float vKind;
varying float vRing;
varying float vRound;
varying float vJit;
${WIND}
${FLOWER_DATA}
${STEM}
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }

void main() {
  float camD = distance(aBase, cameraPosition);
#ifdef LOD_NEAR
  if (camD > uLodNear) HIDE                       // the detailed petals, close to the eye
#else
  if (camD <= uLodNear || camD > uLodFar) HIDE    // simpler petals further out
  if (aSlot.w > 0.5 && aSlot.w < 1.5 && camD > uLodNear * 2.2) HIDE // far leaves are lost in the grass
#endif
  vec4 fd = flowerData(aFlower);
  float g = fd.g;
  float kind = aSlot.w;
  float isHead = 1.0 - step(0.5, kind);
  float stemH = aMeta.x * grownStem(g);
  vec3 anchor = stemPoint(aBase, stemH, aMeta.y, aSlot.z);
  float growHead = smoothstep(0.3, 0.75, g);
  float growLeaf = smoothstep(0.06, 0.45, g);
  float growBud = smoothstep(0.35, 0.8, g);
  float grow = (kind < 0.5 ? growHead : kind < 1.5 ? growLeaf : growBud) * aMeta.z * lodFade(aBase);

  float ring = aSlot.y;
  float lScale = max(1.0 - ring * aLayer.x, 0.3);
  float open = mix(1.0, fd.r, isHead);
  float o = clamp(open * max(1.0 - ring * aLayer.y, 0.0), 0.0, 1.0);
  float theta0 = mix(aOpen.x, aOpen.y, o);
  float curl = aShape.w * mix(mix(0.25, 1.0, o), 1.0, 1.0 - isHead);

  float u = uv.x - 0.5;
  float v = uv.y;
  float len = aShape.x * lScale;
  // Rounded petals are carved in the fragment shader, so their quad keeps its full width.
  float w = aShape.y * lScale * (aLayer.w > 0.5 ? 1.0 : sqrt(max(sin(3.14159265 * pow(v, aOpen.z)), 0.0)));

  // A petal whose angle from vertical grows linearly along its length, integrated exactly.
  float th = theta0 + curl * v;
  float yL;
  float zL;
  if (abs(curl) < 0.001) {
    yL = v * cos(theta0);
    zL = v * sin(theta0);
  } else {
    yL = (sin(theta0 + curl * v) - sin(theta0)) / curl;
    zL = (cos(theta0) - cos(theta0 + curl * v)) / curl;
  }
  float r0 = kind < 0.5 ? 0.011 * (1.0 - ring * 0.18) : (kind < 1.5 ? 0.004 : 0.006);
  vec3 N = vec3(0.0, -sin(th), cos(th));
  vec3 p = vec3(u * w, yL * len, zL * len + r0);
  float cup = aShape.z;
  float roll = aOpen.w * o;
  float edge = abs(u) * 2.0;
  p -= N * (u * u * 4.0 * cup * w);                                   // edges curl in
  p += N * (edge * edge * roll * smoothstep(0.45, 1.0, v) * w * 1.5); // lips roll back
  float ruffle = aStyle.w * isHead;
  float wave = sin(u * 19.0 + v * 9.0 + aSlot.x * 5.0) + 0.5 * sin(u * 37.0 - v * 13.0 + aSlot.x * 2.0);
  p += N * wave * ruffle * edge * edge * smoothstep(0.2, 1.0, v) * w * 0.3;          // frilly rims
  vec3 n = normalize(N + vec3(u * (8.0 * cup - 6.0 * roll * smoothstep(0.45, 1.0, v)), 0.0, 0.0) * 0.5);

  p = rotY(p, aSlot.x);
  n = rotY(n, aSlot.x);
  if (isHead > 0.5) {
    vec3 axis = nodAxis(aMeta.w, aStyle.z);
    p = rotAxis(p, axis, aLayer.z);
    n = rotAxis(n, axis, aLayer.z);
  }

  vec3 wp = anchor + p * grow;
  vUv = uv;
  vColA = aColA;
  vColB = aColB;
  vN = n;
  vW = wp;
  vStyle = aStyle.xyz;
  vRing = aSlot.y;
  vRound = aLayer.w * isHead;
  vJit = fract(sin(aSlot.x * 12.9898 + aSlot.y * 4.1) * 43758.5453);
  vOpen = o;
  vBrush = fd.b;
  vKind = kind;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (grow < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const petalFrag = /* glsl */ `
uniform float uDay;
uniform sampler2D uPhoto;
uniform vec2 uAtlas;
uniform vec3 uBud0;
uniform vec3 uBud1;
uniform vec3 uBudMean;
uniform float uBudOn;
varying vec2 vUv;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vN;
varying vec3 vW;
varying vec3 vStyle;
varying float vOpen;
varying float vBrush;
varying float vKind;
varying float vRing;
varying float vRound;
varying float vJit;
${LIGHT}
${CLOUD_SHADOW}
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  float u = vUv.x - 0.5;
  float v = vUv.y;
  float pattern = vStyle.x;
  if (vRound > 0.5) {
    // Broad petal with a rounded top and a narrow base, like a rose or peony petal.
    float t = v > 0.6 ? (v - 0.6) / 0.4 : (0.6 - v) / 0.6;
    float hw = 0.5 * sqrt(max(1.0 - t * t, 0.0)) + 0.04 * (1.0 - v);
    if (abs(u) > hw) discard;
  }

  if (pattern > 1.5 && pattern < 2.5 && v > 0.76) { // fringed tips
    float teeth = abs(fract(vUv.x * 4.0) - 0.5) * 2.0;
    if (v > 0.76 + teeth * 0.22) discard;
  }

  if (pattern > 4.5 && v > 0.86) { // notched tips
    float teeth = abs(fract(vUv.x * 3.0) - 0.5) * 2.0;
    if (v > 0.86 + teeth * 0.14) discard;
  }

  vec3 col = mix(vColA, vColB, smoothstep(0.02, 0.9, v));
  col *= mix(0.6, 1.0, smoothstep(0.0, 0.28, v));                     // darker throat
  col *= 0.88 + 0.12 * (1.0 - abs(u) * 2.0);                          // soft edges
  col *= 0.95 + 0.05 * h21(floor(vUv * vec2(14.0, 40.0)));            // fine tissue
  if (vKind < 0.5) {
    float veins = smoothstep(0.82, 1.0, cos((u * 2.0 + pow(v, 0.8) * u * 0.6) * 42.0));
    col *= 1.0 - veins * 0.07 * (1.0 - v * 0.6);                        // fine veins
    col *= mix(1.0, 0.88, smoothstep(0.4, 0.5, abs(u)) * smoothstep(0.25, 0.9, v)); // slightly deeper rims
    col *= 1.0 - min(vRing * 0.045, 0.3);                               // inner rings sit in shade
    col *= 0.9 + 0.2 * vJit;                                            // no two petals quite alike
  }
  if (vKind > 0.5 && vKind < 1.5) {
    // Leaves: a pale midrib, side veins running out to the edge, a few darker blotches and a
    // shaded base, so they read as leaf tissue instead of smooth green plastic.
    float au = abs(u);
    float mid = 1.0 - smoothstep(0.012, 0.045, au);
    float lat = smoothstep(0.9, 1.0, cos(v * 26.0 - au * 10.0 + vJit * 6.0)) * smoothstep(0.04, 0.12, au);
    col = mix(col, col * vec3(1.3, 1.32, 1.05), mid * 0.55);
    col *= 1.0 - lat * 0.16;
    col *= 0.86 + 0.22 * h21(floor(vUv * vec2(5.0, 11.0)) + floor(vJit * 97.0));
    col *= mix(0.62, 1.0, smoothstep(0.0, 0.4, v));
    col *= mix(1.0, 0.8, smoothstep(0.32, 0.5, au));
    // Each species' own leaf edge: 1 toothed, 2 cut into leaflets, 3 lobed, 4 fine and feathery.
    float edgeStyle = vStyle.z;
    if (edgeStyle > 0.5 && edgeStyle < 1.5) { if (au > 0.5 - 0.045 * abs(fract(v * 30.0) - 0.5) * 2.0) discard; }
    else if (edgeStyle > 1.5 && edgeStyle < 2.5) { if (au > 0.07 && fract(v * 6.0 - au * 2.2) > 0.62) discard; }
    else if (edgeStyle > 2.5 && edgeStyle < 3.5) { if (au > 0.5 - 0.3 * pow(abs(sin(v * 3.14159 * 3.0)), 3.0) * smoothstep(0.15, 0.4, v)) discard; }
    else if (edgeStyle > 3.5) { if (au > 0.04 && fract(v * 11.0 - au * 3.0) > 0.32) discard; }
  }
  if (pattern > 2.5 && pattern < 3.5) col *= 1.0 - 0.12 * smoothstep(0.75, 1.0, cos(u * 46.0)) * (1.0 - v);
  if (pattern > 0.5 && pattern < 1.5 && v > 0.12 && v < 0.55) {
    vec2 cell = floor(vUv * vec2(9.0, 18.0));
    if (h21(cell) > 0.72 && length(fract(vUv * vec2(9.0, 18.0)) - 0.5) < 0.3) col *= vec3(0.5, 0.2, 0.28);
  }
  if (pattern > 3.5) col = mix(col, vec3(0.02, 0.012, 0.02), smoothstep(0.26, 0.1, v) * smoothstep(0.5, 0.15, abs(u)));

  if (uBudOn > 0.5 && vKind > 1.5) {
    // Lavender: each bud is a photographed floret, mirrored on alternate buds.
    vec3 cell = vJit < 0.5 ? uBud0 : uBud1;
    vec2 cr = vec2(mod(cell.x, uAtlas.x), uAtlas.y - 1.0 - floor(cell.x / uAtlas.x));
    vec2 q = vec2((fract(vJit * 2.0) < 0.5 ? 1.0 : -1.0) * (vUv.x - 0.5), vUv.y - 0.5);
    vec4 t = texture2D(uPhoto, (cr + 0.5 + q * cell.yz) / uAtlas);
    if (t.a < 0.5) discard;
    col = t.rgb * mix(vec3(1.0), clamp(vColB / max(uBudMean, vec3(0.02)), 0.0, 3.0), 0.6) * 0.66;
  }
  bool inner = !gl_FrontFacing;
  vec3 n = normalize(inner ? -vN : vN);
  if (vKind < 0.5 && !inner) col = mix(col, col * vec3(0.72, 0.85, 0.62), (1.0 - vOpen) * 0.45 * (1.0 - v));

  gSunVis = cloudShadow(vW);
  // Petals are thin: light on either side shows through, so the hidden side is never black.
  float thru = vKind > 0.5 ? 0.35 : 0.6;
  vec3 lit = shade(col, n, vW, 0.45, vKind > 0.5 ? 0.5 : 0.9) * (1.0 - thru * 0.35)
           + shade(col, -n, vW, 0.45, 0.0) * thru * 0.55;
  vec3 V = normalize(cameraPosition - vW);
  lit += uSunColor * pow(max(dot(reflect(-uSunDir, n), V), 0.0), 18.0) * 0.06 * gSunVis; // satin sheen
  // Light glowing through the petal when the sun is behind it.
  float back = max(dot(-n, uSunDir), 0.0) * pow(max(dot(-V, uSunDir), 0.0), 2.0);
  lit += col * uSunColor * back * (vKind > 0.5 ? 0.35 : 0.9) * gSunVis;
  lit += col * uSkyAmb * 0.25 * (1.0 - abs(dot(n, V)));                // soft rim from the sky
  float night = 1.0 - uDay;
  lit += vColB * vStyle.y * night * (0.3 + 0.7 * vOpen) * (0.5 + 0.5 * v);              // Moonflower glow
  lit += col * vBrush * 0.15;
  gl_FragColor = vec4(fogged(lit, vW), 1.0);
  ${OUTPUT}
}`;

const stemVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;
varying vec3 vN;
varying vec3 vW;
varying float vS;
${WIND}
${FLOWER_DATA}
${STEM}
void main() {
  if (distance(aBase, cameraPosition) > uLodFar) HIDE
  float g = flowerData(aFlower).g;
  float s = position.y;
  float stemH = aMeta.x * grownStem(g);
  float radius = mix(0.0062, 0.0036, s) * aMeta.z * (0.55 + aMeta.x * 0.55) * (0.8 + 0.4 * fract(aMeta.w * 1.9)) * lodFade(aBase); // under a centimetre, like a real stem
  vec3 wp = stemPoint(aBase, stemH, aMeta.y, s) + vec3(position.x, 0.0, position.z) * radius;
  vN = normalize(vec3(position.x, 0.0, position.z));
  vW = wp;
  vS = s;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (stemH < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const stemFrag = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying float vS;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  vec3 alb = mix(vec3(0.03, 0.055, 0.022), vec3(0.08, 0.15, 0.05), vS); // a real stem: deep, slightly grey green
  gSunVis = cloudShadow(vW);
  gl_FragColor = vec4(fogged(shade(alb, normalize(vN), vW, 0.5, 0.4), vW), 1.0);
  ${OUTPUT}
}`;

const centerVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;
attribute vec3 aColor;
attribute vec4 aCenter; // size, glow, faces sun, seed disc
attribute float aNod;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec3 vLocal;
varying float vGlow;
varying float vOpen;
varying float vSeeds;
${WIND}
${FLOWER_DATA}
${STEM}
void main() {
  if (distance(aBase, cameraPosition) > uLodFar) HIDE
  vec4 fd = flowerData(aFlower);
  float g = fd.g;
  float stemH = aMeta.x * grownStem(g);
  vec3 head = stemPoint(aBase, stemH, aMeta.y, 1.0);
  float bud = aCenter.w > 1.5 ? 1.0 : 0.0;
  float grow = smoothstep(0.3, 0.75, g) * aMeta.z * mix(0.3, 1.0, fd.r) * lodFade(aBase); // tucks away as the head closes
  if (bud > 0.5) {
    // Photographed flowers: a green bud swells on the stem, then gives way as the photo head opens.
    // A flower that closes for the night folds back into a bud.
    float young = smoothstep(0.12, 0.4, g) * (1.0 - smoothstep(0.55, 0.8, g));
    float closed = smoothstep(0.75, 0.9, g) * (1.0 - smoothstep(0.25, 0.65, fd.r));
    grow = max(young, closed) * aMeta.z * lodFade(aBase);
  }
  float flat_ = bud > 0.5 ? 1.7 : aCenter.w > 0.5 ? 0.22 : 0.5;
  vec3 shapeP = position;
  if (bud > 0.5) shapeP.xz *= mix(1.0, 0.28, smoothstep(-0.2, 1.0, position.y)) * (1.0 + 0.08 * cos(atan(position.z, position.x) * 5.0)); // pointed, ridged bud
  vec3 local = shapeP * vec3(1.0, flat_, 1.0) * aCenter.x + vec3(0.0, 0.008 + bud * aCenter.x * 0.9, 0.0);
  vec3 axis = nodAxis(aMeta.w, aCenter.z);
  local = rotAxis(local, axis, aNod);
  vec3 wp = head + local * grow;
  vN = rotAxis(normalize(position * vec3(1.0, 1.0 / flat_, 1.0)), axis, aNod);
  vW = wp;
  vC = aColor;
  vLocal = position;
  vGlow = aCenter.y;
  vOpen = fd.r;
  vSeeds = bud > 0.5 ? 2.0 : aCenter.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (grow < 0.001 || aCenter.x <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const centerFrag = /* glsl */ `
uniform float uDay;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec3 vLocal;
varying float vGlow;
varying float vOpen;
varying float vSeeds;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  vec3 alb = vC;
  if (vSeeds > 1.5) {
    // Bud: green sepals wrapped round, a hint of the petal colour showing at the tip.
    alb = mix(vec3(0.03, 0.055, 0.02), vec3(0.07, 0.12, 0.04), smoothstep(-1.0, 0.6, vLocal.y));
    float tip = smoothstep(0.5, 0.95, vLocal.y);
    alb = mix(alb, vC * 0.7, tip * 0.75);
    alb *= 0.9 + 0.1 * cos(atan(vLocal.z, vLocal.x) * 5.0);
  } else if (vSeeds > 0.5 && vLocal.y > 0.0) {
    // Sunflower disc: florets packed in crossing spirals, paler toward the rim.
    vec2 q = vLocal.xz;
    float r = length(q);
    float a = atan(q.y, q.x);
    float spiral = sin(a * 21.0 + r * 55.0) * sin(a * 34.0 - r * 55.0);
    alb *= 0.6 + 0.7 * smoothstep(-0.2, 0.7, spiral);
    alb = mix(alb, vec3(0.32, 0.2, 0.05), smoothstep(0.72, 0.95, r) * 0.7);
  }
  gSunVis = cloudShadow(vW);
  vec3 col = shade(alb, normalize(vN), vW, 0.3, 0.2);
  col += vC * vGlow * (1.0 - uDay) * vOpen * 1.2;
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

// Dark soil under every flower you planted, so a bed reads as a bed.
// Photographed flower heads: a camera-facing card on top of the 3D stem.
const photoVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;
attribute vec4 aCell; // atlas cell, width, height (fractions of a cell), spike (1) or night glow (2)
attribute vec4 aTint; // recolour rgb, amount
attribute float aSize;
attribute float aFace; // 0 side-view photo: card toward you; 1 open face: looks at the sky; 2 follows the sun
uniform vec2 uAtlas;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vW;
varying vec3 vN;
varying float vBrush;
varying float vGlow;
varying vec2 vQ;
varying vec2 vVar;
${WIND}
${FLOWER_DATA}
${STEM}
void main() {
  float camD = distance(aBase, cameraPosition);
  if (camD > 120.0) HIDE
  vec4 fd = flowerData(aFlower);
  float g = fd.g;
  float spike = aCell.w > 0.5 && aCell.w < 1.5 ? 1.0 : 0.0;
  vGlow = aCell.w > 1.5 ? 1.0 : 0.0;
  float stemH = aMeta.x * grownStem(g);
  vec3 head = stemPoint(aBase, stemH, aMeta.y, spike > 0.5 ? 0.5 : 1.0);
  // Far away a head grows a little so it still reads as a flower, not a speck.
  float grow = smoothstep(0.3, 0.75, g) * (1.0 + smoothstep(25.0, 90.0, camD) * 0.8);
  // A head right against the lens would fill the screen as a blurry blob: let it slip out of view.
  grow *= smoothstep(0.35, 0.9, distance(head, cameraPosition));
  float open = spike > 0.5 ? 1.0 : mix(0.3, 1.0, fd.r);
  vec3 toCam = normalize(cameraPosition - head);
  // Open flowers look up at the sky (or follow the sun), each leaning its own way, so from eye
  // height you see them foreshortened like real ones instead of every face turned to you.
  vec3 n = toCam;
  if (aFace > 0.5 && spike < 0.5) {
    float az = aMeta.w * 2.7 + aMeta.y;
    vec3 lean = vec3(cos(az), 0.0, sin(az));
    vec3 faceDir = normalize(vec3(0.0, 1.0, 0.0) + lean * (0.45 + 0.35 * fract(aMeta.w * 3.7)));
    if (aFace > 1.5) faceDir = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + vec3(0.0, 0.55 + max(uSunDir.y, 0.0), 0.0) + lean * 0.25);
    n = normalize(faceDir + toCam * 0.38);
    float dd = dot(n, toCam);
    if (dd < 0.32) n = normalize(n + toCam * (0.32 - dd) * 2.5); // never seen edge-on or from behind
  }
  vec3 side = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 right = length(side) > 1e-3 ? normalize(side) : normalize(cross(vec3(0.0, 0.0, 1.0), n));
  vec3 up = spike > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(cross(n, right));
  // A little turn of each head in the picture plane so neighbours never look stamped.
  float a = (fract(aMeta.w * 0.159) - 0.5) * (spike > 0.5 ? 0.25 : 0.9);
  vec3 r2 = right * cos(a) + up * sin(a);
  vec3 u2 = up * cos(a) - right * sin(a);
  vec2 sz = abs(aCell.yz) * aSize * grow * open; // a negative width mirrors the photo
  vec2 q = position.xy;
  vec3 c = head + toCam * 0.03 + (spike > 0.5 ? u2 * sz.y * 0.5 : aFace > 0.5 ? n * 0.01 : u2 * sz.y * 0.12);
  vec3 wp = c + r2 * q.x * sz.x + u2 * q.y * sz.y;
  float cell = aCell.x;
  vec2 cr = vec2(mod(cell, uAtlas.x), uAtlas.y - 1.0 - floor(cell / uAtlas.x));
  vUv = (cr + 0.5 + q * aCell.yz) / uAtlas;
  vTint = aTint;
  vW = wp;
  vN = normalize(n + vec3(0.0, 0.5, 0.0));
  vBrush = fd.b;
  vQ = q;
  vVar = vec2(fract(aMeta.w * 7.31 + aFlower * 0.137), fract(aMeta.y * 5.17 + aFlower * 0.071));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (grow * open < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const photoFrag = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uDay;
varying float vGlow;
varying vec2 vUv;
varying vec4 vTint;
varying vec3 vW;
varying vec3 vN;
varying float vBrush;
varying vec2 vQ;
varying vec2 vVar;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  vec4 t = texture2D(uPhoto, vUv);
  if (t.a < 0.5) discard;
  vec3 alb = t.rgb;
  float lum = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  vec3 rc = pow(lum, 1.15) * 1.1 * vTint.rgb;
  rc = rc / (1.0 + max(max(rc.r, max(rc.g, rc.b)) - 0.7, 0.0)); // soft shoulder, never a hard clip
  alb = mix(alb, rc, vTint.a);
  // Studio photos are punchier than flowers in a field: a touch less saturation, and no two
  // heads quite the same in brightness and warmth.
  float l2 = dot(alb, vec3(0.2126, 0.7152, 0.0722));
  float sat = max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b));
  alb = mix(vec3(l2), alb, mix(0.96, 0.86, smoothstep(0.45, 0.9, sat))); // tame the most saturated reds and pinks, without turning orange to salmon
  alb *= 0.82 + 0.3 * vVar.x;
  alb *= vec3(1.0 + (vVar.y - 0.5) * 0.08, 1.0, 1.0 - (vVar.y - 0.5) * 0.08);
  // The lower part of a head sits in its own shade and in the shadow of its neighbours.
  alb *= mix(0.6, 1.0, smoothstep(-0.55, 0.3, vQ.y));
  // Real white petals reflect about three quarters of the light, and studio photos clip to 1:
  // roll the top end off so white flowers keep their veins and cupped shading in full sun.
  float top = max(alb.r, max(alb.g, alb.b));
  alb *= (top > 0.55 ? (0.55 + (top - 0.55) * 0.5) / top : 1.0);
  gSunVis = cloudShadow(vW);
  // The photo already holds its own light and shade; ours only sets the overall level.
  vec3 col = shade(alb * 0.62, vN, vW, 0.9, 0.35);
  col *= 1.0 + vBrush * 0.25;
  col += alb * vec3(0.75, 0.85, 1.0) * vGlow * (1.0 - uDay) * 0.9; // moonflowers glow softly at night
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

const soilVert = /* glsl */ `
attribute vec3 aBase;
attribute float aSize;
varying vec2 vQ;
varying vec3 vW;
void main() {
  vQ = position.xy;
  vec3 wp = aBase + vec3(position.x, 0.0, -position.y) * aSize;
  wp.y += 0.025;
  vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const soilFrag = /* glsl */ `
varying vec2 vQ;
varying vec3 vW;
${LIGHT}
float sh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vQ);
  // Crumbly earth: soft clods at two sizes, never square pixels.
  float clods = vn(vW.xz * 38.0) * 0.6 + vn(vW.xz * 110.0 + 7.0) * 0.4;
  float edge = 1.0 - smoothstep(0.55 + clods * 0.25, 1.0, r);
  vec3 alb = mix(vec3(0.045, 0.028, 0.017), vec3(0.1, 0.065, 0.038), smoothstep(0.2, 0.85, clods));
  vec3 col = fogged(shade(alb, vec3(0.0, 1.0, 0.0), vW, 0.2, 0.0), vW);
  gl_FragColor = vec4(col, edge * 0.92);
  ${OUTPUT}
}`;

// ── Flower records ─────────────────────────────────────────────────────────────────────────

// The garden: flowers in staggered rows inside each bed, sparser in the fields beyond.
// The nearest ones are kept when there are more places than the quality tier allows.
const BED_STEP = 0.36;
const FIELD_STEP = 0.5;
const HOME_Z = 9.5;

export function makeWildFlowers(count, seed = 7) {
  const rand = mulberry32(seed);
  const spots = [];
  for (let z = HOME_Z + 34; z > HOME_Z - 52; z -= BED_STEP) {
    const row = Math.round(z / BED_STEP);
    for (let x = -34; x <= 34; x += BED_STEP) {
      // Loose, hand-planted spacing rather than rows.
      const jx = x + (row & 1 ? BED_STEP / 2 : 0) + (rand() - 0.5) * BED_STEP * 0.85;
      const jz = z + (rand() - 0.5) * BED_STEP * 0.85;
      const d = Math.hypot(jx, jz - HOME_Z);
      if (d > 50 || Math.hypot(jx, jz) > WORLD.meadowRadius) continue;
      const plan = gardenAt(jx, jz);
      if (!plan) continue;
      if (!plan.bed && rand() > (BED_STEP * BED_STEP) / (FIELD_STEP * FIELD_STEP)) continue;
      spots.push({ plan, x: jx, z: jz, d });
    }
  }
  spots.sort((p, q) => p.d - q.d);
  const out = [];
  const push = (r) => { r.seed = out.length; out.push(r); }; // wild flowers never move, so their order is a stable seed
  for (const { plan, x, z } of spots) {
    if (out.length >= count) break;
    if (SPECIES[plan.s].spike) {
      // Lavender grows as a clump of stems.
      for (let k = 0; k < 3 && out.length < count; k++) {
        const ang = rand() * 6.283;
        const r = Math.sqrt(rand()) * 0.12;
        push(flowerRecord(plan.s, plan.v, x + Math.cos(ang) * r, z + Math.sin(ang) * r, rand, null));
      }
    } else {
      push(flowerRecord(plan.s, plan.v, x, z, rand, null));
    }
  }
  return out;
}

function flowerRecord(s, v, x, z, rand, plantedAt) {
  const sp = SPECIES[s];
  return {
    s, v: Math.min(v ?? 0, sp.variants.length - 1), x, z, y: heightAt(x, z),
    scale: (plantedAt == null ? 1.6 : 1.75) * (0.75 + rand() * 0.5), // close to life size, so leaves show between heads
    stemH: lerp(sp.stem[0], sp.stem[1], rand()),
    phase: rand() * 6.283,
    tilt: rand() * 6.283,
    rot: rand() * 6.283,
    t: plantedAt,
    seed: 0, // set by the caller; drives every per-flower random choice in buildGeometries
  };
}

/** A seed from where a flower stands, so digging or adding others never changes how it looks. */
const spotSeed = (p) => (Math.imul(Math.round(p.x * 1000), 73856093) ^ Math.imul(Math.round(p.z * 1000), 19349663) ^ Math.imul(p.s + 1, 83492791)) >>> 0;

export function plantedRecords(plants) {
  return plants.map((p) => {
    const seed = spotSeed(p);
    const r = flowerRecord(p.s, p.v ?? 0, p.x, p.z, mulberry32(seed), p.t ?? 0);
    r.seed = seed % 1000003;
    return r;
  });
}
const layoutKey = (f) => `${f.s},${f.v},${f.x},${f.z}`;

const linear = (hex) => new Color(hex); // three converts sRGB hex → linear
const IA = (arr, size) => new InstancedBufferAttribute(arr, size);

function instancesFor(sp, s) {
  const leaves = sp.leaves ?? 2;
  if (hasPhoto(s)) return leaves;
  return (sp.spike ? sp.buds : sp.petals * sp.layers) + leaves + (sp.sepals ?? 0);
}

function buildGeometries(flowers) {
  const count = flowers.reduce((n, f) => n + instancesFor(SPECIES[f.s], f.s), 0);
  const N = flowers.length;

  const plane = new PlaneGeometry(1, 1, 6, 12);
  const pg = new InstancedBufferGeometry();
  pg.index = plane.index;
  pg.setAttribute('position', plane.attributes.position);
  pg.setAttribute('uv', plane.attributes.uv);
  const A = (size) => new Float32Array(count * size);
  const aFlower = A(1), aBase = A(3), aMeta = A(4), aSlot = A(4), aShape = A(4), aOpen = A(4), aLayer = A(4), aColA = A(3), aColB = A(3), aStyle = A(4);
  const leafA = linear(LEAF.base);
  const leafB = linear(LEAF.tip);
  let k = 0;
  flowers.forEach((f, i) => {
    const sp = SPECIES[f.s];
    const [, baseHex, tipHex] = sp.variants[f.v] ?? sp.variants[0];
    const ca = linear(baseHex);
    const cb = linear(tipHex);
    const rand = mulberry32(f.seed * 7919 + f.s * 31 + 1);
    const nod = sp.faceSun ? 1.05 : 0.18 + rand() * 0.22;
    const put = (yaw, ring, anchorS, kind, shape, open, a, b, style) => {
      aFlower[k] = i;
      aBase.set([f.x, f.y, f.z], k * 3);
      aMeta.set([f.stemH, f.phase, f.scale, f.tilt], k * 4);
      aSlot.set([yaw, ring, anchorS, kind], k * 4);
      aShape.set(shape, k * 4);
      aOpen.set(open, k * 4);
      aLayer.set([sp.shrink ?? 0, sp.tighten ?? 0, nod, (kind === KIND.petal && sp.round) || (kind === KIND.bud && BUD_CELLS.length) ? 1 : 0], k * 4);
      aColA.set([a.r, a.g, a.b], k * 3);
      aColB.set([b.r, b.g, b.b], k * 3);
      aStyle.set(style, k * 4);
      k++;
    };
    const photo = hasPhoto(f.s);
    if (photo) {
      // the head is a photograph; only the leaves are modelled
    } else if (sp.spike) {
      for (let b = 0; b < sp.buds; b++) {
        const s = 0.58 + (b / sp.buds) * 0.42;
        const taper = 1 - (b / sp.buds) * 0.45;
        const bw = BUD_CELLS.length ? sp.len * 1.35 : sp.width; // photo florets are as wide as they are long
        put(f.rot + b * GOLDEN, 0, s, KIND.bud, [sp.len * taper * (BUD_CELLS.length ? 1.35 : 1), bw * taper, sp.cup, sp.curl], [sp.closed, sp.open, sp.pow, 0], ca, cb, [0, 0, 0, 0]);
      }
    } else {
      for (let L = 0; L < sp.layers; L++) {
        for (let p = 0; p < sp.petals; p++) {
          const yaw = sp.golden
            ? f.rot + (L * sp.petals + p) * GOLDEN
            : f.rot + ((p + (L % 2) * 0.5) / sp.petals) * Math.PI * 2 + (rand() - 0.5) * 0.12;
          const lenJ = 1 + (rand() - 0.5) * 0.14;
          put(yaw, L, 1, KIND.petal, [sp.len * lenJ, sp.width, sp.cup, sp.curl], [sp.closed, sp.open, sp.pow, sp.roll ?? 0], ca, cb,
            [sp.pattern, sp.glow ?? 0, sp.faceSun ? 1 : 0, sp.ruffle ?? 0]);
        }
      }
    }
    for (let k = 0; k < (photo ? 0 : sp.sepals ?? 0); k++) {
      // Small green sepals folded back under the head.
      put(f.rot + (k / sp.sepals) * Math.PI * 2 + 0.3, 0, 0.985, KIND.leaf, [sp.len * 0.55, 0.011, 0.3, 0.5], [2.1, 2.1, 1.0, 0], leafA, leafB, [0, 0, 0, 0]);
    }
    const leaves = sp.leaves ?? 2;
    const ls = sp.leafScale ?? 1;
    const lf = LEAF_FORM[sp.id] ?? LEAF_FORM.default;
    const la = leafA.clone().multiply(new Color(...lf.tone));
    const lb = leafB.clone().multiply(new Color(...lf.tone));
    for (let l = 0; l < leaves; l++) {
      const yaw = f.rot + l * 2.4 + (rand() - 0.5) * 0.8;
      const ang = LEAF.angle * lf.angle * (0.75 + rand() * 0.45);
      const at = 0.1 + (l / Math.max(1, leaves)) * 0.62 + rand() * 0.06; // leaves all the way up the stem, not just at the foot
      put(yaw, 0, at, KIND.leaf, [lf.len * ls * (0.8 + rand() * 0.45), lf.width * Math.sqrt(ls), LEAF.cup, LEAF.curl * lf.curl], [ang, ang, lf.pow, 0], la, lb, [0, 0, lf.edge, 0]);
    }
  });
  pg.setAttribute('aFlower', IA(aFlower, 1));
  pg.setAttribute('aBase', IA(aBase, 3));
  pg.setAttribute('aMeta', IA(aMeta, 4));
  pg.setAttribute('aSlot', IA(aSlot, 4));
  pg.setAttribute('aShape', IA(aShape, 4));
  pg.setAttribute('aOpen', IA(aOpen, 4));
  pg.setAttribute('aLayer', IA(aLayer, 4));
  pg.setAttribute('aColA', IA(aColA, 3));
  pg.setAttribute('aColB', IA(aColB, 3));
  pg.setAttribute('aStyle', IA(aStyle, 4));
  pg.instanceCount = count;

  const perFlower = (template) => {
    const g = new InstancedBufferGeometry();
    g.index = template.index;
    g.setAttribute('position', template.attributes.position);
    if (template.attributes.normal) g.setAttribute('normal', template.attributes.normal);
    const fl = new Float32Array(N);
    const base = new Float32Array(N * 3);
    const meta = new Float32Array(N * 4);
    flowers.forEach((f, i) => {
      fl[i] = i;
      base.set([f.x, f.y, f.z], i * 3);
      meta.set([f.stemH, f.phase, f.scale, f.tilt], i * 4);
    });
    g.setAttribute('aFlower', IA(fl, 1));
    g.setAttribute('aBase', IA(base, 3));
    g.setAttribute('aMeta', IA(meta, 4));
    g.instanceCount = N;
    return g;
  };
  const sg = perFlower(new CylinderGeometry(1, 1, 1, 5, 8, true).translate(0, 0.5, 0));
  const cg = perFlower(new IcosahedronGeometry(1, 2));
  const color = new Float32Array(N * 3);
  const center = new Float32Array(N * 4);
  const nods = new Float32Array(N);
  flowers.forEach((f, i) => {
    const sp = SPECIES[f.s];
    const c = linear(sp.center);
    color.set([c.r, c.g, c.b], i * 3);
    if (hasPhoto(f.s) && !sp.spike) {
      // A bud (w = 2) tinted at its tip with the flower's own colour.
      const tipC = linear((sp.variants[f.v] ?? sp.variants[0])[2]);
      color.set([tipC.r, tipC.g, tipC.b], i * 3);
      center.set([0.009 + sp.len * 0.05, 0, 0, 2], i * 4);
    } else {
      center.set([hasPhoto(f.s) ? 0 : sp.centerSize, sp.glow ?? 0, sp.faceSun ? 1 : 0, sp.seeds ? 1 : 0], i * 4);
    }
    nods[i] = sp.faceSun ? 1.05 : 0.18 + mulberry32(f.seed * 7919 + f.s * 31 + 1)() * 0.22;
  });
  cg.setAttribute('aColor', IA(color, 3));
  cg.setAttribute('aCenter', IA(center, 4));
  cg.setAttribute('aNod', IA(nods, 1));

  // Soil discs for planted flowers only.
  const planted = flowers.filter((f) => f.t != null);
  const disc = new CircleGeometry(1, 18);
  const soil = new InstancedBufferGeometry();
  soil.index = disc.index;
  soil.setAttribute('position', disc.attributes.position);
  const sb = new Float32Array(Math.max(1, planted.length) * 3);
  const ss = new Float32Array(Math.max(1, planted.length));
  planted.forEach((f, i) => { sb.set([f.x, f.y, f.z], i * 3); ss[i] = 0.2 + (SPECIES[f.s].faceSun ? 0.08 : 0); });
  soil.setAttribute('aBase', IA(sb, 3));
  soil.setAttribute('aSize', IA(ss, 1));
  soil.instanceCount = planted.length;
  // The same petals with far fewer vertices, drawn for flowers further from the eye.
  const lowPlane = new PlaneGeometry(1, 1, 2, 4);
  const pgl = new InstancedBufferGeometry();
  pgl.index = lowPlane.index;
  pgl.setAttribute('position', lowPlane.attributes.position);
  pgl.setAttribute('uv', lowPlane.attributes.uv);
  for (const [name, attr] of Object.entries(pg.attributes)) if (name !== 'position' && name !== 'uv') pgl.setAttribute(name, attr);
  pgl.instanceCount = count;
  // Photo heads.
  const ph = perFlower(new PlaneGeometry(1, 1));
  const cell = new Float32Array(N * 4);
  const tint = new Float32Array(N * 4);
  const size = new Float32Array(N);
  const face = new Float32Array(N);
  flowers.forEach((f, i) => {
    const sp = SPECIES[f.s];
    face[i] = sp.faceSun ? 2 : OPEN_FACED.has(sp.id) ? 1 : 0;
    const pick = photoFor(f.s, f.v, mulberry32(f.seed * 131 + f.s * 7 + 3));
    if (!pick) return; // size 0 hides it
    cell.set([pick.cell, pick.w, pick.h, sp.spike ? 1 : sp.glow ? 2 : 0], i * 4);
    tint.set([...pick.tint, pick.mix], i * 4);
    const across = sp.spike ? f.stemH * 0.55 / pick.h : 2 * sp.len * (sp.layers > 2 ? 0.9 : 1.05) / Math.max(Math.abs(pick.w), pick.h);
    size[i] = across * f.scale * (PHOTO_SCALE[sp.id] ?? 1);
  });
  ph.setAttribute('aCell', IA(cell, 4));
  ph.setAttribute('aTint', IA(tint, 4));
  ph.setAttribute('aSize', IA(size, 1));
  ph.setAttribute('aFace', IA(face, 1));
  return { pg, pgl, sg, cg, soil, ph };
}

// ── Component ──────────────────────────────────────────────────────────────────────────────

const proj = new Vector3();

export default function Flowers({ wildCount = 700 }) {
  const plants = useStore((s) => s.plants);
  const visiting = useStore((s) => s.visiting);
  const growMode = useStore((s) => s.growMode);

  // The wild meadow and the planted flowers are separate sets: planting, watering or digging
  // only rebuilds the (small) planted set, never the thousands of wild flowers.
  const wild = useMemo(() => makeWildFlowers(wildCount), [wildCount]);
  const list = visiting ? visiting.plants : plants;
  const planted = useMemo(() => plantedRecords(list), [list]);
  env.flowers = useMemo(() => [...wild, ...planted], [wild, planted]); // the constellation lifts its petals from these

  return (
    <group>
      <FlowerSet flowers={wild} growMode={growMode} visiting={!!visiting} />
      {planted.length > 0 && <FlowerSet flowers={planted} growMode={growMode} visiting={!!visiting} />}
    </group>
  );
}

function FlowerSet({ flowers, growMode, visiting }) {
  const camera = useThree((s) => s.camera);
  // Geometry depends only on what grows where. Watering changes just the planting time, which
  // is read every frame, so it doesn't rebuild anything.
  const layout = useMemo(() => flowers.map(layoutKey).join('|'), [flowers]);

  const state = useRef({ open: new Float32Array(0), brush: new Float32Array(0), keys: [], lastChime: 0 });
  const { pg, pgl, sg, cg, soil, ph, tex } = useMemo(() => {
    const geos = buildGeometries(flowers);
    const H = Math.max(1, Math.ceil(flowers.length / DATA_W));
    const t = new DataTexture(new Float32Array(DATA_W * H * 4), DATA_W, H, RGBAFormat, FloatType);
    t.minFilter = NearestFilter;
    t.magFilter = NearestFilter;
    t.needsUpdate = true;
    // Carry each flower's openness over by where it stands, so planting or digging doesn't
    // snap the others shut or hand one flower's state to its neighbour.
    const st = state.current;
    const prev = new Map(st.keys.map((k, i) => [k, i]));
    const keys = flowers.map(layoutKey);
    const open = new Float32Array(flowers.length).fill(-1);
    const brush = new Float32Array(flowers.length);
    keys.forEach((k, i) => {
      const j = prev.get(k);
      if (j !== undefined) { open[i] = st.open[j]; brush[i] = st.brush[j]; }
    });
    st.open = open;
    st.brush = brush;
    st.keys = keys;
    return { ...geos, tex: t };
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { pg.dispose(); pgl.dispose(); sg.dispose(); cg.dispose(); soil.dispose(); ph.dispose(); tex.dispose(); }, [pg, pgl, sg, cg, soil, ph, tex]);

  const mats = useMemo(() => {
    const b0 = BUD_CELLS[0] ?? [0, 1, 1];
    const b1 = BUD_CELLS[1] ?? b0;
    const shared = {
      ...U, uData: { value: null }, uDataW: { value: DATA_W }, uLodNear: { value: 9 }, uLodFar: { value: 34 },
      uPhoto: { value: photoTexture() }, uAtlas: { value: [PHOTO_COLS, PHOTO_ROWS] },
      uBud0: { value: b0 }, uBud1: { value: b1 }, uBudMean: { value: BUD_MEAN }, uBudOn: { value: BUD_CELLS.length ? 1 : 0 },
    };
    return {
      shared,
      petal: new ShaderMaterial({ uniforms: shared, vertexShader: petalVert, fragmentShader: petalFrag, side: DoubleSide, defines: { LOD_NEAR: '' } }),
      petalFar: new ShaderMaterial({ uniforms: shared, vertexShader: petalVert, fragmentShader: petalFrag, side: DoubleSide }),
      stem: new ShaderMaterial({ uniforms: shared, vertexShader: stemVert, fragmentShader: stemFrag }),
      center: new ShaderMaterial({ uniforms: shared, vertexShader: centerVert, fragmentShader: centerFrag }),
      photo: new ShaderMaterial({
        uniforms: { ...shared, uPhoto: { value: photoTexture() }, uAtlas: { value: [PHOTO_COLS, PHOTO_ROWS] } },
        vertexShader: photoVert, fragmentShader: photoFrag, side: DoubleSide,
      }),
      soil: new ShaderMaterial({
        uniforms: shared, vertexShader: soilVert, fragmentShader: soilFrag,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      }),
    };
  }, []);
  mats.shared.uData.value = tex;

  useFrame(() => {
    const dt = env.dt;
    const st = state.current;
    const data = tex.image.data;
    const now = Date.now();
    const growMs = GROW_MS[growMode];
    const dayOpen = smoothstep(-3, 8, env.sunElev);
    const rainClose = 1 - env.weather.rain * 0.4;
    const b = env.brush;
    const visitingNow = visiting;

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const sp = SPECIES[f.s];
      let g = 1;
      if (f.t != null && !visitingNow && f.t > 0) g = Math.pow(clamp((now - f.t) / growMs, 0, 1), 0.45);
      const maxOpen = smoothstep(0.7, 1, g);
      let natural = 1;
      if (sp.night) natural = 1 - dayOpen;
      else if (sp.closes) natural = dayOpen;
      else natural = 0.82 + 0.18 * dayOpen;
      natural *= rainClose;

      let brush = 0;
      if (b.active) {
        const dx = f.x - b.x;
        const dz = f.z - b.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < b.r * b.r) brush = 1 - Math.sqrt(d2) / b.r;
      }
      st.brush[i] += (brush - st.brush[i]) * (1 - Math.exp(-dt * 6));
      const woken = st.brush[i] > 0.02 ? 0.65 + 0.35 * st.brush[i] : 0;
      const target = Math.max(natural, woken) * maxOpen;
      let o = st.open[i];
      if (o < 0) o = target;
      const before = o;
      o += (target - o) * (1 - Math.exp(-dt * (target > o ? 3.5 : 0.5)));
      st.open[i] = o;

      if (brush > 0 && before < 0.7 && o >= 0.7 && env.time - st.lastChime > 0.09) {
        st.lastChime = env.time;
        proj.set(f.x, f.y + f.stemH, f.z).project(camera);
        audio.chime(sp.note, clamp(proj.x, -1, 1));
      }
      data[i * 4] = o;
      data[i * 4 + 1] = g;
      data[i * 4 + 2] = st.brush[i];
    }
    tex.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={soil} material={mats.soil} frustumCulled={false} renderOrder={1} />
      <mesh geometry={sg} material={mats.stem} frustumCulled={false} />
      <mesh geometry={pg} material={mats.petal} frustumCulled={false} />
      <mesh geometry={pgl} material={mats.petalFar} frustumCulled={false} />
      <mesh geometry={cg} material={mats.center} frustumCulled={false} />
      <mesh geometry={ph} material={mats.photo} frustumCulled={false} />
    </group>
  );
}
