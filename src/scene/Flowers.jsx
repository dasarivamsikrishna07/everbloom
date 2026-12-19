import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color, CylinderGeometry, DataTexture, DoubleSide, FloatType, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedBufferGeometry, NearestFilter, PlaneGeometry, RGBAFormat,
  ShaderMaterial, Vector3,
} from 'three';
import { SPECIES, LEAF } from '../lib/species.js';
import { heightAt, WORLD } from '../lib/terrain.js';
import { fbm } from '../lib/noise.js';
import { clamp, lerp, mulberry32, smoothstep } from '../lib/random.js';
import { env, U } from '../state/env.js';
import { GROW_MS, useStore } from '../state/store.js';
import { FLOWER_DATA, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { audio } from '../audio/engine.js';

const DATA_W = 64;

// ── Shaders ────────────────────────────────────────────────────────────────────────────────

// Where on the (wind-bent) stem a point at fraction `s` of the height sits.
const STEM = /* glsl */ `
vec3 stemPoint(vec3 base, float stemH, float phase, float s) {
  return base + vec3(0.0, stemH * s, 0.0) + windOffset(base, phase) * stemH * s * s;
}
float grownStem(float g) { return g <= 0.0 ? 0.0 : mix(0.06, 1.0, smoothstep(0.0, 0.6, g)); }
`;

const petalVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;   // stemH, phase, scale, tiltSeed
attribute vec3 aSlot;   // yaw around the head, layer, anchor (1 = head, <1 = leaf on the stem)
attribute vec4 aShape;  // length, width, cup, curl
attribute vec3 aOpen;   // closed angle, open angle, width power
attribute vec3 aColA;
attribute vec3 aColB;
attribute vec2 aStyle;  // pattern, glow
varying vec2 vUv;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vN;
varying vec3 vW;
varying vec2 vStyle;
varying float vOpen;
varying float vBrush;
varying float vLeaf;
${WIND}
${FLOWER_DATA}
${STEM}
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }

void main() {
  vec4 fd = flowerData(aFlower);
  float open = fd.r;
  float g = fd.g;
  float isLeaf = step(aSlot.z, 0.99);
  float stemH = aMeta.x * grownStem(g);
  vec3 anchor = stemPoint(aBase, stemH, aMeta.y, aSlot.z);
  float grow = mix(smoothstep(0.3, 0.75, g), smoothstep(0.08, 0.5, g), isLeaf) * aMeta.z;

  float layer = aSlot.y;
  float lScale = 1.0 - layer * 0.2;
  float o = clamp(open * (1.0 - layer * 0.28), 0.0, 1.0);
  float theta0 = mix(aOpen.x, aOpen.y, o) + layer * -0.05;
  float curl = aShape.w * mix(mix(0.25, 1.0, o), 1.0, isLeaf);

  float u = uv.x - 0.5;
  float v = uv.y;
  float len = aShape.x * lScale;
  float w = aShape.y * lScale * sqrt(max(sin(3.14159265 * pow(v, aOpen.z)), 0.0));

  // Integrate a petal whose angle from vertical grows linearly along its length.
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
  float r0 = mix(0.012, 0.004, isLeaf);
  vec3 N = vec3(0.0, -sin(th), cos(th));
  vec3 p = vec3(u * w, yL * len, zL * len + r0);
  float cup = aShape.z;
  p -= N * (u * u * 4.0 * cup * w);
  vec3 n = normalize(N + vec3(8.0 * u * cup * sign(w + 1e-5), 0.0, 0.0) * 0.5);

  // Each head nods a little in its own direction (leaves don't).
  float tilt = (1.0 - isLeaf) * 0.32;
  float ts = aMeta.w;
  p = rotZ(rotX(p, sin(ts) * tilt), cos(ts) * tilt);
  n = rotZ(rotX(n, sin(ts) * tilt), cos(ts) * tilt);
  p = rotY(p, aSlot.x);
  n = rotY(n, aSlot.x);

  vec3 wp = anchor + p * grow;
  vUv = uv;
  vColA = aColA;
  vColB = aColB;
  vN = n;
  vW = wp;
  vStyle = aStyle;
  vOpen = o;
  vBrush = fd.b;
  vLeaf = isLeaf;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (grow < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const petalFrag = /* glsl */ `
uniform float uDay;
varying vec2 vUv;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vN;
varying vec3 vW;
varying vec2 vStyle;
varying float vOpen;
varying float vBrush;
varying float vLeaf;
${LIGHT}
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  float u = vUv.x - 0.5;
  float v = vUv.y;
  float pattern = vStyle.x;

  // Fringed tips: cut little teeth into the end of the petal.
  if (pattern > 1.5 && pattern < 2.5 && v > 0.78) {
    float teeth = abs(fract(vUv.x * 4.0) - 0.5) * 2.0;
    if (v > 0.78 + teeth * 0.2) discard;
  }

  vec3 col = mix(vColA, vColB, smoothstep(0.05, 0.95, v));
  col *= mix(0.55, 1.0, smoothstep(0.0, 0.3, v));            // darker throat
  col *= 0.86 + 0.14 * (1.0 - abs(u) * 2.0);                 // soft edges
  if (pattern > 2.5) col *= 1.0 - 0.12 * smoothstep(0.75, 1.0, cos(u * 46.0)) * (1.0 - v); // veins
  if (pattern > 0.5 && pattern < 1.5 && v > 0.12 && v < 0.55) { // freckles
    vec2 cell = floor(vUv * vec2(9.0, 18.0));
    if (h21(cell) > 0.72 && length(fract(vUv * vec2(9.0, 18.0)) - 0.5) < 0.3) col *= vec3(0.55, 0.22, 0.3);
  }

  bool inner = !gl_FrontFacing;
  vec3 n = normalize(inner ? -vN : vN);
  if (!inner && vLeaf < 0.5) col = mix(col, col * vec3(0.7, 0.85, 0.6), (1.0 - vOpen) * 0.5 * (1.0 - v));

  vec3 lit = shade(col, n, vW, 0.45, 0.9);
  float night = 1.0 - uDay;
  lit += vColB * vStyle.y * night * (0.35 + 0.65 * vOpen) * (0.6 + 0.4 * v);   // Moonflower glow
  lit += col * vBrush * 0.18;                                                    // woken by the pointer
  lit = fogged(lit, vW);
  gl_FragColor = vec4(lit, 1.0);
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
  float g = flowerData(aFlower).g;
  float s = position.y;
  float stemH = aMeta.x * grownStem(g);
  float radius = mix(0.009, 0.005, s) * aMeta.z;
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
void main() {
  vec3 alb = mix(vec3(0.03, 0.07, 0.02), vec3(0.12, 0.25, 0.06), vS);
  vec3 col = fogged(shade(alb, normalize(vN), vW, 0.5, 0.4), vW);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

const centerVert = /* glsl */ `
attribute float aFlower;
attribute vec3 aBase;
attribute vec4 aMeta;
attribute vec3 aColor;
attribute vec2 aCenter; // size, glow
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vOpen;
${WIND}
${FLOWER_DATA}
${STEM}
void main() {
  vec4 fd = flowerData(aFlower);
  float g = fd.g;
  float stemH = aMeta.x * grownStem(g);
  vec3 head = stemPoint(aBase, stemH, aMeta.y, 1.0);
  float grow = smoothstep(0.3, 0.75, g) * aMeta.z;
  vec3 wp = head + position * vec3(1.0, 0.5, 1.0) * aCenter.x * grow + vec3(0.0, 0.006, 0.0) * grow;
  vN = normalize(position);
  vW = wp;
  vC = aColor;
  vGlow = aCenter.y;
  vOpen = fd.r;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (grow < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const centerFrag = /* glsl */ `
uniform float uDay;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vOpen;
${LIGHT}
void main() {
  vec3 col = shade(vC, normalize(vN), vW, 0.3, 0.2);
  col += vC * vGlow * (1.0 - uDay) * vOpen * 1.4;
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

// ── Flower records ─────────────────────────────────────────────────────────────────────────

function pickSpecies(rand, x, z) {
  const field = fbm(x * 0.05 - 7, z * 0.05 + 2, 2) * 0.5 + 0.5;
  let s = Math.floor(field * SPECIES.length * 1.4) % SPECIES.length;
  if (rand() < 0.28) s = Math.floor(rand() * SPECIES.length);
  if (SPECIES[s].night && rand() < 0.45) s = Math.floor(rand() * (SPECIES.length - 1));
  return s;
}

export function makeWildFlowers(count, seed = 7) {
  const rand = mulberry32(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const r = Math.pow(rand(), 0.72) * WORLD.meadowRadius;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const density = fbm(x * 0.07 + 11, z * 0.07 - 4, 3) * 0.5 + 0.5;
    if (rand() > density * 1.5 - 0.15) continue;
    const s = pickSpecies(rand, x, z);
    out.push(flowerRecord(s, x, z, rand, null));
  }
  return out;
}

function flowerRecord(s, x, z, rand, plantedAt) {
  const sp = SPECIES[s];
  return {
    s, x, z, y: heightAt(x, z),
    scale: (plantedAt == null ? 1.6 : 1.85) * (0.85 + rand() * 0.4),
    stemH: lerp(sp.stem[0], sp.stem[1], rand()),
    phase: rand() * 6.283,
    tilt: rand() * 6.283,
    rot: rand() * 6.283,
    t: plantedAt,
  };
}

export function plantedRecords(plants) {
  return plants.map((p, i) => {
    const rand = mulberry32(Math.round(p.x * 1000) * 31 + Math.round(p.z * 1000) * 17 + i);
    return flowerRecord(p.s, p.x, p.z, rand, p.t ?? 0);
  });
}

const linear = (hex) => new Color(hex); // three converts sRGB hex → linear

function buildGeometries(flowers) {
  const petalCount = flowers.reduce((n, f) => n + SPECIES[f.s].petals * SPECIES[f.s].layers + 2, 0);
  const N = flowers.length;

  // Petals + leaves.
  const plane = new PlaneGeometry(1, 1, 2, 7);
  const pg = new InstancedBufferGeometry();
  pg.index = plane.index;
  pg.setAttribute('position', plane.attributes.position);
  pg.setAttribute('uv', plane.attributes.uv);
  const A = (size) => new Float32Array(petalCount * size);
  const aFlower = A(1), aBase = A(3), aMeta = A(4), aSlot = A(3), aShape = A(4), aOpen = A(3), aColA = A(3), aColB = A(3), aStyle = A(2);
  const leafA = linear(LEAF.base);
  const leafB = linear(LEAF.tip);
  let k = 0;
  flowers.forEach((f, i) => {
    const sp = SPECIES[f.s];
    const ca = linear(sp.base);
    const cb = linear(sp.tip);
    const rand = mulberry32(i * 7919 + f.s);
    const put = (yaw, layer, anchorS, shape, open, a, b, style) => {
      aFlower[k] = i;
      aBase.set([f.x, f.y, f.z], k * 3);
      aMeta.set([f.stemH, f.phase, f.scale, f.tilt], k * 4);
      aSlot.set([yaw, layer, anchorS], k * 3);
      aShape.set(shape, k * 4);
      aOpen.set(open, k * 3);
      aColA.set([a.r, a.g, a.b], k * 3);
      aColB.set([b.r, b.g, b.b], k * 3);
      aStyle.set(style, k * 2);
      k++;
    };
    for (let L = 0; L < sp.layers; L++) {
      for (let p = 0; p < sp.petals; p++) {
        const yaw = f.rot + ((p + (L % 2) * 0.5) / sp.petals) * Math.PI * 2 + (rand() - 0.5) * 0.12;
        const lenJ = 1 + (rand() - 0.5) * 0.12;
        put(yaw, L, 1, [sp.len * lenJ, sp.width, sp.cup, sp.curl], [sp.closed, sp.open, sp.pow], ca, cb, [sp.pattern, sp.glow]);
      }
    }
    for (let l = 0; l < 2; l++) {
      const yaw = f.rot + l * Math.PI + (rand() - 0.5) * 1.2;
      const ang = LEAF.angle * (0.8 + rand() * 0.4);
      put(yaw, 0, 0.18 + l * 0.2 + rand() * 0.08, [LEAF.len * (0.8 + rand() * 0.5), LEAF.width, LEAF.cup, LEAF.curl], [ang, ang, LEAF.pow], leafA, leafB, [0, 0]);
    }
  });
  const IA = (arr, size) => new InstancedBufferAttribute(arr, size);
  pg.setAttribute('aFlower', IA(aFlower, 1));
  pg.setAttribute('aBase', IA(aBase, 3));
  pg.setAttribute('aMeta', IA(aMeta, 4));
  pg.setAttribute('aSlot', IA(aSlot, 3));
  pg.setAttribute('aShape', IA(aShape, 4));
  pg.setAttribute('aOpen', IA(aOpen, 3));
  pg.setAttribute('aColA', IA(aColA, 3));
  pg.setAttribute('aColB', IA(aColB, 3));
  pg.setAttribute('aStyle', IA(aStyle, 2));
  pg.instanceCount = petalCount;

  // Stems and centres: one instance per flower.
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
  const stemTemplate = new CylinderGeometry(1, 1, 1, 4, 6, true).translate(0, 0.5, 0);
  const sg = perFlower(stemTemplate);
  const cg = perFlower(new IcosahedronGeometry(1, 1));
  const color = new Float32Array(N * 3);
  const center = new Float32Array(N * 2);
  flowers.forEach((f, i) => {
    const sp = SPECIES[f.s];
    const c = linear(sp.center);
    color.set([c.r, c.g, c.b], i * 3);
    center.set([sp.centerSize, sp.glow], i * 2);
  });
  cg.setAttribute('aColor', IA(color, 3));
  cg.setAttribute('aCenter', IA(center, 2));
  return { pg, sg, cg };
}

// ── Component ──────────────────────────────────────────────────────────────────────────────

const proj = new Vector3();

export default function Flowers({ wildCount = 700 }) {
  const plants = useStore((s) => s.plants);
  const visiting = useStore((s) => s.visiting);
  const growMode = useStore((s) => s.growMode);
  const camera = useThree((s) => s.camera);

  const wild = useMemo(() => makeWildFlowers(wildCount), [wildCount]);
  const flowers = useMemo(() => [...wild, ...plantedRecords(visiting ? visiting.plants : plants)], [wild, plants, visiting]);
  env.flowers = flowers; // the constellation lifts its petals from these

  const state = useRef({ open: new Float32Array(0), brush: new Float32Array(0), lastChime: 0 });
  const { pg, sg, cg, tex } = useMemo(() => {
    const geos = buildGeometries(flowers);
    const H = Math.max(1, Math.ceil(flowers.length / DATA_W));
    const data = new Float32Array(DATA_W * H * 4);
    const t = new DataTexture(data, DATA_W, H, RGBAFormat, FloatType);
    t.minFilter = NearestFilter;
    t.magFilter = NearestFilter;
    t.needsUpdate = true;
    // Keep openness for flowers that already existed so planting doesn't snap the meadow shut.
    const prev = state.current.open;
    const open = new Float32Array(flowers.length);
    open.set(prev.subarray(0, Math.min(prev.length, open.length)));
    if (prev.length === 0) open.fill(-1); // first build: start at the natural openness
    state.current.open = open;
    state.current.brush = new Float32Array(flowers.length);
    return { ...geos, tex: t };
  }, [flowers]);

  useEffect(() => () => { pg.dispose(); sg.dispose(); cg.dispose(); tex.dispose(); }, [pg, sg, cg, tex]);

  const mats = useMemo(() => {
    const shared = { ...U, uData: { value: null }, uDataW: { value: DATA_W } };
    return {
      shared,
      petal: new ShaderMaterial({ uniforms: shared, vertexShader: petalVert, fragmentShader: petalFrag, side: DoubleSide }),
      stem: new ShaderMaterial({ uniforms: shared, vertexShader: stemVert, fragmentShader: stemFrag }),
      center: new ShaderMaterial({ uniforms: shared, vertexShader: centerVert, fragmentShader: centerFrag }),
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
    const rainClose = 1 - env.weather.rain * 0.45;
    const b = env.brush;
    const visitingNow = !!visiting;

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const sp = SPECIES[f.s];
      let g = 1;
      if (f.t != null && !visitingNow && f.t > 0) g = Math.pow(clamp((now - f.t) / growMs, 0, 1), 0.45);
      const maxOpen = smoothstep(0.7, 1, g);
      const natural = (sp.night ? 1 - dayOpen : dayOpen) * rainClose;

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

      // A soft chime when the pointer wakes a closed flower.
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
      <mesh geometry={sg} material={mats.stem} frustumCulled={false} />
      <mesh geometry={pg} material={mats.petal} frustumCulled={false} />
      <mesh geometry={cg} material={mats.center} frustumCulled={false} />
    </group>
  );
}
