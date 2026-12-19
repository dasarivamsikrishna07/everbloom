import { create } from 'zustand';
import { loadSaved, save } from '../lib/storage.js';
import { WEATHER_PRESETS } from '../lib/weather.js';
import { guessLocation } from '../lib/sun.js';

const saved = loadSaved();
const MAX_PLANTS = 500;
let toastId = 0;

export const GROW_MS = { fast: 60 * 1000, real: 3 * 24 * 3600 * 1000 };

export const useStore = create((set, get) => ({
  // Which dock panel is open: 'plant' | 'stars' | 'share' | 'reel' | 'sky' | null. Look mode = null.
  panel: null,
  tool: 'look', // 'look' | 'plant'
  species: saved.species ?? 0,
  plants: Array.isArray(saved.plants) ? saved.plants : [],
  growMode: saved.growMode === 'real' ? 'real' : 'fast',
  message: typeof saved.message === 'string' ? saved.message : 'goodnight',
  visiting: null, // { plants, message } when opened from a share link

  sky: {
    mode: 'live', // 'live' follows the clock; 'pick' uses `hour`
    hour: 18.6,
    location: saved.location ?? null, // { lat, lon } once the visitor shares it
  },
  weather: { ...WEATHER_PRESETS.clear, label: 'Clear', temp: null, source: 'manual' },
  liveWeatherWanted: !!saved.location,

  soundOn: false,
  starsRun: null, // { id, text, anchor? }
  reel: { phase: 'idle', aspect: 'portrait', res: 1080, sound: true, progress: 0 },
  toasts: [],
  hintDismissed: !!saved.hintDismissed,

  setPanel: (panel) => set((s) => ({ panel: s.panel === panel ? null : panel })),
  closePanel: () => set({ panel: null }),
  setTool: (tool) => set({ tool }),
  setSpecies: (species) => { set({ species, tool: 'plant' }); persist(); },
  setGrowMode: (growMode) => { set({ growMode }); persist(); },
  setMessage: (message) => { set({ message }); persist(); },

  plant: (x, z) => {
    const { plants, species, visiting } = get();
    if (visiting) return false;
    if (plants.length >= MAX_PLANTS) {
      get().toast(`Your garden is full at ${MAX_PLANTS} flowers. Clear a few to plant more.`);
      return false;
    }
    set({ plants: [...plants, { s: species, x: +x.toFixed(2), z: +z.toFixed(2), t: Date.now() }] });
    persist();
    return true;
  },
  undoPlant: () => { set((s) => ({ plants: s.plants.slice(0, -1) })); persist(); },
  clearGarden: () => { set({ plants: [] }); persist(); },

  setSkyMode: (mode) => set((s) => ({ sky: { ...s.sky, mode } })),
  setHour: (hour) => set((s) => ({ sky: { ...s.sky, hour, mode: 'pick' } })),
  setLocation: (location) => { set((s) => ({ sky: { ...s.sky, location }, liveWeatherWanted: true })); persist(); },
  forgetLocation: () => {
    set((s) => ({ sky: { ...s.sky, location: null }, liveWeatherWanted: false, weather: { ...s.weather, source: 'manual', temp: null } }));
    persist();
  },
  setWeatherPreset: (kind) => set({
    weather: { ...WEATHER_PRESETS[kind], label: WEATHER_PRESETS[kind].label, temp: null, source: 'manual' },
    liveWeatherWanted: false,
  }),
  setLiveWeather: (w) => set({ weather: { ...w, source: 'live' } }),
  wantLiveWeather: () => set({ liveWeatherWanted: true }),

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
    growMode: s.growMode,
    message: s.message,
    location: s.sky.location,
    hintDismissed: s.hintDismissed,
  });
}

/** The location used for the sky: the visitor's if shared, otherwise a time-zone guess. */
export function skyLocation() {
  return useStore.getState().sky.location ?? guessLocation();
}
