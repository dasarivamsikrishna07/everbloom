import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, CylinderGeometry, IcosahedronGeometry, Object3D, ShaderMaterial } from 'three';
import { heightAt } from '../lib/terrain.js';
import { mulberry32 } from '../lib/random.js';
import { noise2 } from '../lib/noise.js';
import { U } from '../state/env.js';
import { LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Low-poly trees around the rim of the valley: faceted canopies catch sunset light nicely.
const vert = /* glsl */ `
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
uniform float uSway;
${WIND}
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float above = max(wp.y - root.y, 0.0);
  wp.xyz += windOffset(root, root.x * 0.1) * above * 0.05 * uSway;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = instanceColor;
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const frag = /* glsl */ `
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
${LIGHT}
void main() {
  vec3 col = shade(vC, normalize(vN), vW, 0.3, 0.25);
  col = fogged(col, vW);
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

function canopyGeometry() {
  const g = new IcosahedronGeometry(1, 1); // already non-indexed: faceted
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + noise2(x * 2.1 + y * 1.3, z * 2.3 - y) * 0.16;
    p.setXYZ(i, x * k, y * k * 1.1, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export default function Trees({ count = 140 }) {
  const canopyRef = useRef();
  const trunkRef = useRef();
  const canopyGeo = useMemo(canopyGeometry, []);
  const trunkGeo = useMemo(() => new CylinderGeometry(0.12, 0.2, 1, 5).translate(0, 0.5, 0), []);
  const makeMat = (sway) => new ShaderMaterial({ uniforms: { ...U, uSway: { value: sway } }, vertexShader: vert, fragmentShader: frag });
  const canopyMat = useMemo(() => makeMat(1), []);
  const trunkMat = useMemo(() => makeMat(0.3), []);
  const blobs = 3;

  useLayoutEffect(() => {
    const rand = mulberry32(99);
    const o = new Object3D();
    const c = new Color();
    const greens = ['#1f3a1c', '#27461f', '#2f4f22', '#35512a', '#1b3320'].map((h) => new Color(h));
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 30) {
      const a = rand() * Math.PI * 2;
      const r = 52 + rand() * 50;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (noise2(x * 0.05, z * 0.05) < -0.15) continue; // groves, with gaps between them
      const y = heightAt(x, z);
      const h = 2.2 + rand() * 3.4;
      o.position.set(x, y - 0.2, z);
      o.rotation.set(0, rand() * 6.28, 0);
      o.scale.set(1 + h * 0.08, h * 0.55, 1 + h * 0.08);
      o.updateMatrix();
      trunkRef.current.setMatrixAt(placed, o.matrix);
      trunkRef.current.setColorAt(placed, c.set('#3b2a1d'));
      const base = greens[Math.floor(rand() * greens.length)];
      for (let b = 0; b < blobs; b++) {
        const s = h * (0.42 - b * 0.08) * (0.9 + rand() * 0.25);
        o.position.set(x + (rand() - 0.5) * h * 0.25, y + h * (0.55 + b * 0.24), z + (rand() - 0.5) * h * 0.25);
        o.rotation.set(rand(), rand() * 6.28, rand());
        o.scale.set(s, s * 0.9, s);
        o.updateMatrix();
        canopyRef.current.setMatrixAt(placed * blobs + b, o.matrix);
        canopyRef.current.setColorAt(placed * blobs + b, c.copy(base).multiplyScalar(0.85 + rand() * 0.3));
      }
      placed++;
    }
    trunkRef.current.count = placed;
    canopyRef.current.count = placed * blobs;
    for (const m of [trunkRef.current, canopyRef.current]) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [count]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, count]} />
      <instancedMesh ref={canopyRef} args={[canopyGeo, canopyMat, count * blobs]} />
    </group>
  );
}
