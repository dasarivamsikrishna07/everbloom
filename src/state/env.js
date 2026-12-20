import { Color, Vector2, Vector3 } from 'three';
import { makePaletteTarget } from '../lib/palette.js';

// Per-frame mutable state. Written by SkyController / Picker / directors, read by everything
// else inside useFrame. Kept out of React so 60 fps updates never re-render components.
export const env = {
  time: 0,
  dt: 0,
  sunElev: 10,
  sunAz: 250,
  sunDir: new Vector3(0, 1, 0),
  moonDir: new Vector3(0, -1, 0),
  moonPhase: 0.3,
  palette: makePaletteTarget(),
  weather: { cloud: 0.1, rain: 0, snow: 0, fog: 0, wind: 0.25, storm: 0 },
  flash: 0,
  thunder: [], // queued thunder delays (s), drained by audio
  splashes: [], // watering-can splashes { x, y, z, t }
  brush: { x: 0, z: 0, r: 1.4, active: false },
  pointer: { hit: false, x: 0, y: 0, z: 0, ndcX: 0, ndcY: 0 },
  starsOverride: 0, // 0..1: how far the sky is pushed to night by the stars effect
  reelSky: null, // { elev, az, moonElev, moonAz } while the video is playing
  controls: null,
  introDone: false,
};

const c = () => ({ value: new Color() });

// Shared shader uniforms. Every material spreads these, so they all see the same objects.
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: env.sunDir },
  uSunColor: c(),
  uMoonDir: { value: env.moonDir },
  uMoonColor: c(),
  uSkyAmb: c(),
  uGroundAmb: c(),
  uFogColor: c(),
  uFogDensity: { value: 0.006 },
  uWind: { value: new Vector2(0.1, 0.05) },
  uGust: { value: 0.3 },
  uFlash: { value: 0 },
  uDay: { value: 1 },
  uZenith: c(),
  uHorizon: c(),
  uGlow: c(),
  uStars: { value: 0 },
  uCloud: { value: 0 },
  uMoonPhase: { value: 0.3 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 }, // how wet the plants are: rises with rain, dries slowly after
  uDpr: { value: 1 },
};
