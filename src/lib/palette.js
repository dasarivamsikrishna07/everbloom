import { Color } from 'three';
import { clamp, smoothstep } from './random.js';

// Sky and light colours keyed by sun elevation (degrees). Hex values are sRGB; three.js
// converts them to linear when we set them on a Color, so shaders work in linear light.
// sunI / skyI / gndI are intensities folded into the light colours.
const KEYS = [
  // Night: deep blue to violet, with enough moonlit sky light that the garden still reads.
  { e: -20, zen: '#060b26', hor: '#1d2760', glow: '#0a0820', sun: '#000000', sunI: 0.0, sky: '#6d80d8', skyI: 0.78, gnd: '#2a3470', gndI: 0.42 },
  { e: -10, zen: '#0a1036', hor: '#2a2c6e', glow: '#2a1a4a', sun: '#000000', sunI: 0.0, sky: '#7480d0', skyI: 0.78, gnd: '#2c3068', gndI: 0.4 },
  // Blue hour: violet zenith, rose and lavender at the horizon.
  { e: -4, zen: '#1b2058', hor: '#8a5a9a', glow: '#c25a78', sun: '#000000', sunI: 0.0, sky: '#8a78b8', skyI: 0.66, gnd: '#3a2e58', gndI: 0.32 },
  // Sunset: peach and pink sky over lavender, a low coral sun.
  { e: 0, zen: '#2c3a86', hor: '#f49a7e', glow: '#ff7a4a', sun: '#ff7038', sunI: 0.95, sky: '#b294b8', skyI: 0.58, gnd: '#6a4436', gndI: 0.22 },
  // Golden hour: warm, low, honey-coloured light.
  { e: 4, zen: '#3d6cbc', hor: '#ffbe86', glow: '#ff9a52', sun: '#ff9a4e', sunI: 2.15, sky: '#aea2c2', skyI: 0.6, gnd: '#6a5034', gndI: 0.22 },
  { e: 12, zen: '#4a86d6', hor: '#ffd8a4', glow: '#ffb878', sun: '#ffbf7a', sunI: 2.7, sky: '#a4b8d6', skyI: 0.58, gnd: '#504a32', gndI: 0.19 },
  // Morning to midday: fresh and clear.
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
