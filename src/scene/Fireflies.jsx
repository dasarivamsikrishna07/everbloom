import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from 'three';
import { mulberry32 } from '../lib/random.js';
import { heightAt } from '../lib/terrain.js';
import { U } from '../state/env.js';
import { OUTPUT } from '../shaders/chunks.js';

// Fireflies drift low over the meadow after dusk, each blinking on its own rhythm.
const vert = /* glsl */ `
attribute vec4 aSeed; // phase, speed, blink rate, size
uniform float uTime;
uniform float uDay;
uniform float uDpr;
varying float vA;
void main() {
  float t = uTime * aSeed.y + aSeed.x;
  vec3 p = position + vec3(sin(t * 0.7) * 1.2 + sin(t * 1.9) * 0.3, sin(t * 1.1) * 0.35, cos(t * 0.6) * 1.2 + cos(t * 2.3) * 0.25);
  float blink = pow(max(sin(uTime * aSeed.z + aSeed.x * 7.0), 0.0), 1.5);
  vA = blink * smoothstep(0.45, 0.1, uDay);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSeed.w * 900.0 / max(-mv.z, 0.6) * uDpr;
  if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const frag = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float core = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vec3(1.0, 0.92, 0.45) * (core * core * core * 5.0 + core * 0.6) * vA, 1.0);
  ${OUTPUT}
}`;

export default function Fireflies({ count = 320 }) {
  const { geo, mat } = useMemo(() => {
    const rand = mulberry32(77);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rand()) * 30;
      const a = rand() * 6.283;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      pos.set([x, heightAt(x, z) + 0.4 + rand() * 1.6, z], i * 3);
      seed.set([rand() * 100, 0.15 + rand() * 0.3, 0.6 + rand() * 1.6, 0.05 + rand() * 0.06], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 4));
    const m = new ShaderMaterial({
      uniforms: { uTime: U.uTime, uDay: U.uDay, uDpr: U.uDpr }, vertexShader: vert, fragmentShader: frag,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    return { geo: g, mat: m };
  }, [count]);
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}
