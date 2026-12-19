import { useMemo } from 'react';
import { Color, PlaneGeometry, ShaderMaterial, BufferAttribute } from 'three';
import { heightAt, WORLD } from '../lib/terrain.js';
import { fbm } from '../lib/noise.js';
import { smoothstep } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT } from '../shaders/chunks.js';
import { GARDEN_GLSL } from '../lib/garden.js';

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
  // Leafy cover under the flower beds.
  alb = mix(alb, vec3(0.035, 0.07, 0.022), bed * 0.85);
  // The path is a mown lawn with stripes.
  float stripe = mod(floor((q.y + 100.0) / 1.1), 2.0);
  vec3 lawn = mix(vec3(0.055, 0.15, 0.028), vec3(0.068, 0.172, 0.034), stripe) * (0.9 + 0.2 * csNoise(q * 6.0)) * mix(0.6, 1.3, fine);
  alb = mix(alb, lawn, path);
  vec3 col = shade(alb, normalize(vN), vW, 0.2, 0.0);
  col = fogged(col, vW);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

const MEADOW = new Color('#2f4a1c');
const MOSS = new Color('#41592a');
const DRY = new Color('#6b6236');
const EARTH = new Color('#4a3a26');
const ROCK = new Color('#5d5a52');

export default function Terrain({ segments = 220 }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const nrm = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const slope = 1 - nrm.getY(i);
      const patch = fbm(x * 0.08 + 4, z * 0.08 - 2, 3) * 0.5 + 0.5;
      c.copy(MEADOW).lerp(MOSS, patch);
      c.lerp(DRY, smoothstep(0.62, 0.9, fbm(x * 0.03 - 9, z * 0.03 + 3, 3) * 0.5 + 0.5) * 0.6);
      c.lerp(EARTH, smoothstep(0.12, 0.3, slope) * 0.7);
      c.lerp(ROCK, smoothstep(0.3, 0.55, slope));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    return g;
  }, [segments]);

  const material = useMemo(() => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag }), []);
  return <mesh geometry={geometry} material={material} />;
}
