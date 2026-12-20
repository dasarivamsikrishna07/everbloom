import { useMemo } from 'react';
import { Color, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial } from 'three';
import { SPECIES } from '../lib/species.js';
import { heightAt } from '../lib/terrain.js';
import { mulberry32, smoothstep } from '../lib/random.js';
import { gardenAt } from '../lib/garden.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { PHOTO_COLS, PHOTO_ROWS, photoFor, photoTexture } from '../lib/photos.js';

// Tens of thousands of small flower heads from the middle distance to the hills, in drifts of
// one colour, so the valley reads as a carpet of flowers. Close up they fade out and the full
// 3D flowers take over.
const vert = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aCol;
attribute vec4 aSeed; // size, form, phase, fade hash
attribute vec4 aCell; // atlas cell (-1 none), w, h, spike
attribute vec4 aTint;
uniform vec2 uAtlas;
uniform float uCover; // how much far heads grow to cover the ground when there are fewer of them
varying vec2 vUv;
varying vec4 vTint;
varying float vPhoto;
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
  vPhoto = aCell.x >= 0.0 ? 1.0 : 0.0;
  vec2 cs = vPhoto > 0.5 ? abs(aCell.yz) / max(abs(aCell.y), aCell.z) : vec2(1.0);
  if (aCell.w > 0.5) { squash = 1.0; cs = abs(aCell.yz) / aCell.z; mv.y += aSeed.x * 0.5; }
  // Further away, heads grow so the ground stays covered in flowers instead of thinning to specks.
  float far = smoothstep(9.0, 45.0, d);
  float sz = aSeed.x * mix(1.0, uCover, far) * (1.0 + smoothstep(35.0, 130.0, d) * 0.5);
  mv.xy += position.xy * vec2(1.0, squash) * sz * cs;
  vec2 cr = vec2(mod(aCell.x, uAtlas.x), uAtlas.y - 1.0 - floor(aCell.x / uAtlas.x));
  vUv = (cr + 0.5 + position.xy * aCell.yz) / uAtlas;
  vTint = aTint;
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
varying vec2 vUv;
varying vec4 vTint;
varying float vPhoto;
uniform sampler2D uPhoto;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  if (vPhoto > 0.5) {
    vec4 t = texture2D(uPhoto, vUv);
    if (t.a < 0.5) discard;
    vec3 alb = mix(t.rgb, clamp(pow(dot(t.rgb, vec3(0.2126, 0.7152, 0.0722)), 1.15) * 1.1 * vTint.rgb, 0.0, 1.0), vTint.a);
    gSunVis = cloudShadow(vW);
    vec3 col = shade(alb * 0.62, normalize(cameraPosition - vW + vec3(0.0, 2.0, 0.0)), vW, 0.9, 0.0);
    gl_FragColor = vec4(fogged(col, vW), 1.0);
    ${OUTPUT}
    return;
  }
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

// Share of heads placed inside the bed area along the path, where the eye lands first.
const BED_SHARE = 0.22;
const BEDS = { x: 7.2, zFrom: 9.5, zTo: -41 };

export default function FlowerCarpet({ count = 30000, cover = 1 }) {
  const { geo, mat } = useMemo(() => {
    const plane = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    const cellA = new Float32Array(count * 4).fill(-1);
    const tintA = new Float32Array(count * 4);
    const rand = mulberry32(2024);
    const c = new Color();
    let n = 0;
    let guard = 0;
    while (n < count && guard++ < count * 8) {
      let x;
      let z;
      if (n < count * BED_SHARE) {
        // The beds: thick enough that they still read as beds past the modelled flowers.
        x = (rand() * 2 - 1) * BEDS.x;
        z = BEDS.zTo + rand() * (BEDS.zFrom - BEDS.zTo);
      } else {
        const r0 = 4 + Math.sqrt(rand()) * 96; // even by area, so the hills are as full as the valley
        const a = rand() * Math.PI * 2;
        x = Math.cos(a) * r0;
        z = Math.sin(a) * r0;
      }
      const rr = Math.hypot(x, z);
      // Same plan as the garden: bed colours near, flower-farm stripes out to the hills.
      const plan = gardenAt(x, z);
      if (!plan) continue;
      if (!plan.bed && rand() < 0.35) continue; // beds are planted more thickly than the fields
      if (rand() > 1 - smoothstep(80, 100, rr) * 0.9) continue;
      const sp = SPECIES[plan.s];
      const vi = plan.v;
      c.set(sp.variants[vi][2]).lerp(new Color(sp.variants[vi][1]), 0.25);
      const lift = sp.id === 'sunflower' ? 0.9 : 0.28 + rand() * 0.22;
      pos.set([x, heightAt(x, z) + lift, z], n * 3);
      col.set([c.r, c.g, c.b], n * 3);
      const size = (sp.id === 'sunflower' ? 0.2 : 0.1) * (0.8 + rand() * 0.5) * (1 + rr * 0.022);
      const pick = photoFor(plan.s, vi, rand, true);
      if (pick) {
        cellA.set([pick.cell, pick.w, pick.h, sp.spike ? 1 : 0], n * 4);
        tintA.set([...pick.tint, pick.mix], n * 4);
      }
      seed.set([size * (pick ? 1.35 : 1) * (sp.spike ? 1.6 : 1), FORM[sp.id] ?? 2, rand() * 6.283, rand()], n * 4);
      n++;
    }
    g.setAttribute('aPos', new InstancedBufferAttribute(pos, 3));
    g.setAttribute('aCol', new InstancedBufferAttribute(col, 3));
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('aCell', new InstancedBufferAttribute(cellA, 4));
    g.setAttribute('aTint', new InstancedBufferAttribute(tintA, 4));
    g.instanceCount = n;
    const m = new ShaderMaterial({
      uniforms: { ...U, uPhoto: { value: photoTexture() }, uAtlas: { value: [PHOTO_COLS, PHOTO_ROWS] }, uCover: { value: cover } },
      vertexShader: vert, fragmentShader: frag,
    });
    return { geo: g, mat: m };
  }, [count, cover]);
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}
