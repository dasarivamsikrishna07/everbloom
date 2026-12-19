import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ShaderMaterial } from 'three';
import { env } from '../state/env.js';
import { useStore } from '../state/store.js';
import { SPECIES } from '../lib/species.js';
import { WORLD } from '../lib/terrain.js';

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uOk;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float ring = smoothstep(0.08, 0.0, abs(d - 0.8 - sin(uTime * 3.0) * 0.05));
  float pip = smoothstep(0.16, 0.08, d);
  vec3 c = mix(vec3(1.0, 0.35, 0.3), uColor, uOk);
  gl_FragColor = vec4(c * 1.6, (ring + pip) * 0.85);
}`;

/** A small pulsing ring on the ground showing where the next seed will go. */
export default function PlantCursor() {
  const ref = useRef();
  const tool = useStore((s) => s.tool);
  const species = useStore((s) => s.species);
  const mat = useMemo(() => new ShaderMaterial({
    uniforms: { uColor: { value: new Color() }, uTime: { value: 0 }, uOk: { value: 1 } },
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: AdditiveBlending,
  }), []);
  const variant = useStore((s) => s.variants[SPECIES[species].id] ?? 0);
  const sp = SPECIES[species];
  mat.uniforms.uColor.value.set(tool === 'water' ? '#6fb8ff' : tool === 'dig' ? '#c98a4a' : (sp.variants[variant] ?? sp.variants[0])[2]);

  useFrame(() => {
    const m = ref.current;
    const p = env.pointer;
    m.visible = tool !== 'look' && p.hit;
    if (!m.visible) return;
    m.position.set(p.x, p.y + 0.03, p.z);
    mat.uniforms.uTime.value = env.time;
    mat.uniforms.uOk.value = tool !== 'plant' || Math.hypot(p.x, p.z) <= WORLD.plantRadius ? 1 : 0;
  });

  return (
    <mesh ref={ref} material={mat} rotation-x={-Math.PI / 2} renderOrder={3}>
      <planeGeometry args={[0.7, 0.7]} />
    </mesh>
  );
}
