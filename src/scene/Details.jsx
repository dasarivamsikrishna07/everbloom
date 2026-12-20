import { useMemo } from 'react';
import {
  Color, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry,
  PlaneGeometry, ShaderMaterial,
} from 'three';
import { heightAt } from '../lib/terrain.js';
import { PLAN } from '../lib/garden.js';
import { mulberry32 } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Small things that make a garden look tended: rounded edging stones along both paths,
// petals fallen on the lawn, and a few petals drifting on the wind by day.

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const PETAL_COLOURS = ['#f3c6cf', '#ffffff', '#e89aac', '#f6dfe2', '#d9b3e6', '#ffd7c2', '#c9435a'];

// ── Edging stones ──────────────────────────────────────────────────────────────────────────
const stoneVert = /* glsl */ `
attribute vec4 aStone; // x, z, size, seed
attribute vec2 aSquash; // flatness, yaw
varying vec3 vN;
varying vec3 vW;
varying float vSeed;
float hs(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vSeed = aStone.w;
  // Lumpy: push each vertex in or out a little, differently for every stone.
  vec3 p = position * (0.82 + 0.3 * hs(position * 3.1 + aStone.w));
  p.y *= aSquash.x;
  float c = cos(aSquash.y), s = sin(aSquash.y);
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec3 wp = vec3(aStone.x, 0.0, aStone.y) + p * aStone.z;
  wp.y += aH;
  vW = wp;
  vN = normalize(vec3(mat2(c, -s, s, c) * normal.xz, normal.y / max(aSquash.x, 0.2)).xzy);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const stoneFrag = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying float vSeed;
${LIGHT}
${CLOUD_SHADOW}
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  gSunVis = cloudShadow(vW);
  vec3 n = normalize(vN);
  // Weathered limestone: warm grey, freckled, with moss creeping over the shaded side.
  vec3 alb = mix(vec3(0.075, 0.07, 0.062), vec3(0.15, 0.142, 0.125), fract(vSeed * 7.13)); // linear: a mid grey stone, not chalk
  alb *= 0.85 + 0.25 * h2(floor(vW.xz * 160.0));
  float moss = smoothstep(0.2, -0.4, n.y + (h2(floor(vW.xz * 30.0)) - 0.5) * 0.6);
  alb = mix(alb, vec3(0.03, 0.05, 0.016), clamp(moss + 0.25 * h2(floor(vW.xz * 45.0)), 0.0, 1.0) * 0.75);
  vec3 col = shade(alb, n, vW, 0.25, 0.0);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

function makeStones(rand) {
  const out = [];
  const P = PLAN;
  const add = (x, z, size) => out.push([x, z, size, rand() * 100, 0.6 + rand() * 0.35, rand() * 6.28]);
  // Along the main path, both sides, leaving the gap where the cross path meets it.
  for (const side of [-1, 1]) {
    for (let z = P.pathFrom - 0.2; z > P.pathTo + 0.2; z -= 0.26 + rand() * 0.08) {
      if (Math.abs(z - P.crossZ) < P.crossHalf + 0.2) continue;
      add(side * (P.pathHalf + 0.07 + (rand() - 0.5) * 0.05), z, 0.075 + rand() * 0.05);
    }
  }
  // Along the cross path.
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      for (let x = P.pathHalf + 0.25; x < P.bedOut + 0.5; x += 0.26 + rand() * 0.08) {
        add(dir * x, P.crossZ + side * (P.crossHalf + 0.07 + (rand() - 0.5) * 0.05), 0.075 + rand() * 0.05);
      }
    }
  }
  return out;
}

// ── Petals: fallen ones lie on the lawn, drifting ones ride the wind ─────────────────────────
const petalVert = /* glsl */ `
attribute vec4 aP; // x, y, z, seed
attribute vec4 aS; // size, drift (0 fallen, 1 flying), r, g
attribute float aB;
uniform float uMotion;
uniform float uDay;
varying vec3 vC;
varying vec2 vQ;
varying vec3 vW;
varying vec3 vN;
varying float vA;
${WIND}
void main() {
  vC = vec3(aS.z, aS.w, aB);
  vQ = position.xy;
  float seed = aP.w;
  vec3 c = aP.xyz;
  vec3 n = vec3(0.0, 1.0, 0.0);
  float tumble = seed * 6.28;
  vA = 1.0;
  if (aS.y > 0.5) {
    // A loop through the garden: each petal rides the wind across, falling slowly, then starts again.
    float t = uTime * uMotion * (0.05 + fract(seed * 3.3) * 0.04) + fract(seed * 7.7);
    float k = fract(t);
    vec2 w = normalize(uWind + vec2(1e-4));
    c.xz += w * (k - 0.5) * 36.0 + vec2(sin(uTime * 0.7 + seed * 9.0), cos(uTime * 0.5 + seed * 5.0)) * 0.6;
    c.y = c.y + 3.5 * (1.0 - k) + sin(uTime * 1.3 + seed * 11.0) * 0.25;
    tumble = uTime * (1.5 + fract(seed * 5.1) * 2.0) + seed * 6.28;
    n = normalize(vec3(sin(tumble), cos(tumble * 0.7), cos(tumble)));
    vA = smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.85, k) * smoothstep(0.1, 0.5, uDay) * step(0.5, uMotion); // none with reduced motion
  } else {
    n = normalize(vec3(sin(tumble) * 0.15, 1.0, cos(tumble) * 0.15));
  }
  vec3 right = normalize(cross(n, vec3(0.31, 0.0, 0.95)));
  vec3 up = cross(right, n);
  float curl = (vQ.x * vQ.x) * 0.4;
  vec3 wp = c + (right * vQ.x * 0.7 + up * vQ.y + n * curl) * aS.x;
  vW = wp;
  vN = n;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const petalFrag = /* glsl */ `
varying vec3 vC;
varying vec2 vQ;
varying vec3 vW;
varying vec3 vN;
varying float vA;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  // A rounded petal, a little narrower at its base.
  vec2 q = vQ * 2.0;
  float w = 1.0 - (q.y + 1.0) * 0.18;
  if (length(vec2(q.x / max(w, 0.2), q.y)) > 1.0) discard;
  gSunVis = cloudShadow(vW);
  vec3 alb = vC * (0.8 + 0.2 * (1.0 - length(q)));
  vec3 V = normalize(cameraPosition - vW);
  vec3 n = dot(vN, V) < 0.0 ? -vN : vN; // lit on the side you see
  vec3 col = shade(alb, n, vW, 0.7, 0.6);
  if (vA < 0.5) discard; // cut, not blended: keeps petals in the opaque pass
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

export default function Details({ flying = 140, fallen = 900 }) {
  const { stoneGeo, stoneMat, petalGeo, petalMat } = useMemo(() => {
    const rand = mulberry32(1234);
    // Stones.
    const stones = makeStones(rand);
    const ico = new IcosahedronGeometry(1, 1);
    const sg = new InstancedBufferGeometry();
    sg.index = ico.index;
    sg.setAttribute('position', ico.attributes.position);
    sg.setAttribute('normal', ico.attributes.normal);
    const aStone = new Float32Array(stones.length * 4);
    const aSquash = new Float32Array(stones.length * 2);
    const aH = new Float32Array(stones.length);
    stones.forEach(([x, z, s, seed, flat, yaw], i) => {
      aStone.set([x, z, s, seed], i * 4);
      aSquash.set([flat, yaw], i * 2);
      aH[i] = heightAt(x, z) - s * flat * 0.45; // half buried, as old edging stones are
    });
    sg.setAttribute('aStone', new InstancedBufferAttribute(aStone, 4));
    sg.setAttribute('aSquash', new InstancedBufferAttribute(aSquash, 2));
    sg.setAttribute('aH', new InstancedBufferAttribute(aH, 1));
    sg.instanceCount = stones.length;
    const sm = new ShaderMaterial({
      uniforms: U,
      vertexShader: 'attribute float aH;\n' + stoneVert,
      fragmentShader: stoneFrag,
    });

    // Petals.
    const n = flying + fallen;
    const plane = new PlaneGeometry(1, 1);
    const pg = new InstancedBufferGeometry();
    pg.index = plane.index;
    pg.setAttribute('position', plane.attributes.position);
    const aP = new Float32Array(n * 4);
    const aS = new Float32Array(n * 4);
    const aB = new Float32Array(n);
    const col = new Color();
    const P = PLAN;
    for (let i = 0; i < n; i++) {
      const fly = i < flying;
      let x;
      let z;
      if (fly) {
        x = (rand() - 0.5) * 30;
        z = 2 - rand() * 34;
      } else if (rand() < 0.7) {
        // On the main path, more near its edges where they drop from the beds.
        const e = Math.pow(rand(), 0.6);
        x = (rand() < 0.5 ? -1 : 1) * e * P.pathHalf * 1.05;
        z = P.pathFrom - rand() * (P.pathFrom - P.pathTo);
      } else {
        x = (rand() - 0.5) * 2 * (P.bedOut + 0.5);
        z = P.crossZ + (rand() - 0.5) * 2 * P.crossHalf;
      }
      const y = fly ? heightAt(x, z) + 0.6 + rand() * 1.2 : heightAt(x, z) + 0.075 + rand() * 0.03; // resting on top of the lawn
      col.set(PETAL_COLOURS[Math.floor(rand() * PETAL_COLOURS.length)]);
      aP.set([x, y, z, rand() * 100], i * 4);
      aS.set([fly ? 0.035 + rand() * 0.02 : 0.036 + rand() * 0.02, fly ? 1 : 0, col.r, col.g], i * 4);
      aB[i] = col.b;
    }
    pg.setAttribute('aP', new InstancedBufferAttribute(aP, 4));
    pg.setAttribute('aS', new InstancedBufferAttribute(aS, 4));
    pg.setAttribute('aB', new InstancedBufferAttribute(aB, 1));
    pg.instanceCount = n;
    const pm = new ShaderMaterial({
      uniforms: { ...U, uMotion: { value: reducedMotion() ? 0 : 1 } },
      vertexShader: petalVert, fragmentShader: petalFrag, side: DoubleSide,
    });
    return { stoneGeo: sg, stoneMat: sm, petalGeo: pg, petalMat: pm };
  }, [flying, fallen]);

  return (
    <group>
      <mesh geometry={stoneGeo} material={stoneMat} frustumCulled={false} />
      <mesh geometry={petalGeo} material={petalMat} frustumCulled={false} />
    </group>
  );
}
