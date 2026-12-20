import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color, ConeGeometry, CylinderGeometry, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, Object3D, ShaderMaterial, Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../lib/random.js';
import { noise2 } from '../lib/noise.js';
import { TREE, treePlan } from '../lib/trees.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT, WIND } from '../shaders/chunks.js';

// Trees on the rim of the valley. Each crown is many leaf clumps whose surfaces are eaten away by
// 3D noise, so the outline is ragged and sky shows through, and they are lit as one rounded mass
// (normals point out from the crown's centre) with darker insides, as real foliage is.
const vert = /* glsl */ `
uniform float uSway;
attribute vec4 aCrown;   // crown centre (xyz) and radius
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
varying vec3 vIn;        // position within the crown, in crown radii
${WIND}
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vIn = (wp.xyz - aCrown.xyz) / max(aCrown.w, 0.01);
  float above = clamp(vIn.y * 0.5 + 0.5, 0.0, 1.0);
  wp.xyz += windOffset(aCrown.xyz, aCrown.x * 0.1) * above * aCrown.w * 0.05 * uSway;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = instanceColor;
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const frag = /* glsl */ `
uniform float uLeafy;    // 0 bark, 1 broadleaf, 2 needles
varying vec3 vC;
varying vec3 vN;
varying vec3 vW;
varying vec3 vIn;
${LIGHT}
${CLOUD_SHADOW}
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 V = normalize(cameraPosition - vW);
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  vec3 alb = vC;
  float camD = length(cameraPosition - vW);
  if (uLeafy < 0.5) {
    // Bark: vertical furrows; pale bark (birch) gets dark bands.
    float furrow = n3(vec3(vW.x * 9.0, vW.y * 1.2, vW.z * 9.0));
    alb *= 0.7 + 0.45 * furrow;
    if (vC.r > 0.45) alb *= 1.0 - 0.75 * smoothstep(0.62, 0.7, n3(vec3(vW.x * 3.0, vW.y * 7.0, vW.z * 3.0)));
    vec3 col = shade(alb, n, vW, 0.4, 0.0);
    gl_FragColor = vec4(fogged(col, vW), 1.0);
    ${OUTPUT}
    return;
  }
  float scale = uLeafy > 1.5 ? 7.0 : 4.2;
  float fine = n3(vW * scale * 5.5 + 2.0);   // single leaves and leaf sprays
  float leaf = n3(vW * scale) * 0.5 + n3(vW * scale * 2.3 + 7.0) * 0.3 + fine * 0.2 * (1.0 - smoothstep(25.0, 70.0, camD));
  float edge = 1.0 - abs(dot(n, V));
  // Ragged leafy edge; up close more gaps open, far away the crown stays solid.
  float cut = (uLeafy > 1.5 ? 0.2 : 0.3) + edge * (uLeafy > 1.5 ? 0.3 : 0.38) - smoothstep(40.0, 120.0, camD) * 0.25;
  if (leaf < cut) discard;

  vec3 sphereN = uLeafy > 1.5 ? normalize(vec3(vIn.x, 0.45, vIn.z)) : normalize(vIn + vec3(0.0, 0.25, 0.0));
  vec3 jit = vec3(n3(vW * 9.0), n3(vW * 9.0 + 3.1), n3(vW * 9.0 + 6.7)) - 0.5;
  vec3 N = normalize(mix(n, sphereN, 0.6) + jit * 0.6);
  float r = length(vIn);
  float ao = mix(0.32, 1.0, smoothstep(0.25, 1.0, r)) * mix(0.55, 1.0, smoothstep(-0.9, 0.5, vIn.y));
  ao *= mix(0.7, 1.0, smoothstep(cut, cut + 0.25, leaf));        // the gaps between leaves are dark
  alb *= (0.62 + 0.5 * n3(vW * 13.0) + 0.3 * (fine - 0.5) * (1.0 - smoothstep(25.0, 70.0, camD))) * ao;
  alb *= mix(vec3(0.92, 1.02, 0.9), vec3(1.08, 0.98, 1.06), n3(vW * 0.35)); // a slightly different green tree to tree
  float sunSide = max(dot(N, uSunDir), 0.0);
  alb = mix(alb, alb * vec3(1.25, 1.22, 0.75), sunSide * 0.35); // sunlit leaves turn yellow-green
  vec3 col = shade(alb, N, vW, 0.3, uLeafy > 1.5 ? 0.15 : 0.45);
  col += alb * uSunColor * pow(max(dot(reflect(-uSunDir, N), V), 0.0), 12.0) * 0.12 * gSunVis; // glossy leaves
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
    const k = 1 + noise2(x * 2.3 + y * 1.7, z * 2.1 - y * 1.3) * 0.3;
    p.setXYZ(i, x * k, y * k * 0.85, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** One tier of a spruce: a skirt of branches with drooping, jagged tips. */
function tierGeometry() {
  const g = new ConeGeometry(1, 1, 20, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) + 0.5; // 0 at the rim, 1 at the tip
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const rim = 1 - y;
    const k = 1 + (Math.sin(a * 7) * 0.22 + noise2(a * 2, 3.3) * 0.15) * rim;
    p.setXYZ(i, x * k, y - rim * rim * 0.35 * (0.8 + 0.4 * Math.sin(a * 7 + 1)), z * k);
  }
  g.computeVertexNormals();
  return g;
}

const CLUMPS = 16;
const TIERS = 8;
const LIMBS = 4;

function attachCrown(geo, n) {
  const a = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
  geo.setAttribute('aCrown', a);
  return a;
}

export default function Trees({ count = 140 }) {
  const clumpRef = useRef();
  const woodRef = useRef();
  const coneRef = useRef();
  const plan = useMemo(() => treePlan(count), [count]);
  const cap = plan.length;
  const clumpGeo = useMemo(() => clumpGeometry(), []);
  const woodGeo = useMemo(() => new CylinderGeometry(0.55, 1, 1, 7, 1, true).translate(0, 0.5, 0), []);
  const coneGeo = useMemo(() => tierGeometry(), []);
  const makeMat = (sway, leafy) => new ShaderMaterial({
    uniforms: { ...U, uSway: { value: sway }, uLeafy: { value: leafy } }, vertexShader: vert, fragmentShader: frag, side: DoubleSide,
  });
  const leafMat = useMemo(() => makeMat(1, 1), []);
  const woodMat = useMemo(() => makeMat(0.15, 0), []);
  const coneMat = useMemo(() => makeMat(0.4, 2), []);

  useLayoutEffect(() => {
    const rand = mulberry32(7);
    const o = new Object3D();
    const c = new Color();
    const v = new Vector3();
    const greens = {
      [TREE.oak]: ['#2c4a1c', '#36551f', '#3f5f24', '#2f4c22', '#48642a'],
      [TREE.birch]: ['#56742e', '#5f7d34', '#4d6b2a'],
      [TREE.poplar]: ['#3a5a24', '#42622a'],
      [TREE.bush]: ['#33521f', '#3d5a25', '#2b4520'],
    };
    const needles = ['#1b3523', '#213d28', '#183020', '#25402a'];
    const crownA = attachCrown(clumpGeo, cap * CLUMPS);
    const woodA = attachCrown(woodGeo, cap * (LIMBS + 1));
    const coneA = attachCrown(coneGeo, cap * TIERS);
    let clumps = 0;
    let wood = 0;
    let cones = 0;
    const putWood = (x, y, z, lean, len, rad, col, cx, cy, cz, cr) => {
      o.position.set(x, y, z);
      o.rotation.set(lean, rand() * 6.28, 0, 'YXZ'); // lean over, then turn to a random side
      o.scale.set(rad, len, rad);
      o.updateMatrix();
      woodRef.current.setMatrixAt(wood, o.matrix);
      woodRef.current.setColorAt(wood, col);
      woodA.setXYZW(wood, cx, cy, cz, cr);
      wood++;
    };
    const putClump = (x, y, z, s, flat, col, cx, cy, cz, cr) => {
      o.position.set(x, y, z);
      o.rotation.set(rand() * 0.6, rand() * 6.28, rand() * 0.6, 'XYZ');
      o.scale.set(s, s * flat, s);
      o.updateMatrix();
      clumpRef.current.setMatrixAt(clumps, o.matrix);
      clumpRef.current.setColorAt(clumps, col);
      crownA.setXYZW(clumps, cx, cy, cz, cr);
      clumps++;
    };

    for (const t of plan) {
      const { x, y, z, h, type } = t;
      if (type === TREE.spruce) {
        const tint = needles[Math.floor(rand() * needles.length)];
        const cy = y + h * 0.5;
        putWood(x, y - 0.3, z, 0, h * 0.7, h * 0.014, c.set('#2a211b'), x, cy, z, h * 0.5);
        const w0 = h * (0.24 + rand() * 0.06);
        for (let k = 0; k < TIERS; k++) {
          const f = k / TIERS;
          const w = w0 * (1 - f * 0.88) * (0.9 + rand() * 0.2);
          o.position.set(x, y + h * (0.1 + f * 0.8), z);
          o.rotation.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08, 'XYZ');
          o.scale.set(w, h * (0.2 - f * 0.06), w);
          o.updateMatrix();
          coneRef.current.setMatrixAt(cones, o.matrix);
          coneRef.current.setColorAt(cones, c.set(tint).multiplyScalar(0.8 + f * 0.45));
          coneA.setXYZW(cones, x, cy, z, h * 0.5);
          cones++;
        }
        continue;
      }
      const leaves = greens[type];
      const tint = new Color(leaves[Math.floor(rand() * leaves.length)]);
      if (type === TREE.bush) {
        const cy = y + h * 0.45;
        for (let k = 0; k < 5; k++) {
          const a = rand() * 6.28;
          const d = k === 0 ? 0 : h * 0.5 * rand();
          putClump(x + Math.cos(a) * d, y + h * (0.3 + rand() * 0.3), z + Math.sin(a) * d, h * (0.45 + rand() * 0.2), 0.8,
            c.copy(tint).multiplyScalar(0.85 + rand() * 0.3), x, cy, z, h * 0.8);
        }
        continue;
      }
      // Crown shape per type: oak wide and round, birch open and light, poplar a tall column.
      const shape = type === TREE.oak ? [0.4, 0.3, 0.64] : type === TREE.birch ? [0.28, 0.32, 0.66] : [0.14, 0.42, 0.56];
      const rx = h * shape[0];
      const ry = h * shape[1];
      const cy = y + h * shape[2];
      const cr = Math.max(rx, ry);
      const bark = type === TREE.birch ? new Color('#d9d4c6') : new Color('#4a4038').multiplyScalar(0.8 + rand() * 0.3);
      const twig = type === TREE.birch ? new Color('#5e564e') : bark; // birch twigs are dark, only the trunk is white
      const trunkTop = cy - ry * 0.3;
      putWood(x, y - 0.3, z, (rand() - 0.5) * 0.06, trunkTop - y + 0.3, h * (type === TREE.birch ? 0.022 : 0.038), bark, x, cy, z, cr);
      for (let k = 0; k < LIMBS; k++) {
        const lean = type === TREE.poplar ? 0.2 : 0.55 + rand() * 0.35;
        const ly = y + (trunkTop - y) * (0.55 + rand() * 0.4);
        putWood(x, ly, z, lean, (cy - ly) * 0.8 + rx * 0.25, h * 0.014, twig, x, cy, z, cr); // ends inside the crown
      }
      for (let k = 0; k < CLUMPS; k++) {
        // Points spread through the crown, pushed toward its outer shell where the leaves are.
        do v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 1e-4);
        v.normalize().multiplyScalar(0.35 + 0.65 * Math.sqrt(rand()));
        const s = cr * (k < 2 ? 0.55 : 0.3 + rand() * 0.16);
        putClump(x + v.x * rx * 0.75, cy + v.y * ry * 0.75, z + v.z * rx * 0.75, s, type === TREE.poplar ? 1.3 : 0.85,
          c.copy(tint).multiplyScalar(0.8 + rand() * 0.4), x, cy, z, cr);
      }
    }
    clumpRef.current.count = clumps;
    woodRef.current.count = wood;
    coneRef.current.count = cones;
    for (const m of [woodRef.current, clumpRef.current, coneRef.current]) {
      if (!m.instanceColor) m.setColorAt(0, c.set('#000000'));
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.geometry.attributes.aCrown.needsUpdate = true;
    }
  }, [plan, cap, clumpGeo, woodGeo, coneGeo]);

  return (
    <group>
      <instancedMesh ref={woodRef} args={[woodGeo, woodMat, cap * (LIMBS + 1)]} frustumCulled={false} />
      <instancedMesh ref={clumpRef} args={[clumpGeo, leafMat, cap * CLUMPS]} frustumCulled={false} />
      <instancedMesh ref={coneRef} args={[coneGeo, coneMat, cap * TIERS]} frustumCulled={false} />
    </group>
  );
}
