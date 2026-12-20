import { useMemo } from 'react';
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  PlaneGeometry, ShaderMaterial, TubeGeometry, Vector3,
} from 'three';
import ATLAS from '../../public/flowers/atlas.json';
import { heightAt } from '../lib/terrain.js';
import { PLAN } from '../lib/garden.js';
import { mulberry32 } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { PHOTO_COLS, PHOTO_ROWS, photoTexture } from '../lib/photos.js';

// The garden's focal point: an old iron rose arch where the cross path meets the main path,
// smothered in climbing roses and leaves. It frames the view down the path from the start.

const Z = PLAN.crossZ;
const SPAN = 1.25; // half width between the posts
const RISE = 2.55; // height of the crown

// One arch: up the left post, over the top, down the right post.
function archCurve(z) {
  const y0 = heightAt(0, z);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    let x;
    let y;
    if (t < 0.3) { x = -SPAN; y = (t / 0.3) * 1.75; }
    else if (t > 0.7) { x = SPAN; y = ((1 - t) / 0.3) * 1.75; }
    else { const a = Math.PI * (1 - (t - 0.3) / 0.4); x = Math.cos(a) * SPAN; y = 1.75 + Math.sin(a) * (RISE - 1.75); }
    pts.push(new Vector3(x, y0 + y, z));
  }
  return new CatmullRomCurve3(pts);
}

const ironVert = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const ironFrag = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
${LIGHT}
${CLOUD_SHADOW}
float h(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
void main() {
  gSunVis = cloudShadow(vW);
  // Weathered dark-green paint, worn to rust in places.
  float wear = smoothstep(0.55, 0.9, h(floor(vW * 14.0)));
  vec3 alb = mix(vec3(0.028, 0.045, 0.034), vec3(0.11, 0.06, 0.03), wear * 0.7);
  vec3 col = shade(alb, normalize(vN), vW, 0.2, 0.0);
  vec3 V = normalize(cameraPosition - vW);
  col += uSunColor * pow(max(dot(reflect(-uSunDir, normalize(vN)), V), 0.0), 24.0) * 0.08 * gSunVis;
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

// Leaves and rose heads are both instanced cards around the arch. kind 0 = leaf, 1 = rose photo.
const cardVert = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aRot; // yaw, pitch, size, kind
attribute vec4 aCell; // atlas cell, w, h, mirror
attribute vec3 aTint;
uniform vec2 uAtlas;
varying vec2 vUv;
varying vec2 vQ;
varying float vKind;
varying vec3 vW;
varying vec3 vN;
varying vec3 vTint;
${WIND}
void main() {
  vKind = aRot.w;
  vec3 c = aPos + windOffset(aPos, aRot.x) * 0.04;
  vec3 n;
  vec3 right;
  vec3 up;
  if (vKind > 0.5) {
    // Roses turn mostly toward the viewer, like real climbers turn toward the light.
    vec3 toCam = normalize(cameraPosition - c);
    n = normalize(toCam + vec3(sin(aRot.x), 0.3, cos(aRot.x)) * 0.35);
  } else {
    n = normalize(vec3(sin(aRot.x) * cos(aRot.y), sin(aRot.y), cos(aRot.x) * cos(aRot.y)));
  }
  right = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4, 0.0, 0.0));
  up = normalize(cross(n, right));
  vec2 q = position.xy;
  vec2 sz = vKind > 0.5 ? vec2(abs(aCell.y), aCell.z) * aRot.z : vec2(0.55, 1.0) * aRot.z;
  vec3 wp = c + right * q.x * sz.x + up * q.y * sz.y + n * (vKind > 0.5 ? 0.03 : 0.0);
  vec2 cr = vec2(mod(aCell.x, uAtlas.x), uAtlas.y - 1.0 - floor(aCell.x / uAtlas.x));
  vUv = (cr + 0.5 + q * vec2(aCell.w * aCell.y, aCell.z)) / uAtlas;
  vQ = q;
  vW = wp;
  vN = n;
  vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const cardFrag = /* glsl */ `
uniform sampler2D uPhoto;
varying vec2 vUv;
varying vec2 vQ;
varying float vKind;
varying vec3 vW;
varying vec3 vN;
varying vec3 vTint;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 alb;
  if (vKind > 0.5) {
    vec4 t = texture2D(uPhoto, vUv);
    if (t.a < 0.5) discard;
    float l = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722));
    alb = mix(vec3(l), t.rgb, 0.85) * vTint * 0.6 * mix(0.65, 1.0, smoothstep(-0.5, 0.3, vQ.y));
  } else {
    // A pointed oval rose leaf with a midrib.
    float y = vQ.y + 0.5;
    float hw = 0.5 * sin(3.14159 * pow(clamp(y, 0.0, 1.0), 0.8));
    if (abs(vQ.x) > hw) discard;
    alb = mix(vec3(0.03, 0.06, 0.025), vec3(0.075, 0.13, 0.045), y) * vTint;
    alb *= 1.0 + 0.25 * (1.0 - smoothstep(0.0, 0.04, abs(vQ.x)));
  }
  vec3 n = gl_FrontFacing ? vN : -vN;
  vec3 col = shade(alb, n, vW, 0.6, 0.4);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

const ROSE_CELLS = ['rose_pink2', 'rose_magenta', 'rose_white', 'rose_cream', 'peony_pink']
  .map((k) => ATLAS.cells[k]).filter(Boolean);

export default function Arbor() {
  const { iron, cards, ironMat, cardMat } = useMemo(() => {
    const rand = mulberry32(99);
    // Two arches a little apart, joined by thin rails: a short tunnel of roses.
    const tubes = [];
    for (const dz of [-0.35, 0.35]) tubes.push(new TubeGeometry(archCurve(Z + dz), 80, 0.035, 8, false));
    const rails = [];
    for (let i = 0; i <= 8; i++) {
      const c = archCurve(Z);
      const p = c.getPoint(0.06 + (i / 8) * 0.88);
      rails.push(new TubeGeometry(new CatmullRomCurve3([p.clone().setZ(Z - 0.35), p.clone().setZ(Z + 0.35)]), 2, 0.018, 6, false));
    }
    const all = [...tubes, ...rails];
    // Merge by hand (keeps three/examples out of the bundle).
    let vCount = 0;
    let iCount = 0;
    for (const g of all) { vCount += g.attributes.position.count; iCount += g.index.count; }
    const pos = new Float32Array(vCount * 3);
    const nor = new Float32Array(vCount * 3);
    const idx = new Uint32Array(iCount);
    let vo = 0;
    let io = 0;
    for (const g of all) {
      pos.set(g.attributes.position.array, vo * 3);
      nor.set(g.attributes.normal.array, vo * 3);
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo;
      vo += g.attributes.position.count;
      io += g.index.count;
      g.dispose();
    }
    const ironGeo = new BufferGeometry();
    ironGeo.setAttribute('position', new BufferAttribute(pos, 3));
    ironGeo.setAttribute('normal', new BufferAttribute(nor, 3));
    ironGeo.setIndex(new BufferAttribute(idx, 1));

    // Leaves and roses clinging all over the arch, thicker on the crown, trailing on the posts.
    const N_LEAF = 5200;
    const N_ROSE = 380;
    const total = N_LEAF + N_ROSE;
    const aPos = new Float32Array(total * 3);
    const aRot = new Float32Array(total * 4);
    const aCell = new Float32Array(total * 4);
    const aTint = new Float32Array(total * 3);
    const curve = archCurve(Z);
    const tint = new Color();
    for (let i = 0; i < total; i++) {
      const rose = i >= N_LEAF;
      // Bias toward the crown: roses climb to the top.
      let t = rand();
      if (rose) t = 0.5 + (rand() - 0.5) * (rand() < 0.75 ? 0.62 : 1.0);
      const p = curve.getPoint(Math.min(0.995, Math.max(0.005, t)));
      const spread = rose ? 0.22 : 0.3;
      const ang = rand() * Math.PI * 2;
      aPos.set([p.x + Math.cos(ang) * spread * rand(), p.y + Math.sin(ang) * spread * rand(), Z + (rand() - 0.5) * 0.95], i * 3);
      aRot.set([rand() * Math.PI * 2, (rand() - 0.3) * 1.2, rose ? 0.15 + rand() * 0.1 : 0.09 + rand() * 0.07, rose ? 1 : 0], i * 4);
      if (rose) {
        const c = ROSE_CELLS[Math.floor(rand() * ROSE_CELLS.length)];
        aCell.set([c.i, c.w, c.h, rand() < 0.5 ? -1 : 1], i * 4);
        tint.setRGB(0.9 + rand() * 0.2, 0.9 + rand() * 0.15, 0.9 + rand() * 0.15);
      } else {
        aCell.set([0, 1, 1, 1], i * 4);
        tint.setRGB(0.8 + rand() * 0.4, 0.8 + rand() * 0.4, 0.8 + rand() * 0.3);
      }
      aTint.set([tint.r, tint.g, tint.b], i * 3);
    }
    const plane = new PlaneGeometry(1, 1);
    const cardGeo = new InstancedBufferGeometry();
    cardGeo.index = plane.index;
    cardGeo.setAttribute('position', plane.attributes.position);
    cardGeo.setAttribute('aPos', new InstancedBufferAttribute(aPos, 3));
    cardGeo.setAttribute('aRot', new InstancedBufferAttribute(aRot, 4));
    cardGeo.setAttribute('aCell', new InstancedBufferAttribute(aCell, 4));
    cardGeo.setAttribute('aTint', new InstancedBufferAttribute(aTint, 3));
    cardGeo.instanceCount = total;

    return {
      iron: ironGeo,
      cards: cardGeo,
      ironMat: new ShaderMaterial({ uniforms: U, vertexShader: ironVert, fragmentShader: ironFrag }),
      cardMat: new ShaderMaterial({
        uniforms: { ...U, uPhoto: { value: photoTexture() }, uAtlas: { value: [PHOTO_COLS, PHOTO_ROWS] } },
        vertexShader: cardVert, fragmentShader: cardFrag, side: DoubleSide,
      }),
    };
  }, []);
  return (
    <group>
      <mesh geometry={iron} material={ironMat} frustumCulled={false} />
      <mesh geometry={cards} material={cardMat} frustumCulled={false} />
    </group>
  );
}
