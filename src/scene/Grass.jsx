import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial, DoubleSide } from 'three';
import { heightAt } from '../lib/terrain.js';
import { fbm } from '../lib/noise.js';
import { mulberry32, smoothstep } from '../lib/random.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';
import { gardenAt, PLAN } from '../lib/garden.js';

const SEGMENTS = 4;

const vert = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aParams; // height, yaw, phase, tint
attribute vec2 aShape;  // lean, width
varying float vY;
varying float vTint;
varying vec3 vW;
varying vec3 vN;
${WIND}
void main() {
  float y = position.y;
  float side = position.x;
  float h = aParams.x;
  float c = cos(aParams.y);
  float s = sin(aParams.y);
  float width = aShape.y * (1.0 - y * 0.92);
  vec3 local = vec3(side * width, y * h * (1.0 - aShape.x * 0.35 * y), y * y * h * aShape.x);
  vec3 p = vec3(local.x * c - local.z * s, local.y, local.x * s + local.z * c);
  vec3 wp = aOffset + p + windOffset(aOffset, aParams.z) * h * y * y * 1.3;
  vY = y;
  vTint = aParams.w;
  vW = wp;
  vN = normalize(vec3(-s * 0.6, 1.0, c * 0.6));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const frag = /* glsl */ `
varying float vY;
varying float vTint;
varying vec3 vW;
varying vec3 vN;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 base = vec3(0.018, 0.04, 0.012);
  vec3 fresh = vec3(0.13, 0.30, 0.05);
  vec3 yellowish = vec3(0.30, 0.38, 0.07);
  vec3 straw = vec3(0.42, 0.38, 0.16);
  vec3 tip = vTint < 0.7 ? mix(fresh, yellowish, vTint / 0.7) : mix(yellowish, straw, (vTint - 0.7) / 0.3);
  vec3 alb = mix(base, tip, pow(vY, 1.1));
  vec3 col = shade(alb, normalize(vN), vW, 0.6, 0.9 * vY);
  col *= mix(0.45, 1.0, vY);
  col = fogged(col, vW);
  gl_FragColor = vec4(col, 1.0);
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

export default function Grass({ count = 60000 }) {
  const geometry = useMemo(() => {
    const blade = bladeGeometry();
    const g = new InstancedBufferGeometry();
    g.index = blade.index;
    g.setAttribute('position', blade.attributes.position);
    const offsets = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);
    const rand = mulberry32(42);
    let n = 0;
    let guard = 0;
    const shape = new Float32Array(count * 2);
    while (n < count && guard++ < count * 6) {
      const r = Math.pow(rand(), 0.8) * 78;
      const a = rand() * Math.PI * 2;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      // Denser near the middle, thinning up the hills.
      if (rand() > 1 - smoothstep(18, 78, r) * 0.88) continue;
      const plan = gardenAt(tx, tz);
      const onPath = !plan && tz <= PLAN.pathFrom + 0.3 && tz >= PLAN.pathTo && (Math.abs(tx) < PLAN.pathHalf + 0.05 || Math.abs(tz - PLAN.crossZ) < PLAN.crossHalf + 0.05);
      if (onPath) continue;
      if (plan?.bed && rand() < 0.8) continue; // beds are mostly soil and flowers
      const patch = fbm(tx * 0.09 + 2, tz * 0.09 - 6, 3) * 0.5 + 0.5;
      const tuftH = 0.14 + patch * 0.3 + rand() * 0.12;
      const blades = 5 + Math.floor(rand() * 9);
      for (let b = 0; b < blades && n < count; b++) {
        const ba = rand() * Math.PI * 2;
        const bd = Math.sqrt(rand()) * 0.09;
        const x = tx + Math.cos(ba) * bd;
        const z = tz + Math.sin(ba) * bd;
        offsets.set([x, heightAt(x, z) - 0.02, z], n * 3);
        const tint = Math.min(1, Math.max(0, fbm(x * 0.04, z * 0.04, 2) * 0.5 + 0.35 + (rand() - 0.5) * 0.5 + (rand() < 0.08 ? 0.4 : 0)));
        // Blades face away from the tuft's centre, so the tuft fans out.
        params.set([tuftH * (0.55 + rand() * 0.55), ba + (rand() - 0.5) * 0.9 - Math.PI / 2, rand() * 6.283, tint], n * 4);
        shape.set([0.12 + rand() * 0.5, 0.014 + rand() * 0.018], n * 2);
        n++;
      }
    }
    g.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 3));
    g.setAttribute('aParams', new InstancedBufferAttribute(params, 4));
    g.setAttribute('aShape', new InstancedBufferAttribute(shape, 2));
    g.instanceCount = n;
    return g;
  }, [count]);

  const material = useMemo(
    () => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, side: DoubleSide }),
    [],
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
