import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, ShaderMaterial } from 'three';
import { mulberry32 } from '../lib/random.js';
import { U } from '../state/env.js';
import { LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Rain streaks and snowflakes in a box that follows the camera (wrapped, so they never swim).
const rainVert = /* glsl */ `
attribute vec4 aSeed;
attribute float aEnd;
uniform float uRain;
varying float vA;
${WIND}
void main() {
  float box = 34.0;
  float H = 20.0;
  vec3 p;
  p.x = cameraPosition.x + mod(aSeed.x * box - cameraPosition.x, box) - box * 0.5;
  p.z = cameraPosition.z + mod(aSeed.z * box - cameraPosition.z, box) - box * 0.5;
  float speed = 13.0 + aSeed.w * 6.0;
  p.y = cameraPosition.y - 7.0 + mod(aSeed.y * H - uTime * speed, H);
  vec3 vel = normalize(vec3(uWind.x * 9.0, -speed, uWind.y * 9.0));
  p -= vel * aEnd * 0.42;
  vA = step(fract(aSeed.w * 7.13), uRain) * mix(0.0, 1.0, aEnd);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (vA <= 0.0 && aEnd > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (step(fract(aSeed.w * 7.13), uRain) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const rainFrag = /* glsl */ `
varying float vA;
${LIGHT}
void main() {
  vec3 c = uSkyAmb * 1.8 + uSunColor * 0.08 + vec3(uFlash);
  gl_FragColor = vec4(c, 0.32 * (1.0 - vA * 0.6));
  ${OUTPUT}
}`;

const snowVert = /* glsl */ `
attribute vec4 aSeed;
uniform float uSnow;
uniform float uDpr;
${WIND}
void main() {
  float box = 28.0;
  float H = 15.0;
  float t = uTime;
  vec3 p;
  p.x = cameraPosition.x + mod(aSeed.x * box - cameraPosition.x + sin(t * 0.7 + aSeed.y * 20.0) * 0.6 + t * uWind.x * 3.0, box) - box * 0.5;
  p.z = cameraPosition.z + mod(aSeed.z * box - cameraPosition.z + cos(t * 0.6 + aSeed.x * 20.0) * 0.6 + t * uWind.y * 3.0, box) - box * 0.5;
  p.y = cameraPosition.y - 5.0 + mod(aSeed.y * H - t * (0.7 + aSeed.w * 0.6), H);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (0.06 * 650.0 / -mv.z) * uDpr;
  if (step(fract(aSeed.w * 5.71), uSnow) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const snowFrag = /* glsl */ `
${LIGHT}
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  vec3 c = uSkyAmb * 2.2 + uSunColor * 0.25 + uMoonColor * 1.5;
  gl_FragColor = vec4(c, smoothstep(0.5, 0.15, d) * 0.85);
  ${OUTPUT}
}`;

export default function Precip({ drops = 5000, flakes = 3500 }) {
  const rain = useMemo(() => {
    const rand = mulberry32(5);
    const seeds = new Float32Array(drops * 2 * 4);
    const ends = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i++) {
      const s = [rand(), rand(), rand(), rand()];
      seeds.set(s, i * 8);
      seeds.set(s, i * 8 + 4);
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(drops * 2 * 3), 3));
    g.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    g.setAttribute('aEnd', new BufferAttribute(ends, 1));
    const m = new ShaderMaterial({
      uniforms: U, vertexShader: rainVert, fragmentShader: rainFrag,
      transparent: true, depthWrite: false, blending: NormalBlending,
    });
    return { g, m };
  }, [drops]);

  const snow = useMemo(() => {
    const rand = mulberry32(6);
    const seeds = new Float32Array(flakes * 4);
    for (let i = 0; i < flakes * 4; i++) seeds[i] = rand();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(flakes * 3), 3));
    g.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    const m = new ShaderMaterial({
      uniforms: U, vertexShader: snowVert, fragmentShader: snowFrag,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    return { g, m };
  }, [flakes]);

  return (
    <group>
      <lineSegments geometry={rain.g} material={rain.m} frustumCulled={false} />
      <points geometry={snow.g} material={snow.m} frustumCulled={false} />
    </group>
  );
}
