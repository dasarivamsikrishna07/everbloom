import { Color } from 'three';
import { clamp, smoothstep } from './random.js';

// Sky and light colours keyed by sun elevation (degrees). Hex values are sRGB; three.js
// converts them to linear when we set them on a Color, so shaders work in linear light.
// sunI / skyI / gndI are intensities folded into the light colours.
const KEYS = [
  { e: -20, zen: '#050a1e', hor: '#16244f', glow: '#000000', sun: '#000000', sunI: 0.0, sky: '#5470c0', skyI: 0.55, gnd: '#223260', gndI: 0.3 },
  { e: -10, zen: '#081030', hor: '#1f2d62', glow: '#1a1238', sun: '#000000', sunI: 0.0, sky: '#5a70c4', skyI: 0.6, gnd: '#253060', gndI: 0.3 },
  { e: -4, zen: '#131d4c', hor: '#5a4a86', glow: '#a14b5a', sun: '#000000', sunI: 0.0, sky: '#6a6aa8', skyI: 0.6, gnd: '#2f2848', gndI: 0.3 },
  { e: 0, zen: '#1f3270', hor: '#e9876a', glow: '#ff6a3d', sun: '#ff6a35', sunI: 0.45, sky: '#7a6a9a', skyI: 0.32, gnd: '#3a2a2a', gndI: 0.1 },
  { e: 4, zen: '#3466b4', hor: '#ffb57a', glow: '#ff8a4a', sun: '#ff8d4c', sunI: 1.5, sky: '#8a93bc', skyI: 0.45, gnd: '#4a3a2a', gndI: 0.14 },
  { e: 12, zen: '#4a86d6', hor: '#ffd29a', glow: '#ffb070', sun: '#ffc584', sunI: 2.6, sky: '#9fb6d6', skyI: 0.55, gnd: '#4a4a32', gndI: 0.18 },
  { e: 28, zen: '#3f80dc', hor: '#c4e0f5', glow: '#fff0d0', sun: '#fff0db', sunI: 3.0, sky: '#a9c6e6', skyI: 0.65, gnd: '#4f5a3a', gndI: 0.2 },
  { e: 75, zen: '#2c68cc', hor: '#cde6f7', glow: '#ffffff', sun: '#ffffff', sunI: 3.2, sky: '#b4d0ee', skyI: 0.7, gnd: '#566040', gndI: 0.22 },
];

const toColors = (k) => ({
  e: k.e,
  zen: new Color(k.zen),
  hor: new Color(k.hor),
  glow: new Color(k.glow),
  sun: new Color(k.sun).multiplyScalar(k.sunI),
  sky: new Color(k.sky).multiplyScalar(k.skyI),
  gnd: new Color(k.gnd).multiplyScalar(k.gndI),
});
const CKEYS = KEYS.map(toColors);
const OVERCAST = new Color('#8f99a8');
const OVERCAST_NIGHT = new Color('#1c2333');

/** Fills `out` (an object of Colors + numbers) for a given sun elevation and weather. */
const GREY = new Color();
const GREY_DIM = new Color();

export function skyPalette(elev, weather, out) {
  let i = 0;
  while (i < CKEYS.length - 2 && elev > CKEYS[i + 1].e) i++;
  const a = CKEYS[i];
  const b = CKEYS[i + 1];
  const t = clamp((elev - a.e) / (b.e - a.e), 0, 1);
  for (const k of ['zen', 'hor', 'glow', 'sun', 'sky', 'gnd']) out[k].copy(a[k]).lerp(b[k], t);

  const day = smoothstep(-6, 10, elev);
  const cloud = clamp(weather.cloud, 0, 1);
  const grey = GREY.copy(OVERCAST_NIGHT).lerp(OVERCAST, day); // scratch colours: this runs every frame
  // Clouds: greyer, flatter sky, weaker sun, a little more soft light.
  out.zen.lerp(GREY_DIM.copy(grey).multiplyScalar(0.75), cloud * 0.8);
  out.hor.lerp(grey, cloud * 0.75);
  out.glow.multiplyScalar(1 - cloud * 0.6);
  out.sun.multiplyScalar(1 - cloud * 0.78 - weather.rain * 0.1);
  out.sky.multiplyScalar(1 + cloud * 0.25 * day);
  out.fog.copy(out.hor).lerp(out.zen, 0.18 * day).lerp(grey, weather.fog * 0.7 + cloud * 0.2);
  out.fogDensity = 0.0019 + cloud * 0.0025 + weather.fog * 0.05 + weather.rain * 0.011 + weather.snow * 0.013;
  out.day = day;
  out.stars = smoothstep(-2, -11, elev) * (1 - cloud * 0.95);
  return out;
}

export function makePaletteTarget() {
  return {
    zen: new Color(), hor: new Color(), glow: new Color(), sun: new Color(),
    sky: new Color(), gnd: new Color(), fog: new Color(), fogDensity: 0.006, day: 1, stars: 0,
  };
}
