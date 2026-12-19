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
  // Gravel: rounded pebbles of a few sizes and tints, darker in the gaps between them.
  float p1 = csNoise(q * 52.0);
  float p2 = csNoise(q * 118.0 + 13.0);
  float pebble = smoothstep(0.42, 0.62, p1 * 0.6 + p2 * 0.4);
  vec3 stone = mix(vec3(0.30, 0.27, 0.23), vec3(0.40, 0.36, 0.31), csNoise(q * 31.0 + 4.0));
  stone = mix(stone, vec3(0.36, 0.31, 0.26), smoothstep(0.6, 0.9, csNoise(q * 70.0 - 7.0)) * 0.5);
  vec3 gravel = mix(stone * 0.7, stone, pebble);
  // Soil: dark crumbly earth with clods and bits of mulch.
  float clod = csNoise(q * 18.0) * 0.55 + csNoise(q * 47.0 + 3.0) * 0.45;
  vec3 soil = mix(vec3(0.055, 0.036, 0.024), vec3(0.13, 0.088, 0.055), smoothstep(0.3, 0.8, clod));
  soil = mix(soil, vec3(0.19, 0.13, 0.07), smoothstep(0.78, 0.86, csNoise(q * 33.0 + 9.0)) * 0.7);
  alb = mix(alb, soil, bed * 0.92);
  alb = mix(alb, gravel, path);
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
