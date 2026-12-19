import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Object3D, ShaderMaterial } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt } from '../lib/terrain.js';
import { mulberry32 } from '../lib/random.js';
import { noise2 } from '../lib/noise.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Trees around the valley: broadleaf trees built from clusters of soft leaf clumps, and conifers
// built from stacked cones. The fragment shader breaks the surfaces into leafy speckle.
const vert = /* glsl */ `
uniform float uSway;
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
varying float vH;
${WIND}
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float above = max(position.y, 0.0);
  wp.xyz += windOffset(root, root.x * 0.1) * above * 0.06 * uSway;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = instanceColor;
  vW = wp.xyz;
  vH = position.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const frag = /* glsl */ `
uniform float uLeafy;
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
varying float vH;
${LIGHT}
${CLOUD_SHADOW}
float th(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  gSunVis = cloudShadow(vW);
  vec3 n = normalize(vN);
  vec3 alb = vC;
  if (uLeafy > 0.5) {
    // Leaf clumps: jitter the normal and brightness in small world-space cells.
    vec3 cell = floor(vW * 5.0);
    float r = th(cell);
    n = normalize(n + (vec3(th(cell + 1.3), th(cell + 2.7), th(cell + 4.1)) - 0.5) * 0.9);
    alb *= 0.72 + 0.5 * r;
    alb *= mix(0.55, 1.0, smoothstep(-0.6, 0.7, vH));   // self-shadowed underside
  }
  vec3 col = shade(alb, n, vW, 0.35, uLeafy * 0.35);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
  ${OUTPUT}
}`;

function clumpGeometry() {
  let g = new IcosahedronGeometry(1, 2);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + noise2(x * 2.3 + y * 1.7, z * 2.1 - y * 1.3) * 0.22;
    p.setXYZ(i, x * k, y * k * 0.9, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export default function Trees({ count = 140 }) {
  const clumpRef = useRef();
  const trunkRef = useRef();
  const coneRef = useRef();
  const clumpGeo = useMemo(clumpGeometry, []);
  const trunkGeo = useMemo(() => new CylinderGeometry(0.1, 0.2, 1, 6).translate(0, 0.5, 0), []);
  const coneGeo = useMemo(() => new ConeGeometry(1, 1.6, 9, 1).translate(0, 0.8, 0), []);
  const makeMat = (sway, leafy) => new ShaderMaterial({
    uniforms: { ...U, uSway: { value: sway }, uLeafy: { value: leafy } }, vertexShader: vert, fragmentShader: frag,
  });
  const leafMat = useMemo(() => makeMat(1, 1), []);
  const trunkMat = useMemo(() => makeMat(0.2, 0), []);
  const coneMat = useMemo(() => makeMat(0.5, 1), []);
  const CLUMPS = 7;
  const TIERS = 4;

  useLayoutEffect(() => {
    const rand = mulberry32(99);
    const o = new Object3D();
    const c = new Color();
    const broad = ['#2f4f22', '#3a5a26', '#456a2c', '#304c26', '#526f30'].map((h) => new Color(h));
    const needle = ['#1d3a26', '#23432b', '#1a3322'].map((h) => new Color(h));
    let trees = 0;
    let clumps = 0;
    let cones = 0;
    let guard = 0;
    while (trees < count && guard++ < count * 30) {
      const a = rand() * Math.PI * 2;
      const r = 52 + rand() * 52;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (noise2(x * 0.05, z * 0.05) < -0.15) continue; // groves, with gaps between them
      const y = heightAt(x, z);
      const conifer = noise2(x * 0.03 + 9, z * 0.03) > 0.25;
      const h = conifer ? 5 + rand() * 5 : 3.5 + rand() * 4;

      o.position.set(x, y - 0.2, z);
      o.rotation.set(0, rand() * 6.28, 0);
      o.scale.set(1 + h * 0.06, h * (conifer ? 0.3 : 0.5), 1 + h * 0.06);
      o.updateMatrix();
      trunkRef.current.setMatrixAt(trees, o.matrix);
      trunkRef.current.setColorAt(trees, c.set('#3b2a1d').multiplyScalar(0.8 + rand() * 0.3));

      if (conifer) {
        const tint = needle[Math.floor(rand() * needle.length)];
        for (let t = 0; t < TIERS; t++) {
          const f = t / TIERS;
          const w = h * 0.26 * (1 - f * 0.7);
          o.position.set(x, y + h * (0.18 + f * 0.62), z);
          o.rotation.set(0, rand() * 6.28, 0);
          o.scale.set(w, h * 0.22, w);
          o.updateMatrix();
          coneRef.current.setMatrixAt(cones, o.matrix);
          coneRef.current.setColorAt(cones, c.copy(tint).multiplyScalar(0.85 + f * 0.3));
          cones++;
        }
      } else {
        const tint = broad[Math.floor(rand() * broad.length)];
        const crownY = y + h * 0.62;
        for (let b = 0; b < CLUMPS; b++) {
          const ang = rand() * 6.28;
          const spread = b === 0 ? 0 : h * (0.18 + rand() * 0.16);
          const s = h * (b === 0 ? 0.36 : 0.2 + rand() * 0.1);
          o.position.set(x + Math.cos(ang) * spread, crownY + (rand() - 0.35) * h * 0.3, z + Math.sin(ang) * spread);
          o.rotation.set(rand(), rand() * 6.28, rand());
          o.scale.set(s, s * 0.85, s);
          o.updateMatrix();
          clumpRef.current.setMatrixAt(clumps, o.matrix);
          clumpRef.current.setColorAt(clumps, c.copy(tint).multiplyScalar(0.85 + rand() * 0.3));
          clumps++;
        }
      }
      trees++;
    }
    trunkRef.current.count = trees;
    clumpRef.current.count = clumps;
    coneRef.current.count = cones;
    for (const m of [trunkRef.current, clumpRef.current, coneRef.current]) {
      if (!m.instanceColor) m.setColorAt(0, c.set('#000000')); // the shader always reads instanceColor
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [count]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, count]} />
      <instancedMesh ref={clumpRef} args={[clumpGeo, leafMat, count * CLUMPS]} />
      <instancedMesh ref={coneRef} args={[coneGeo, coneMat, count * TIERS]} />
    </group>
  );
}
