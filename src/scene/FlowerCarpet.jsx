import { useMemo } from 'react';
import { Color, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial } from 'three';
import { SPECIES } from '../lib/species.js';
import { heightAt } from '../lib/terrain.js';
import { mulberry32, smoothstep } from '../lib/random.js';
import { fbm } from '../lib/noise.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Tens of thousands of small flower heads from the middle distance to the hills, in drifts of
// one colour, so the valley reads as a carpet of flowers. Close up they fade out and the full
// 3D flowers take over.
const vert = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aCol;
attribute vec4 aSeed; // size, form, phase, fade hash
varying vec2 vQ;
varying vec3 vC;
varying vec3 vW;
varying float vForm;
varying float vFade;
${WIND}
void main() {
  vec3 c = aPos + windOffset(aPos, aSeed.z) * 0.25;
  vec4 mv = viewMatrix * vec4(c, 1.0);
  float d = -mv.z;
  // Heads face the sky a little: squash vertically as the view flattens.
  vec3 toCam = normalize(cameraPosition - c);
  float squash = mix(0.45, 1.0, clamp(toCam.y * 2.2, 0.0, 1.0));
  mv.xy += position.xy * vec2(1.0, squash) * aSeed.x;
  vQ = position.xy;
  vC = aCol;
  vW = c;
  vForm = aSeed.y;
  vFade = smoothstep(5.0, 10.0, d) - aSeed.w * 0.999;
  gl_Position = projectionMatrix * mv;
  if (vFade < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const frag = /* glsl */ `
varying vec2 vQ;
varying vec3 vC;
varying vec3 vW;
varying float vForm;
varying float vFade;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  vec2 q = vQ * 2.0;
  float r = length(q);
  float a = atan(q.y, q.x);
  float k = vForm < 0.5 ? 5.0 : vForm < 1.5 ? 12.0 : 8.0;
  float edge = vForm < 0.5 ? 0.78 + 0.18 * cos(a * k) : 0.62 + 0.36 * abs(cos(a * k * 0.5));
  if (r > edge) discard;
  vec3 alb = vC;
  if (vForm < 0.5) alb *= 0.65 + 0.35 * smoothstep(-0.6, 1.0, sin(a * 3.0 + r * 16.0)); // swirled rosette
  else alb *= mix(0.7, 1.0, smoothstep(0.1, 0.6, r));
  if (vForm > 0.5 && r < 0.2) alb = vForm < 1.5 ? vec3(0.85, 0.55, 0.06) : vec3(0.12, 0.08, 0.04);
  gSunVis = cloudShadow(vW);
  vec3 col = shade(alb * 0.8, normalize(vec3(q * 0.35, 1.0)).xzy, vW, 0.55, 0.0);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

// Forms: 0 rosette (roses, peonies, ranunculus), 1 rayed (daisies, sunflowers, marigolds), 2 open cup.
const FORM = { rose: 0, peony: 0, ranunculus: 0, dahlia: 1, marigold: 1, daisy: 1, sunflower: 1, zinnia: 1, cornflower: 1 };
const CARPET = ['rose', 'peony', 'ranunculus', 'cosmos', 'poppy', 'marigold', 'daisy', 'cornflower', 'tulip', 'zinnia', 'lavender', 'dahlia', 'sunflower'];

export default function FlowerCarpet({ count = 30000 }) {
  const { geo, mat } = useMemo(() => {
    const plane = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    const rand = mulberry32(2024);
    const c = new Color();
    const ids = CARPET.map((id) => SPECIES.findIndex((s) => s.id === id)).filter((i) => i >= 0);
    let n = 0;
    let guard = 0;
    while (n < count && guard++ < count * 8) {
      const rr = 5 + Math.pow(rand(), 0.85) * 82;
      const a = rand() * Math.PI * 2;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      // Drifts: big soft patches of one kind, with gaps of plain grass between them.
      const drift = fbm(x * 0.035 + 11, z * 0.035 - 4, 3);
      if (rand() > smoothstep(-0.35, 0.1, drift) * (1 - smoothstep(60, 87, rr) * 0.85)) continue;
      const cell = Math.floor(fbm(x * 0.022 - 7, z * 0.022 + 3, 2) * 9 + 9);
      const pick = rand() < 0.8 ? ids[cell % ids.length] : ids[Math.floor(rand() * ids.length)];
      const sp = SPECIES[pick];
      const vi = rand() < 0.75 ? (cell * 7) % sp.variants.length : Math.floor(rand() * sp.variants.length);
      c.set(sp.variants[vi][2]).lerp(new Color(sp.variants[vi][1]), 0.25);
      const lift = sp.id === 'sunflower' ? 0.9 : 0.28 + rand() * 0.22;
      pos.set([x, heightAt(x, z) + lift, z], n * 3);
      col.set([c.r, c.g, c.b], n * 3);
      const size = (sp.id === 'sunflower' ? 0.2 : 0.1) * (0.8 + rand() * 0.5) * (1 + rr * 0.022);
      seed.set([size, FORM[sp.id] ?? 2, rand() * 6.283, rand()], n * 4);
      n++;
    }
    g.setAttribute('aPos', new InstancedBufferAttribute(pos, 3));
    g.setAttribute('aCol', new InstancedBufferAttribute(col, 3));
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.instanceCount = n;
    const m = new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag });
    return { geo: g, mat: m };
  }, [count]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}
