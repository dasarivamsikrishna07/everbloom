import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import Scene from './scene/Scene.jsx';
import Overlay, { ReelStatus } from './ui/Overlay.jsx';
import { useStore } from './state/store.js';
import { decodeGarden } from './lib/share.js';
import { fetchLiveWeather } from './lib/weather.js';
import { SPECIES } from './lib/species.js';

function detectQuality() {
  const q = new URLSearchParams(window.location.search).get('q');
  if (q === 'low' || q === 'medium' || q === 'high') return q;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (coarse && Math.min(window.innerWidth, window.innerHeight) < 600) return 'low';
  if ((navigator.hardwareConcurrency ?? 8) < 8 || coarse) return 'medium';
  return 'high';
}

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // hand the test context back to the browser
    return !!gl;
  } catch {
    return false;
  }
}

/** Opens a garden from a share link (#g=…), and plays its message once the camera has landed. */
function useSharedGarden() {
  useEffect(() => {
    let timer;
    const read = () => {
      clearTimeout(timer);
      const st = useStore.getState();
      const m = window.location.hash.match(/^#g=([A-Za-z0-9_-]+)$/);
      if (!m) {
        // Back to a plain URL (for example with the browser's Back button) returns to your own garden.
        if (st.visiting) useStore.setState({ visiting: null });
        return;
      }
      const garden = decodeGarden(m[1], SPECIES.length);
      if (!garden) { st.toast("That garden link is damaged, so your own garden is showing."); return; }
      st.visit(garden);
      if (garden.message) {
        // Only play it if they're still looking at this garden when the camera lands.
        timer = setTimeout(() => { if (useStore.getState().visiting === garden) useStore.getState().writeInStars(garden.message); }, 6500);
      }
    };
    read();
    window.addEventListener('hashchange', read);
    return () => { window.removeEventListener('hashchange', read); clearTimeout(timer); };
  }, []);
}

/** Live weather every 15 minutes while the visitor has opted in with their location. */
function useLiveWeather() {
  const location = useStore((s) => s.sky.location);
  const wanted = useStore((s) => s.liveWeatherWanted);
  useEffect(() => {
    if (!location || !wanted) return undefined;
    const ctrl = new AbortController();
    const load = () => fetchLiveWeather(location.lat, location.lon, ctrl.signal)
      .then((w) => { if (useStore.getState().liveWeatherWanted) useStore.getState().setLiveWeather(w); })
      .catch((e) => { if (e.name !== 'AbortError') useStore.getState().toast("Live weather didn't load. Pick the weather by hand for now."); });
    load();
    const id = setInterval(load, 15 * 60 * 1000);
    return () => { ctrl.abort(); clearInterval(id); };
  }, [location, wanted]);
}

function useKeyboard() {
  useEffect(() => {
    const onKey = (e) => {
      const s = useStore.getState();
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === 'Escape') {
        if (s.reel.phase !== 'idle') s.setReel({ phase: 'idle', progress: 0 });
        else if (s.panel) s.closePanel();
        else s.setTool('look');
        return;
      }
      if (typing || s.reel.phase !== 'idle') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); s.undoPlant(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // 1–9 and 0 pick the first ten flowers; [ and ] step through all fifteen.
      const pickSpecies = (i) => {
        const n = SPECIES.length;
        const next = ((i % n) + n) % n;
        s.setSpecies(next);
        // One note at a time, however fast the keys are pressed.
        useStore.setState((st) => ({ toasts: st.toasts.filter((t) => !t.text.startsWith('Planting ')) }));
        s.toast(`Planting ${SPECIES[next].name.toLowerCase()}`);
      };
      if (/^[0-9]$/.test(e.key)) {
        const i = e.key === '0' ? 9 : Number(e.key) - 1;
        if (i < SPECIES.length) pickSpecies(i);
      } else if (e.key === ']') pickSpecies(s.species + 1);
      else if (e.key === '[') pickSpecies(s.species - 1);
      else if (e.key === 'p') s.setTool('plant');
      else if (e.key === 'l') s.setTool('look');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function useWindowSize() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

export default function App() {
  const quality = useMemo(detectQuality, []);
  const webgl = useMemo(hasWebGL2, []);
  const reel = useStore((s) => s.reel);
  const win = useWindowSize();
  useSharedGarden();
  useLiveWeather();
  useKeyboard();

  const active = reel.phase !== 'idle';
  // Render as sharp as the screen allows, stepping down only while frames run slow.
  const maxDpr = quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1.25;
  const [dprCap, setDprCap] = useState(maxDpr);
  let stageStyle;
  if (active) {
    const long = reel.res === 720 ? 1280 : 1920;
    const short = reel.res === 720 ? 720 : 1080;
    const W = reel.aspect === 'portrait' ? short : long;
    const H = reel.aspect === 'portrait' ? long : short;
    const scale = Math.min((win.w - 32) / W, (win.h - 96) / H);
    stageStyle = { width: W, height: H, transform: `translate(-50%, calc(-50% - 28px)) scale(${scale})` };
  }

  if (!webgl) {
    return (
      <main className="fallback">
        <h1 className="wordmark">Everbloom</h1>
        <p>This garden needs WebGL 2, which this browser has turned off or doesn't support. Try a recent Chrome, Edge, Firefox or Safari.</p>
      </main>
    );
  }

  return (
    <div className={`app${active ? ' is-reel' : ''}`}>
      <div className="stage" style={stageStyle}>
        <Canvas
          flat
          dpr={active ? 1 : [1, dprCap]}
          camera={{ fov: 50, near: 0.1, far: 1500, position: [0, 34, 62] }}
          gl={{ antialias: false, powerPreference: 'high-performance', alpha: false }}
          resize={{ offsetSize: true }}
        >
          <PerformanceMonitor
            bounds={() => [45, 58]}
            flipflops={4}
            onDecline={() => setDprCap((c) => Math.max(1, +(c - 0.25).toFixed(2)))}
            onIncline={() => setDprCap((c) => Math.min(maxDpr, +(c + 0.25).toFixed(2)))}
            onFallback={() => setDprCap(1)}
          />
          <Suspense fallback={null}>
            <Scene quality={quality} />
          </Suspense>
        </Canvas>
      </div>
      {active ? <ReelStatus /> : <Overlay />}
    </div>
  );
}
