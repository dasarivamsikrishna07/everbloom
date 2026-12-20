import { useFrame } from '@react-three/fiber';
import { Color } from 'three';
import { env, U } from '../state/env.js';
import { useStore } from '../state/store.js';
import { sunPosition, moonPosition, directionFrom, guessLocation } from '../lib/sun.js';
import { skyPalette } from '../lib/palette.js';
import { clamp, lerp } from '../lib/random.js';

const GUESS = guessLocation();
const MOON_TINT = new Color('#a9bcff');
const POLLEN = new Color('#f2c14e');
const MOONLIGHT = new Color('#bccbff');
const tmp = new Color();
let uiTimer = 0;
let first = true;
let moonTimer = 0; // the moon's phase barely moves, so it is worked out once a second
let moonPhase = 0.5;

function angleLerp(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
}

/** Runs before every other frame callback: time, sun, moon, weather, palette → shared uniforms. */
export default function SkyController() {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    env.dt = dt;
    env.time += dt;
    U.uTime.value = env.time;

    const s = useStore.getState();
    const loc = s.sky.location ?? GUESS;
    let date = new Date();
    if (s.sky.mode === 'pick') {
      const h = s.sky.hour;
      date.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
    }
    const sun = sunPosition(date, loc.lat, loc.lon);
    moonTimer -= dt;
    if (moonTimer <= 0 || first) { moonTimer = 1; moonPhase = moonPosition(date, loc.lat, loc.lon).phase; }
    let elev = sun.elevDeg;
    let az = sun.azDeg;
    // Always hang the moon over the valley, in front of the home view, a little off centre.
    let mElev = 19;
    let mAz = 18;
    env.moonPhase = 0.5 + (moonPhase - 0.5) * 0.45;

    if (env.reelSky) {
      ({ elev, az, moonElev: mElev, moonAz: mAz } = env.reelSky);
    } else if (env.starsOverride > 0) {
      const o = env.starsOverride;
      elev = lerp(elev, Math.min(elev, -14), o);
      mElev = lerp(mElev, 33, o); // clear of the message: high, to the right
      mAz = lerp(mAz, 27, o);
    }

    const k = env.reelSky || first ? 1 : 1 - Math.exp(-dt * 3);
    env.sunElev = lerp(env.sunElev, elev, k);
    env.sunAz = angleLerp(env.sunAz, az, k);
    directionFrom(env.sunElev, env.sunAz, env.sunDir);
    directionFrom(mElev, mAz, env.moonDir);

    // Weather eases toward the chosen state over a couple of seconds.
    const w = s.weather;
    const wk = first ? 1 : 1 - Math.exp(-dt * 1.3); // about 3 s, so picking Clear clears the fog promptly
    for (const key of ['cloud', 'rain', 'snow', 'fog', 'wind', 'storm']) {
      env.weather[key] = lerp(env.weather[key], w[key] ?? 0, wk);
    }
    first = false;
    const ew = env.weather;

    const pal = skyPalette(env.sunElev, ew, env.palette);
    U.uSunColor.value.copy(pal.sun);
    U.uSkyAmb.value.copy(pal.sky);
    U.uGroundAmb.value.copy(pal.gnd);
    U.uFogColor.value.copy(pal.fog);
    U.uFogDensity.value = pal.fogDensity;
    U.uZenith.value.copy(pal.zen);
    U.uHorizon.value.copy(pal.hor);
    U.uGlow.value.copy(pal.glow);
    U.uStars.value = pal.stars;
    U.uDay.value = pal.day;
    U.uCloud.value = ew.cloud;
    U.uRain.value = ew.rain;
    U.uSnow.value = ew.snow;
    // Plants get wet quickly in rain and dry over about half a minute once it stops.
    const wetTarget = clamp(ew.rain * 1.4, 0, 1);
    U.uWet.value += (wetTarget - U.uWet.value) * (1 - Math.exp(-dt * (wetTarget > U.uWet.value ? 0.8 : 0.08)));
    U.uMoonPhase.value = env.moonPhase;

    const fullness = 1 - Math.abs(env.moonPhase - 0.5) * 2; // 0 new … 1 full
    const moonUp = clamp(env.moonDir.y * 6, 0, 1);
    U.uMoonColor.value.copy(MOON_TINT).multiplyScalar((0.55 + 0.5 * fullness) * moonUp * (1 - ew.cloud * 0.8) * (1 - pal.day));

    // Wind: direction wanders slowly; strength follows the weather.
    const ang = 0.6 + Math.sin(env.time * 0.03) * 0.6;
    const str = 0.05 + ew.wind * 0.32;
    U.uWind.value.set(Math.cos(ang) * str, Math.sin(ang) * str);
    U.uGust.value = 0.2 + ew.wind * 0.9;

    // Lightning.
    if (ew.storm > 0.5 && Math.random() < dt * 0.09) {
      env.flash = 1;
      env.thunder.push(0.6 + Math.random() * 2.2);
    }
    env.flash *= Math.exp(-dt * 7);
    U.uFlash.value = env.flash * (0.55 + 0.45 * Math.sin(env.time * 90)) * 0.7;

    // Tint the interface with the sky, twice a second.
    uiTimer -= dt;
    if (uiTimer <= 0) {
      uiTimer = 0.5;
      const root = document.documentElement.style;
      tmp.copy(pal.zen).lerp(pal.hor, 0.18).multiplyScalar(0.42);
      root.setProperty('--sky-ink', `#${tmp.getHexString()}`);
      tmp.copy(MOONLIGHT).lerp(POLLEN, pal.day);
      root.setProperty('--sky-accent', `#${tmp.getHexString()}`);
    }
  }, -10);
  return null;
}
