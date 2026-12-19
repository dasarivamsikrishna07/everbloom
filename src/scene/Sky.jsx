import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, ShaderMaterial } from 'three';
import { U } from '../state/env.js';
import { LIGHT, NOISE, OUTPUT } from '../shaders/chunks.js';

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
uniform float uTime;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform float uStars;
uniform float uCloud;
uniform float uMoonPhase;
uniform float uDay;
varying vec3 vDir;
${NOISE}
${LIGHT}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.42));

  // Light scattered around the sun, strongest along the horizon.
  float sd = dot(d, uSunDir);
  float band = exp(-abs(h) * 6.0);
  col += uGlow * pow(sd * 0.5 + 0.5, 6.0) * band * 0.9;
  col += uSunColor * (0.05 * pow(max(sd, 0.0), 10.0) + 0.4 * pow(max(sd, 0.0), 600.0));

  // Clouds on a curved layer.
  vec2 cuv = d.xz / (h + 0.18) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
  float n = fbm2(cuv * 1.4);
  float cover = mix(0.72, 0.28, uCloud);
  float cl = smoothstep(cover, cover + 0.22, n) * smoothstep(-0.02, 0.18, h);
  cl = max(cl, uCloud * uCloud * 0.8 * smoothstep(-0.02, 0.12, h));
  vec3 cloudLit = mix(uSkyAmb * 1.6 + uHorizon * 0.25, uSunColor * 0.32 + uSkyAmb, smoothstep(0.35, 0.9, n) * uDay);
  cloudLit += uGlow * 0.35 * pow(max(sd, 0.0), 3.0);
  cloudLit += vec3(uFlash) * 1.5;

  // Stars, a faint milky band, then the moon.
  float starMask = uStars * (1.0 - cl) * smoothstep(0.0, 0.12, h);
  if (starMask > 0.001) {
    vec3 sp = d * 95.0;
    vec3 id = floor(sp);
    vec3 f = fract(sp) - 0.5;
    float r = hash13(id);
    if (r > 0.982) {
      vec3 off = (vec3(hash13(id + 1.7), hash13(id + 3.1), hash13(id + 5.3)) - 0.5) * 0.5;
      float s = smoothstep(0.2, 0.0, length(f - off));
      float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r * 9.0) + r * 91.0);
      vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash13(id + 9.0));
      col += tint * s * tw * (2.0 + 6.0 * pow((r - 0.982) / 0.018, 4.0)) * starMask;
    }
    vec3 bandAxis = normalize(vec3(0.35, 0.55, 0.76));
    float mw = exp(-pow(dot(d, bandAxis), 2.0) * 22.0) * fbm2(d.xz * 9.0 + d.y * 4.0);
    col += vec3(0.32, 0.36, 0.55) * mw * 0.12 * starMask;
  }

  float md = dot(d, uMoonDir);
  float mr = 0.048;
  if (md > cos(mr * 1.6)) {
    vec3 up0 = abs(uMoonDir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 mx = normalize(cross(up0, uMoonDir));
    vec3 my = cross(uMoonDir, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / mr;
    float rr = dot(q, q);
    if (rr < 1.0) {
      vec3 nrm = vec3(q, sqrt(1.0 - rr));
      float ph = uMoonPhase * 6.2831853;
      vec3 L = vec3(sin(ph), 0.0, -cos(ph));
      float lit = smoothstep(-0.04, 0.1, dot(nrm, L));
      float mare = 0.78 + 0.22 * vnoise(q * 3.0 + 4.0);
      vec3 mcol = vec3(1.0, 0.96, 0.88) * mare * (lit * mix(2.6, 1.2, uDay) + 0.03);
      float edge = smoothstep(1.0, 0.94, sqrt(rr));
      col = mix(col, mcol, edge * smoothstep(-0.02, 0.02, h) * (1.0 - cl * 0.85) * (1.0 - smoothstep(0.25, 0.75, uDay) * 0.92));
    }
  }
  float moonHalo = pow(max(md, 0.0), 700.0) * 0.6 + pow(max(md, 0.0), 40.0) * 0.12;
  col += vec3(0.6, 0.7, 1.0) * moonHalo * (1.0 - uDay) * (1.0 - cl * 0.7) * smoothstep(-0.02, 0.05, uMoonDir.y);

  // The sun's disc (bright enough to bloom), hidden behind cloud.
  float disk = smoothstep(0.99962, 0.9998, sd);
  col += uSunColor * disk * 9.0 * (1.0 - cl * 0.92);

  col = mix(col, cloudLit, cl * 0.95);
  col = mix(col, uFogColor, smoothstep(0.03, -0.12, h));
  col = mix(col, uFogColor, clamp(uFogDensity * 9.0 - 0.06, 0.0, 0.85) * (1.0 - smoothstep(0.0, 0.5, h)));
  gl_FragColor = vec4(col, 1.0);
  ${OUTPUT}
}`;

export default function Sky() {
  const ref = useRef();
  const material = useMemo(
    () => new ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: frag, side: BackSide, depthWrite: false }),
    [],
  );
  useFrame(({ camera }) => ref.current.position.copy(camera.position));
  return (
    <mesh ref={ref} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[600, 48, 24]} />
    </mesh>
  );
}
