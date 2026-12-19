import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, NormalBlending, ShaderMaterial, Vector4 } from 'three';
import { env, U } from '../state/env.js';
import { mulberry32 } from '../lib/random.js';
import { OUTPUT } from '../shaders/chunks.js';

// Water droplets from the watering can: a small pool of points reused for each splash.
const SLOTS = 8;
const PER = 40;

const vert = /* glsl */ `
attribute vec3 aDir;
attribute float aSlot;
uniform vec4 uSplash[${SLOTS}]; // x, y, z, start time
uniform float uTime;
uniform float uDpr;
varying float vA;
void main() {
  vec4 s = uSplash[int(aSlot)];
  float t = uTime - s.w;
  vec3 p = s.xyz + vec3(0.0, 0.9, 0.0) + aDir * t * vec3(1.0, 0.0, 1.0) * 1.2;
  p.y -= 0.9 * min(t / 0.45, 1.0) + 2.0 * max(t - 0.45, 0.0) * t;
  p.y += aDir.y * t * 0.6;
  vA = (t > 0.0 && t < 0.7) ? 1.0 - t / 0.7 : 0.0;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 0.03 * 700.0 / max(-mv.z, 0.5) * uDpr;
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const frag = /* glsl */ `
uniform vec3 uSkyAmb;
uniform vec3 uSunColor;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  vec3 c = vec3(0.55, 0.75, 1.0) * (uSkyAmb * 1.5 + uSunColor * 0.4 + 0.15);
  gl_FragColor = vec4(c, smoothstep(0.5, 0.2, d) * vA * 0.8);
  ${OUTPUT}
}`;

export default function Splash() {
  const { geo, mat } = useMemo(() => {
    const rand = mulberry32(3);
    const n = SLOTS * PER;
    const dir = new Float32Array(n * 3);
    const slot = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.283;
      const r = Math.sqrt(rand()) * 0.5;
      dir.set([Math.cos(a) * r, rand(), Math.sin(a) * r], i * 3);
      slot[i] = Math.floor(i / PER);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new BufferAttribute(dir, 3));
    g.setAttribute('aSlot', new BufferAttribute(slot, 1));
    const splash = Array.from({ length: SLOTS }, () => new Vector4(0, -999, 0, -99));
    const m = new ShaderMaterial({
      uniforms: { uSplash: { value: splash }, uTime: U.uTime, uDpr: U.uDpr, uSkyAmb: U.uSkyAmb, uSunColor: U.uSunColor },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: NormalBlending,
    });
    m.userData.next = -1;
    return { geo: g, mat: m };
  }, []);

  useFrame(() => {
    const list = mat.uniforms.uSplash.value;
    while (env.splashes.length) {
      const s = env.splashes.shift();
      mat.userData.next = (mat.userData.next + 1) % SLOTS;
      list[mat.userData.next].set(s.x, s.y, s.z, s.t);
    }
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}
