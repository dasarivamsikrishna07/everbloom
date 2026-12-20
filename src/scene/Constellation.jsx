import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from 'three';
import { env, U } from '../state/env.js';
import { useStore } from '../state/store.js';
import { mulberry32, smoothstep } from '../lib/random.js';
import { OUTPUT } from '../shaders/chunks.js';
import { audio } from '../audio/engine.js';

// "Write it in the stars": petals lift off the flowers, drift up, and settle as stars that
// spell the message, in handwriting or in bold letters joined like a constellation, with
// hearts drawn in stars around it and a little stardust.

export const FONT_FAMILY = 'Bricolage Grotesque Variable';
const SCRIPT_FAMILY = 'Dancing Script';
const fontFor = (script) => (script ? `700 ${FONT_PX}px "${SCRIPT_FAMILY}", cursive` : `800 ${FONT_PX}px "${FONT_FAMILY}", system-ui, sans-serif`);
const FONT_PX = 160;
const DIST = 160;
const ELEV = (24 * Math.PI) / 180;
const T = { lift: 1.2, liftSpread: 2.2, flight: 4.0, linesFrom: 6.6, linesTo: 10.2, fadeFrom: 19, fadeTo: 22 };

const starVert = /* glsl */ `
attribute vec3 aStart;
attribute vec3 aTarget;
attribute vec2 aRand; // delay, seed
attribute float aKind; // 0 letter, 1 heart, 2 stardust
uniform float uT;
uniform float uDpr;
varying float vP;
varying float vSeed;
varying float vKind;
void main() {
  float p = clamp((uT - ${T.lift.toFixed(2)} - aRand.x * ${T.liftSpread.toFixed(2)}) / ${T.flight.toFixed(2)}, 0.0, 1.0);
  float e = p * p * (3.0 - 2.0 * p);
  vec3 pos = mix(aStart, aTarget, e);
  float sw = sin(p * 3.14159);
  pos += vec3(sin(aRand.y * 40.0 + uT * 1.3), 0.0, cos(aRand.y * 31.0 + uT * 1.1)) * sw * 7.0;
  pos.y += sw * sw * 5.0;
  vec4 mv = viewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float petal = 0.09 * 700.0 / max(-mv.z, 0.5);
  float tw = 0.85 + 0.15 * sin(uT * 3.0 + aRand.y * 50.0);
  float star = aKind > 1.5 ? (1.5 + 2.5 * fract(aRand.y * 17.0)) * (0.4 + 0.6 * abs(sin(uT * (0.8 + aRand.x * 2.0) + aRand.y * 30.0)))
             : (3.6 + 2.8 * fract(aRand.y * 13.0)) * tw;
  if (aKind > 0.5 && aKind < 1.5) star *= 1.0 + 0.18 * pow(max(sin(uT * 2.4), 0.0), 8.0); // hearts beat
  gl_PointSize = clamp(mix(petal, star, smoothstep(0.55, 1.0, p)), 1.0, 40.0) * uDpr;
  vP = p;
  vSeed = aRand.y;
  vKind = aKind;
}`;

const starFrag = /* glsl */ `
uniform float uFade;
varying float vP;
varying float vSeed;
varying float vKind;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  if (d > 0.5) discard;
  float k = smoothstep(0.6, 1.0, vP);
  float core = smoothstep(0.5, 0.0, d);
  float glint = k * (smoothstep(0.06, 0.0, abs(q.x)) + smoothstep(0.06, 0.0, abs(q.y))) * smoothstep(0.5, 0.05, d) * 0.7;
  vec3 petal = mix(vec3(1.0, 0.55, 0.66), vec3(1.0, 0.85, 0.6), fract(vSeed * 7.0));
  vec3 starCol = vKind > 0.5 && vKind < 1.5 ? vec3(1.0, 0.72, 0.84) * 3.0 : vec3(1.0, 0.96, 0.9) * 3.2;
  vec3 c = mix(petal * 1.4, starCol, k) * (core * core + glint);
  gl_FragColor = vec4(c, smoothstep(0.0, 0.04, vP) * uFade);
  ${OUTPUT}
}`;

const lineVert = /* glsl */ `
attribute float aOrder;
attribute float aHeart;
varying float vOrder;
varying float vHeart;
void main() {
  vOrder = aOrder;
  vHeart = aHeart;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const lineFrag = /* glsl */ `
uniform float uLine;
uniform float uFade;
varying float vOrder;
varying float vHeart;
void main() {
  float a = smoothstep(vOrder, vOrder + 0.04, uLine) * uFade * mix(0.55, 0.4, vHeart);
  gl_FragColor = vec4(mix(vec3(0.65, 0.75, 1.0), vec3(1.0, 0.6, 0.78), vHeart) * 1.6, a);
  ${OUTPUT}
}`;

/** Draws the text to a canvas and turns its filled pixels into well-spaced stars + edges. */
function sampleText(lines, script) {
  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d', { willReadFrequently: true });
  const font = fontFor(script);
  ctx.font = font;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const lineH = FONT_PX * (script ? 1.4 : 1.12);
  const W = Math.ceil(Math.max(...widths)) + 80;
  const H = Math.ceil(lineH * lines.length) + 40;
  cvs.width = W;
  cvs.height = H;
  ctx.font = font;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 20 + lineH * (i + 0.5)));
  const img = ctx.getImageData(0, 0, W, H).data;
  const filled = (x, y) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= W || yi >= H) return false;
    return img[(yi * W + xi) * 4 + 3] > 120;
  };

  const rand = mulberry32(lines.join('|').length * 977 + 13);
  const candidates = [];
  const step = script ? 2 : 4;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (filled(x, y)) candidates.push([x + (rand() - 0.5) * 3, y + (rand() - 0.5) * 3]);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const MIN = script ? 5.5 : 16;
  const MAX = script ? 1800 : 420;
  const stars = [];
  for (const c of candidates) {
    if (stars.length >= MAX) break;
    if (!filled(c[0], c[1])) continue;
    let ok = true;
    for (const s of stars) {
      const dx = s[0] - c[0];
      const dy = s[1] - c[1];
      if (dx * dx + dy * dy < MIN * MIN) { ok = false; break; }
    }
    if (ok) stars.push(c);
  }

  // Join each star to its nearest neighbours when the segment stays inside the letter.
  // Handwriting is left as a trail of stars; joining lines only suit the bold letters.
  const edges = [];
  if (script) return { stars, edges, W, H };
  const degree = new Array(stars.length).fill(0);
  const seen = new Set();
  const lineOf = (y) => Math.min(lines.length - 1, Math.max(0, Math.floor((y - 20) / lineH)));
  stars.forEach((a, i) => {
    const near = stars
      .map((b, j) => [j, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2])
      .filter(([j, d]) => j !== i && d < 30 * 30)
      .sort((p, q) => p[1] - q[1])
      .slice(0, 3);
    for (const [j] of near) {
      if (degree[i] >= 2 || degree[j] >= 2) continue;
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (seen.has(key)) continue;
      const b = stars[j];
      let inside = true;
      for (const t of [0.25, 0.5, 0.75]) if (!filled(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) inside = false;
      if (!inside) continue;
      seen.add(key);
      degree[i]++;
      degree[j]++;
      const mx = (a[0] + b[0]) / 2;
      edges.push({ i, j, key: lineOf((a[1] + b[1]) / 2) * 100000 + mx });
    }
  });
  edges.sort((p, q) => p.key - q.key);
  return { stars, edges, W, H };
}

function splitInTwo(text) {
  const words = text.split(' ');
  let best = [text];
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const diff = Math.abs(a.length - b.length);
    if (diff < bestDiff) { bestDiff = diff; best = [a, b]; }
  }
  return best;
}

// A heart outline as n points, centred on 0 with a height of about 1.
function heartPoints(n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([x / 32, (y + 2) / 30]);
  }
  return pts;
}

async function layout(run, camera, aspect) {
  const text = Array.from(run.text.trim()).slice(0, 40).join(''); // by character, so emoji stay whole
  const style = run.style ?? useStore.getState().starStyle ?? { script: true, hearts: true };
  const script = !!style.script;
  try { await document.fonts?.load(fontFor(script)); } catch { /* fall back to system font */ }
  // Lay the words out from where the viewer stands, so wait for the opening flight to land.
  for (let i = 0; i < 60 && !run.anchor && !env.introDone; i++) await new Promise((r) => setTimeout(r, 150));

  const pos = new Vector3().fromArray(run.anchor?.pos ?? camera.position.toArray());
  const dir = new Vector3().fromArray(run.anchor?.dir ?? camera.getWorldDirection(new Vector3()).toArray());
  dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
  dir.normalize();
  const Y = new Vector3(0, 1, 0);
  const center = pos.clone().addScaledVector(dir, DIST * Math.cos(ELEV)).addScaledVector(Y, DIST * Math.sin(ELEV));
  const toC = center.clone().sub(pos).normalize();
  const up = Y.clone().addScaledVector(toC, -Y.dot(toC)).normalize();
  const right = new Vector3().crossVectors(toC, up).normalize();

  const vfov = ((run.anchor?.fov ?? camera.fov) * Math.PI) / 180;
  const asp = run.anchor?.aspect ?? aspect;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * asp);
  const maxW = 2 * DIST * Math.tan(Math.min(hfov, 1.6) / 2) * (style.hearts ? 0.62 : 0.8);

  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = fontFor(script);
  let lines = [text];
  const cap = script ? 0.25 : 0.17;
  let pxScale = Math.min(cap, maxW / ctx.measureText(text).width);
  if (pxScale < 0.11 && text.includes(' ')) {
    lines = splitInTwo(text);
    pxScale = Math.min(cap, maxW / Math.max(...lines.map((l) => ctx.measureText(l).width)));
  }

  const { stars, edges, W, H } = sampleText(lines, script);
  const at = (x, y) => center.clone().addScaledVector(right, x).addScaledVector(up, y); // plane coords, world units
  const targets = stars.map(([x, y]) => at((x - W / 2) * pxScale, (H / 2 - y) * pxScale));
  const kinds = stars.map(() => 0);
  const rnd = mulberry32(text.length * 131 + 5);

  // Hearts drawn in stars around the message, each joined into a loop.
  const heartEdges = [];
  const tw = W * pxScale * 0.92;
  const th = H * pxScale;
  if (style.hearts) {
    const hs = Math.max(th * 0.3, 6);
    const spots = [
      [-tw / 2 - hs * 0.9, th * 0.05, 1.0, 0.18], [tw / 2 + hs * 0.9, th * 0.0, 1.0, -0.18],
      [-tw * 0.3, th / 2 + hs * 0.2, 0.62, 0.1], [tw * 0.32, th / 2 + hs * 0.25, 0.7, -0.12],
      [-tw / 2 - hs * 0.4, th / 2 + hs * 0.35, 0.45, 0.25], [tw / 2 + hs * 0.35, -th / 2 - hs * 0.35, 0.5, -0.2],
    ];
    for (const [cx, cy, sc, rot] of spots) {
      const n = Math.round(38 * Math.sqrt(sc)) + 8;
      const first = targets.length;
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      for (const [hx, hy] of heartPoints(n)) {
        const x = (hx * cr - hy * sr) * hs * sc * 1.15;
        const y = (hx * sr + hy * cr) * hs * sc;
        targets.push(at(cx + x, cy + y));
        kinds.push(1);
      }
      for (let i = 0; i < n; i++) heartEdges.push([first + i, first + ((i + 1) % n), i / n]);
    }
  }
  // Stardust: faint twinkles scattered around the words.
  const dust = Math.round(script ? 260 : 160);
  for (let i = 0; i < dust; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd());
    targets.push(at(Math.cos(a) * r * (tw * 0.75 + 20), Math.sin(a) * r * (th * 1.3 + 12)));
    kinds.push(2);
  }

  // Petals start on real flower heads near the viewer.
  const pool = (env.flowers ?? []).filter((f) => (f.x - pos.x) ** 2 + (f.z - pos.z) ** 2 < 18 * 18);
  const src = pool.length ? pool : env.flowers ?? [];
  const rand = mulberry32(stars.length * 31 + 7);
  const n = targets.length;
  const aStart = new Float32Array(n * 3);
  const aTarget = new Float32Array(n * 3);
  const aRand = new Float32Array(n * 2);
  const aKind = new Float32Array(kinds);
  for (let i = 0; i < n; i++) {
    const f = src.length ? src[Math.floor(rand() * src.length)] : { x: pos.x + (rand() - 0.5) * 10, y: 0, z: pos.z - 4, stemH: 0.5 };
    aStart.set([f.x, f.y + f.stemH, f.z], i * 3);
    aTarget.set(targets[i].toArray(), i * 3);
    aRand.set([rand(), rand()], i * 2);
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new BufferAttribute(aTarget.slice(), 3));
  starGeo.setAttribute('aStart', new BufferAttribute(aStart, 3));
  starGeo.setAttribute('aTarget', new BufferAttribute(aTarget, 3));
  starGeo.setAttribute('aRand', new BufferAttribute(aRand, 2));
  starGeo.setAttribute('aKind', new BufferAttribute(aKind, 1));

  const all = [...edges.map((e, k) => [e.i, e.j, 0, edges.length > 1 ? k / (edges.length - 1) : 0]), ...heartEdges.map(([i, j, f]) => [i, j, 1, f])];
  const lp = new Float32Array(all.length * 6);
  const lo = new Float32Array(all.length * 2);
  const lh = new Float32Array(all.length * 2);
  all.forEach(([i, j, heart, order], k) => {
    lp.set(targets[i].toArray(), k * 6);
    lp.set(targets[j].toArray(), k * 6 + 3);
    // Letters draw in reading order; every heart traces itself at the same time.
    lo[k * 2] = order * 0.96;
    lo[k * 2 + 1] = order * 0.96;
    lh[k * 2] = heart;
    lh[k * 2 + 1] = heart;
  });
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new BufferAttribute(lp, 3));
  lineGeo.setAttribute('aOrder', new BufferAttribute(lo, 1));
  lineGeo.setAttribute('aHeart', new BufferAttribute(lh, 1));

  return { starGeo, lineGeo, lookAt: pos.clone().addScaledVector(toC, 12) };
}

export default function Constellation() {
  const run = useStore((s) => s.starsRun);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const [built, setBuilt] = useState(null);
  const clock = useRef({ start: null, savedTarget: null, chimed: false });

  const uniforms = useMemo(() => ({ uT: { value: 0 }, uFade: { value: 1 }, uLine: { value: 0 }, uDpr: U.uDpr }), []);
  const mats = useMemo(() => ({
    star: new ShaderMaterial({ uniforms, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, blending: AdditiveBlending }),
    line: new ShaderMaterial({ uniforms, vertexShader: lineVert, fragmentShader: lineFrag, transparent: true, depthWrite: false, blending: AdditiveBlending }),
  }), [uniforms]);

  useEffect(() => {
    if (!run?.text?.trim()) { setBuilt(null); return undefined; }
    let cancelled = false;
    layout(run, camera, size.width / size.height).then((b) => { if (!cancelled) setBuilt({ ...b, id: run.id }); });
    return () => { cancelled = true; };
    // Layout is fixed at the moment the message is written; later camera moves don't re-layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  useEffect(() => () => { built?.starGeo.dispose(); built?.lineGeo.dispose(); }, [built]);

  // When the run ends (or is replaced), give the sky and the camera back.
  useEffect(() => () => {
    env.starsOverride = 0;
    const c = clock.current;
    if (c.savedTarget && env.controls && !env.reelSky) env.controls.target.copy(c.savedTarget);
    clock.current = { start: null, savedTarget: null, chimed: false };
  }, [run]);

  useFrame(() => {
    if (!built || !run || built.id !== run.id) return;
    const c = clock.current;
    if (c.start == null) {
      if (!env.reelSky && !env.introDone) { // wait for the opening flight to land, hidden
        uniforms.uT.value = 0;
        uniforms.uFade.value = 0;
        return;
      }
      c.start = env.time;
      if (!env.reelSky && env.controls) c.savedTarget = env.controls.target.clone();
    }
    const t = env.time - c.start;
    uniforms.uT.value = t;
    uniforms.uLine.value = smoothstep(T.linesFrom, T.linesTo, t);
    const fade = env.reelSky ? 1 : 1 - smoothstep(T.fadeFrom, T.fadeTo, t);
    uniforms.uFade.value = fade;

    if (!env.reelSky) {
      env.starsOverride = smoothstep(0, 2.5, t) * fade;
      const ctl = env.controls;
      if (ctl && c.savedTarget) {
        const k = 1 - Math.exp(-env.dt * 1.6);
        if (t < T.fadeFrom) ctl.target.lerp(built.lookAt, t < 4 ? k : 0);
        else ctl.target.lerp(c.savedTarget, k);
      }
    }
    if (!c.chimed && t > T.linesFrom) {
      c.chimed = true;
      audio.arpeggio(12, 3.4);
    }
    if (!env.reelSky && t > T.fadeTo) useStore.getState().endStars();
  });

  if (!built || built.id !== run?.id) return null;
  return (
    <group>
      <points geometry={built.starGeo} material={mats.star} frustumCulled={false} renderOrder={5} />
      <lineSegments geometry={built.lineGeo} material={mats.line} frustumCulled={false} renderOrder={4} />
    </group>
  );
}
