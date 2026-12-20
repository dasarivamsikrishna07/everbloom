import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry } from 'three';
import { fbm } from '../lib/noise.js';
import { smoothstep } from '../lib/random.js';
import { heightAt } from '../lib/terrain.js';
import { U } from '../state/env.js';
import { CLOUD_SHADOW, LIGHT, OUTPUT } from '../shaders/chunks.js';
import { ShaderMaterial } from 'three';

// A ring of forested ridges and mountains beyond the valley, fading blue into the distance.
const R0 = 108;
const R1 = 620;

function ridged(x, z) {
  let a = 0;
  let amp = 1;
  let f = 1;
  for (let i = 0; i < 5; i++) {
    const n = 1 - Math.abs(fbm(x * f, z * f, 1));
    a += n * n * amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return a;
}

export function mountainAt(x, z) {
  const r = Math.hypot(x, z);
  const far = smoothstep(125, 420, r);
  const peaks = ridged(x * 0.0055 + 3, z * 0.0055 - 7) * (12 + 46 * far);
  const shoulder = fbm(x * 0.012, z * 0.012, 3) * 6;
  const h = 22 + peaks * smoothstep(118, 200, r) + shoulder;
  // Meet the valley's own hills under their edge, so there is no seam.
  return r < 150 ? h * smoothstep(112, 150, r) + (heightAt(x, z) - 2) * (1 - smoothstep(112, 150, r)) : h;
}

const vert = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  vN = normalize(normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform float uDay;
${LIGHT}
${CLOUD_SHADOW}
void main() {
  gSunVis = cloudShadow(vW);
  vec3 n = normalize(vN);
  vec2 q = vW.xz;
  float slope = 1.0 - n.y;
  float hgt = vW.y;
  // Forest on the lower slopes, as a canopy of dark tree crowns; meadow and scree higher up; bare rock on steep faces.
  float canopy = csNoise(q * 0.55) * 0.55 + csNoise(q * 1.9 + 3.0) * 0.45;
  vec3 forest = mix(vec3(0.03, 0.06, 0.03), vec3(0.07, 0.11, 0.045), canopy);
  vec3 meadow = mix(vec3(0.055, 0.1, 0.04), vec3(0.11, 0.15, 0.065), csNoise(q * 0.08)); // green alpine pasture, not dry khaki
  vec3 rock = mix(vec3(0.16, 0.16, 0.16), vec3(0.27, 0.27, 0.28), csNoise(q * 0.3 + 9.0));
  float treeLine = 62.0 + csNoise(q * 0.02) * 20.0;
  float forested = (1.0 - smoothstep(treeLine - 15.0, treeLine + 10.0, hgt)) * (1.0 - smoothstep(0.35, 0.55, slope));
  forested *= smoothstep(0.35, 0.55, csNoise(q * 0.03 + 2.0) + 0.25);  // clearings
  vec3 alb = mix(meadow, forest, forested);
  alb = mix(alb, rock, smoothstep(0.42, 0.62, slope + csNoise(q * 0.15) * 0.15) * (1.0 - forested * 0.7));
  // Crumpled detail lighting, so slopes read as ridges and gullies.
  vec3 bump = vec3(csNoise(q * 0.21) - 0.5, 0.0, csNoise(q * 0.21 + 17.0) - 0.5);
  n = normalize(n + bump * 0.6);
  vec3 col = shade(alb, n, vW, 0.15, 0.0);
  // Aerial perspective: distance turns it toward the sky colour at the horizon.
  float d = length(vW - cameraPosition);
  float haze = 1.0 - exp(-pow(d * max(uFogDensity, 0.002) * 0.75, 1.2));
  vec3 air = mix(uFogColor, uHorizon, 0.6 * uDay); // by night, the same haze as everything else
  air = mix(air, uZenith * 1.15 + uHorizon * 0.15, 0.32 * uDay);   // distance turns hills blue, as air does
  col = mix(col, air, clamp(haze, 0.0, 0.94));
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

export default function Mountains({ rings = 70, segs = 360 }) {
  const geometry = useMemo(() => {
    const pos = new Float32Array((rings + 1) * (segs + 1) * 3);
    let k = 0;
    for (let i = 0; i <= rings; i++) {
      const r = R0 + (R1 - R0) * Math.pow(i / rings, 1.6); // rings closer together near the valley
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        pos.set([x, mountainAt(x, z), z], k);
        k += 3;
      }
    }
    const idx = [];
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * (segs + 1) + j;
        const b = a + segs + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [rings, segs]);
  const material = useMemo(() => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag }), []);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
