import { create } from 'zustand';
import { loadSaved, save } from '../lib/storage.js';
import { WEATHER_PRESETS } from '../lib/weather.js';
import { guessLocation } from '../lib/sun.js';
import { SPECIES } from '../lib/species.js';

const saved = loadSaved() || {};
const validPlant = (p) => p && Number.isInteger(p.s) && p.s >= 0 && p.s < SPECIES.length
  && Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.t);
const savedWeather = WEATHER_PRESETS[saved.weatherKind] ? saved.weatherKind : 'clear';
export const MAX_PLANTS = 1500;
let toastId = 0;

export const GROW_MS = { fast: 60 * 1000, real: 3 * 24 * 3600 * 1000 };

export const useStore = create((set, get) => ({
  // Which dock panel is open: 'plant' | 'stars' | 'share' | 'reel' | 'sky' | null. Look mode = null.
  panel: null,
  tool: 'look', // 'look' | 'plant' | 'water' | 'dig'
  species: Number.isInteger(saved.species) && saved.species >= 0 ? Math.min(saved.species, SPECIES.length - 1) : 0,
  variants: saved.variants && typeof saved.variants === 'object' && !Array.isArray(saved.variants) ? saved.variants : {}, // species id → colour index
  plants: Array.isArray(saved.plants) ? saved.plants.filter(validPlant).map((p) => ({ ...p, v: Number.isInteger(p.v) ? p.v : 0 })) : [],
  growMode: saved.growMode === 'real' ? 'real' : 'fast',
  message: typeof saved.message === 'string' ? saved.message : 'for you',
  starStyle: { script: saved.starStyle?.script !== false, hearts: saved.starStyle?.hearts !== false },
  setStarStyle: (patch) => { set((s) => ({ starStyle: { ...s.starStyle, ...patch } })); persist(); },
  visiting: null, // { plants, message } when opened from a share link

  sky: {
    mode: 'live', // 'live' follows the clock; 'pick' uses `hour`
    hour: 18.6,
    location: Number.isFinite(saved.location?.lat) && Number.isFinite(saved.location?.lon) ? saved.location : null, // { lat, lon } once the visitor shares it
  },
  weather: { ...WEATHER_PRESETS[savedWeather], temp: null, source: 'manual' },
  // Live weather only if location is on and the visitor didn't last pick the weather by hand.
  liveWeatherWanted: !!saved.location && saved.liveWeather !== false,

  soundOn: false,
  starsRun: null, // { id, text, anchor? }
  reel: { phase: 'idle', aspect: 'portrait', res: 1080, sound: true, progress: 0 },
  toasts: [],
  hintDismissed: !!saved.hintDismissed,

  setPanel: (panel) => set((s) => ({ panel: s.panel === panel ? null : panel })),
  closePanel: () => set({ panel: null }),
  setTool: (tool) => set({ tool }),
  setSpecies: (species) => { set({ species, tool: 'plant' }); persist(); },
  setVariant: (species, v) => { set((s) => ({ variants: { ...s.variants, [SPECIES[species].id]: v }, species, tool: 'plant' })); persist(); },
  variantOf: (species) => get().variants[SPECIES[species].id] ?? 0,
  setGrowMode: (growMode) => {
    const { plants, growMode: old } = get();
    if (growMode === old) return;
    // Keep every flower at the same stage of growth when the growing time changes.
    const now = Date.now();
    const next = plants.map((p) => {
      const g = Math.min(1, Math.max(0, (now - p.t) / GROW_MS[old]));
      return { ...p, t: Math.round(now - g * GROW_MS[growMode]) };
    });
    set({ growMode, plants: next });
    persist();
  },
  setMessage: (message) => { set({ message }); persist(); },

  plant: (x, z) => {
    const { plants, species, visiting } = get();
    if (visiting) return false;
    if (plants.length >= MAX_PLANTS) {
      get().toast(`Your garden is full at ${MAX_PLANTS} flowers. Clear a few to plant more.`);
      return false;
    }
    const v = get().variantOf(species);
    set({ plants: [...plants, { s: species, v, x: +x.toFixed(2), z: +z.toFixed(2), t: Date.now() }] });
    persist();
    return true;
  },
  /** Watering moves every planted flower within `r` a quarter of the way further through its growth. */
  water: (x, z, r = 0.9) => {
    const { plants, growMode, visiting } = get();
    if (visiting) return 0;
    const step = GROW_MS[growMode] * 0.25;
    let n = 0;
    const next = plants.map((p) => {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > r * r) return p;
      n++;
      return { ...p, t: p.t - step };
    });
    if (n) { set({ plants: next }); persist(); }
    return n;
  },
  /** Dig up the planted flower nearest to (x, z), if one is within reach. */
  dig: (x, z, reach = 0.5) => {
    const { plants, visiting } = get();
    if (visiting) return false;
    let best = -1;
    let bestD = reach * reach;
    plants.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) return false;
    set({ plants: plants.filter((_, i) => i !== best) });
    persist();
    return true;
  },
  // Both are blocked while visiting: the shared garden is on screen, so changes to your own would be invisible.
  undoPlant: () => { if (get().visiting || !get().plants.length) return; set((s) => ({ plants: s.plants.slice(0, -1) })); persist(); },
  clearGarden: () => { if (get().visiting) return; set({ plants: [] }); persist(); },

  setSkyMode: (mode) => set((s) => {
    if (mode === 'pick' && s.sky.mode === 'live') {
      // Start picking from the current time instead of jumping to an old one.
      const d = new Date();
      const hour = Math.min(23.75, Math.round((d.getHours() + d.getMinutes() / 60) * 4) / 4);
      return { sky: { ...s.sky, mode, hour } };
    }
    return { sky: { ...s.sky, mode } };
  }),
  setHour: (hour) => set((s) => ({ sky: { ...s.sky, hour, mode: 'pick' } })),
  setLocation: (location) => { set((s) => ({ sky: { ...s.sky, location }, liveWeatherWanted: true })); persist(); },
  forgetLocation: () => {
    set((s) => ({ sky: { ...s.sky, location: null }, liveWeatherWanted: false, weather: { ...s.weather, source: 'manual', temp: null } }));
    persist();
  },
  setWeatherPreset: (kind) => {
    set({ weather: { ...WEATHER_PRESETS[kind], temp: null, source: 'manual' }, liveWeatherWanted: false });
    persist();
  },
  setLiveWeather: (w) => set({ weather: { ...w, source: 'live' } }),
  wantLiveWeather: () => { set({ liveWeatherWanted: true }); persist(); },

  setSound: (soundOn) => set({ soundOn }),
  writeInStars: (text, anchor) => set({ starsRun: { id: Date.now() + Math.random(), text, anchor } }),
  endStars: () => set({ starsRun: null }),

  setReel: (patch) => set((s) => ({ reel: { ...s.reel, ...patch } })),

  visit: (garden) => set({ visiting: garden, tool: 'look', panel: null }),
  leaveVisit: () => {
    set({ visiting: null });
    history.replaceState(null, '', window.location.pathname + window.location.search);
  },
  keepVisit: () => {
    const v = get().visiting;
    if (!v) return;
    const now = Date.now();
    set({ plants: v.plants.map((p) => ({ ...p, t: now - GROW_MS.real })), message: v.message || get().message, visiting: null });
    history.replaceState(null, '', window.location.pathname + window.location.search);
    persist();
    get().toast('Saved. This garden is yours now.');
  },

  dismissHint: () => { if (!get().hintDismissed) { set({ hintDismissed: true }); persist(); } },

  toast: (text) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, text }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
  },
}));

function persist() {
  const s = useStore.getState();
  save({
    plants: s.plants,
    species: s.species,
    variants: s.variants,
    growMode: s.growMode,
    message: s.message,
    starStyle: s.starStyle,
    location: s.sky.location,
    hintDismissed: s.hintDismissed,
    weatherKind: s.weather.source === 'manual' ? s.weather.kind : undefined,
    liveWeather: s.liveWeatherWanted,
  });
}

/** The location used for the sky: the visitor's if shared, otherwise a time-zone guess. */
export function skyLocation() {
  return useStore.getState().sky.location ?? guessLocation();
}
