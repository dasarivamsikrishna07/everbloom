import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three';
import { heightAt } from '../lib/terrain.js';
import { fbm } from '../lib/noise.js';
import { mulberry32, smoothstep } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { gardenAt, onPath } from '../lib/garden.js';

// Grass grown in tufts: thin curved blades, packed thickly where you stand and thinning up
// the hills. The garden path is a mown lawn with stripes; between flowers grows leafy cover.
const SEGMENTS = 6;

const vert = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aParams; // height, yaw, phase, tint
attribute vec3 aShape;  // lean, width, mown stripe
varying float vY;
varying float vTint;
varying float vStripe;
varying vec3 vW;
varying vec3 vN;
varying float vSide;
${WIND}
void main() {
  float camD = distance(aOffset, cameraPosition);
  if (camD > 75.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // the hills' colour carries it from here
  float y = position.y;
  float side = position.x;
  float h = aParams.x * (1.0 - smoothstep(55.0, 75.0, camD));
  float c = cos(aParams.y);
  float s = sin(aParams.y);
  float lean = aShape.x;
  float width = aShape.y * (1.0 - pow(y, 1.4) * 0.92);
  // The blade arcs forward as it rises; taller ones bend over more.
  float bend = lean * y * y;
  vec3 local = vec3(side * width, h * y * (1.0 - bend * 0.35), h * bend * 0.75);
  vec3 p = vec3(local.x * c - local.z * s, local.y, local.x * s + local.z * c);
  vec3 wp = aOffset + p + windOffset(aOffset, aParams.z) * h * y * y * 1.4;
  // Normal: across the blade face, tipped toward the sky so lawns light softly.
  vec3 face = normalize(vec3(-s, 0.0, c) * (1.0 - bend) + vec3(0.0, 1.0, 0.0) * (0.35 + bend));
  vN = normalize(face + vec3(c, 0.0, s) * side * 0.35);
  vY = y;
  vTint = aParams.w;
  vStripe = aShape.z;
  vW = wp;
  vSide = side;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const frag = /* glsl */ `
varying float vY;
varying float vTint;
varying float vStripe;
varying vec3 vW;
varying vec3 vN;
varying float vSide;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 fresh = vec3(0.10, 0.27, 0.035);
  vec3 yellowish = vec3(0.26, 0.36, 0.06);
  vec3 straw = vec3(0.45, 0.40, 0.17);
  vec3 tip = vTint < 0.7 ? mix(fresh, yellowish, vTint / 0.7) : mix(yellowish, straw, (vTint - 0.7) / 0.3);
  vec3 base = vec3(0.012, 0.03, 0.008);
  vec3 alb = mix(base, tip, smoothstep(0.0, 0.85, vY));
  alb *= 1.0 + vStripe * 0.07 * step(0.5, abs(vStripe)); // faint mown stripes
  // Mown lawn stands upright and catches full sun, which read as flat neon green. Real lawn is
  // deeper and a little blue-grey next to flowers, so tone it down.
  float mown = step(0.5, abs(vStripe));
  // In the beds the cover sits in the shade of the flowers: deeper, bluer green, like foliage.
  float bedCover = step(0.1, abs(vStripe)) * (1.0 - mown);
  alb = mix(alb, alb * vec3(0.55, 0.68, 0.6), bedCover);
  alb = mix(alb, mix(vec3(dot(alb, vec3(0.3, 0.59, 0.11))), alb, 0.78) * 0.7, mown);
  alb *= 0.92 + 0.16 * abs(vSide);                     // a little midrib
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  vec3 col = shade(alb, n, vW, 0.6, 1.1 * vY);
  vec3 V = normalize(cameraPosition - vW);
  col += tip * uSunColor * pow(max(dot(-V, uSunDir), 0.0), 3.0) * 0.55 * vY * gSunVis; // glow when backlit
  col *= mix(0.28, 1.0, smoothstep(0.0, 0.7, vY));    // dense grass shades its own base
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

function bladeGeometry() {
  const verts = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const y = i / SEGMENTS;
    verts.push(-1, y, 0, 1, y, 0);
  }
  verts.push(0, 1, 0);
  const idx = [];
  for (let i = 0; i < SEGMENTS - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const last = (SEGMENTS - 1) * 2;
  idx.push(last, last + 1, SEGMENTS * 2);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
  g.setIndex(idx);
  return g;
}

// Where grass is planted: most of it close to the garden, the rest thinning out to the hills.
const NEAR_CENTRE = [0, 0];
function tuftSpot(rand) {
  if (rand() < 0.8) {
    const r = Math.sqrt(rand()) * 30;
    const a = rand() * Math.PI * 2;
    return [NEAR_CENTRE[0] + Math.cos(a) * r, NEAR_CENTRE[1] + Math.sin(a) * r];
  }
  const r = 20 + Math.pow(rand(), 0.8) * 62;
  const a = rand() * Math.PI * 2;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

export default function Grass({ count = 60000 }) {
  const geometry = useMemo(() => {
    const blade = bladeGeometry();
    const g = new InstancedBufferGeometry();
    g.index = blade.index;
    g.setAttribute('position', blade.attributes.position);
    const offsets = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);
    const shape = new Float32Array(count * 3);
    const rand = mulberry32(42);
    let n = 0;
    let guard = 0;
    while (n < count && guard++ < count * 4) {
      const [tx, tz] = tuftSpot(rand);
      const r = Math.hypot(tx, tz);
      if (r > 84) continue;
      const mown = onPath(tx, tz);
      const plan = mown ? null : gardenAt(tx, tz);
      const patch = fbm(tx * 0.09 + 2, tz * 0.09 - 6, 3) * 0.5 + 0.5;
      // Tuft height: a mown lawn on the path, leafy cover among flowers, meadow grass elsewhere.
      let tuftH = mown ? 0.045 + rand() * 0.025 : plan?.bed ? 0.16 + rand() * 0.14 : 0.22 + patch * 0.32 + rand() * 0.12;
      tuftH *= 1 - smoothstep(40, 80, r) * 0.35;
      const blades = mown ? 14 + Math.floor(rand() * 10) : 12 + Math.floor(rand() * 12);
      const spread = mown ? 0.16 : 0.13;
      // aShape.z: ±1 mown stripe, 0.3 leafy cover under the flowers in a bed, 0 meadow.
      const stripe = mown ? (Math.floor((tz + 100) / 1.1) % 2 ? 1 : -1) : plan?.bed ? 0.3 : 0;
      for (let b = 0; b < blades && n < count; b++) {
        const ba = rand() * Math.PI * 2;
        const bd = Math.sqrt(rand()) * spread;
        const x = tx + Math.cos(ba) * bd;
        const z = tz + Math.sin(ba) * bd;
        offsets.set([x, heightAt(x, z) - 0.02, z], n * 3);
        let tint = fbm(x * 0.04, z * 0.04, 2) * 0.5 + 0.3 + (rand() - 0.5) * 0.45 + (rand() < 0.07 ? 0.45 : 0);
        if (mown) tint = 0.04 + rand() * 0.16; // freshly mown: even and green, no dry tips
        params.set([tuftH * (0.55 + rand() * 0.6), ba + (rand() - 0.5) * 1.0 - Math.PI / 2, rand() * 6.283, Math.min(1, Math.max(0, tint))], n * 4);
        shape.set([mown ? 0.1 : 0.15 + rand() * 0.6, mown ? 0.007 : 0.007 + rand() * 0.008, stripe], n * 3);
        n++;
      }
    }
    g.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 3));
    g.setAttribute('aParams', new InstancedBufferAttribute(params, 4));
    g.setAttribute('aShape', new InstancedBufferAttribute(shape, 3));
    g.instanceCount = n;
    return g;
  }, [count]);

  const material = useMemo(
    () => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, side: DoubleSide }),
    [],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
