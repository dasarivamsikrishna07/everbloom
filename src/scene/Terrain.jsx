import { useMemo } from 'react';
import { Color, PlaneGeometry, ShaderMaterial, BufferAttribute } from 'three';
import { heightAt, WORLD } from '../lib/terrain.js';
import { fbm } from '../lib/noise.js';
import { smoothstep } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT } from '../shaders/chunks.js';
import { GARDEN_GLSL } from '../lib/garden.js';
import { treePlan } from '../lib/trees.js';

const vert = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
void main() {
  vColor = color;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
${LIGHT}
${CLOUD_SHADOW}
${GARDEN_GLSL}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 alb = vColor;
  vec2 q = vW.xz;
  float path = gardenPath(q);
  float bed = gardenBed(q);
  // Under the grass the ground is deep green in shadow, varied in soft patches,
  // with fine streaks of short grass painted in so no bare ground shows.
  float patchy = csNoise(q * 0.35) * 0.6 + csNoise(q * 1.7 + 5.0) * 0.4;
  alb *= mix(0.55, 0.95, patchy);
  float camD = length(vW - cameraPosition);
  float fine = csNoise(q * vec2(95.0, 24.0)) * 0.38 + csNoise(q * vec2(26.0, 100.0) + 3.0) * 0.38 + csNoise(q * 150.0 + 7.0) * 0.24;
  float detail = 1.0 - smoothstep(12.0, 40.0, camD);
  alb *= mix(1.0, mix(0.55, 1.35, fine), detail);
  alb = mix(alb, alb * vec3(1.35, 1.2, 0.7), smoothstep(0.72, 0.85, csNoise(q * 70.0 + 11.0)) * detail * 0.5); // dry tips
  // Further off, the hills read as rough meadow: tussocks and darker clumps.
  float tuss = csNoise(q * 0.9 + 2.0) * 0.6 + csNoise(q * 3.1) * 0.4;
  alb *= mix(1.0, mix(0.7, 1.18, tuss), smoothstep(15.0, 40.0, camD));
  // Leafy cover under the flower beds.
  // Leafy cover and bits of dark soil under the beds, with the same fine texture as the rest.
  float clump = csNoise(q * 4.0 + 9.0) * 0.6 + csNoise(q * 13.0) * 0.4;
  vec3 cover = mix(vec3(0.05, 0.034, 0.02), vec3(0.04, 0.075, 0.026), smoothstep(0.3, 0.6, clump));
  cover *= mix(0.65, 1.3, fine * detail + 0.5 * (1.0 - detail)) * (0.75 + 0.5 * patchy);
  alb = mix(alb, cover, bed * 0.85);
  // The path is a mown lawn with stripes.
  float stripe = mod(floor((q.y + 100.0) / 1.1), 2.0);
  vec3 lawn = mix(vec3(0.042, 0.105, 0.03), vec3(0.05, 0.12, 0.034), stripe) * (0.9 + 0.2 * csNoise(q * 6.0)) * mix(0.6, 1.3, fine);
  alb = mix(alb, lawn, path);
  vec3 nn = normalize(vN);
  vec3 bump = vec3(csNoise(q * 0.6) - 0.5, 0.0, csNoise(q * 0.6 + 13.0) - 0.5);
  nn = normalize(nn + bump * 0.35 * (1.0 - path));
  vec3 col = shade(alb, nn, vW, 0.2, 0.0);
  col = fogged(col, vW);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

const MEADOW = new Color('#2f4a1c');
const MOSS = new Color('#41592a');
const DRY = new Color('#4f5a30'); // sun-dried crests, still green: a garden valley, not a steppe
const EARTH = new Color('#4a3a26');
const ROCK = new Color('#5d5a52');

export default function Terrain({ segments = 220, trees = 140 }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const nrm = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const c = new Color();
    // Shade under every tree crown, so the trees stand on the ground instead of floating over it.
    const plan = treePlan(trees);
    const cell = 8;
    const grid = new Map();
    for (const t of plan) {
      const key = `${Math.floor(t.x / cell)},${Math.floor(t.z / cell)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(t);
    }
    const shadeAt = (x, z) => {
      let s = 0;
      const gx = Math.floor(x / cell);
      const gz = Math.floor(z / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const t of grid.get(`${gx + i},${gz + j}`) ?? []) {
          const d = Math.hypot(x - t.x, z - t.z) / (t.crown * 1.25 + 0.3);
          s = Math.max(s, 1 - smoothstep(0.3, 1, d));
        }
      }
      return s;
    };
    const LUSH = new Color('#1f3a14');
    const HAY = new Color('#7a7340');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const slope = 1 - nrm.getY(i);
      const patch = fbm(x * 0.08 + 4, z * 0.08 - 2, 3) * 0.5 + 0.5;
      c.copy(MEADOW).lerp(MOSS, patch);
      c.lerp(DRY, smoothstep(0.62, 0.9, fbm(x * 0.03 - 9, z * 0.03 + 3, 3) * 0.5 + 0.5) * 0.6);
      c.lerp(EARTH, smoothstep(0.12, 0.3, slope) * 0.7);
      c.lerp(ROCK, smoothstep(0.3, 0.55, slope));
      // Hollows hold water and grow lush and dark; crests and the high slopes dry out to hay.
      const y = pos.getY(i);
      const e = 3;
      const curve = (heightAt(x + e, z) + heightAt(x - e, z) + heightAt(x, z + e) + heightAt(x, z - e)) / 4 - y;
      c.lerp(LUSH, smoothstep(0.05, 0.5, curve) * 0.6);
      c.lerp(HAY, (smoothstep(-0.05, -0.5, curve) * 0.35 + smoothstep(10, 26, y) * 0.3) * (fbm(x * 0.05, z * 0.05 + 7, 2) * 0.5 + 0.6));
      c.multiplyScalar(1 - shadeAt(x, z) * 0.6);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    return g;
  }, [segments, trees]);

  const material = useMemo(() => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag }), []);
  return <mesh geometry={geometry} material={material} />;
}
