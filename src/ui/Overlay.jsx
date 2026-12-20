import { useEffect, useState } from 'react';
import { radioKeys } from './radioKeys.js';
import { useMoreBelow } from './useMoreBelow.js';
import { useStore } from '../state/store.js';
import { WEATHER_ORDER, WEATHER_PRESETS } from '../lib/weather.js';
import { formatClock, guessLocation, sunPosition } from '../lib/sun.js';
import { audio } from '../audio/engine.js';
import { REEL_SECONDS } from '../scene/ReelDirector.jsx';
import { PlantPanel, ReelPanel, SharePanel, StarsPanel } from './Panels.jsx';
import {
  IconClear, IconClose, IconCloudy, IconFog, IconLive, IconLook, IconMoon, IconPlant, IconRain, IconShare,
  IconSnow, IconSoundOff, IconSoundOn, IconStars, IconStorm, IconSun, IconVideo, Sprig,
} from './icons.jsx';

const WEATHER_ICONS = { clear: IconClear, cloudy: IconCloudy, rain: IconRain, storm: IconStorm, snow: IconSnow, fog: IconFog };

function hourLabel(h) {
  const d = new Date();
  d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  return formatClock(d);
}

function useTicker(ms) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

function TopBar() {
  const plants = useStore((s) => s.plants);
  const visiting = useStore((s) => s.visiting);
  let status = 'A wild meadow, waiting for you';
  if (visiting) status = `A shared garden of ${visiting.plants.length} flowers`;
  else if (plants.length) status = `${plants.length} ${plants.length === 1 ? 'flower' : 'flowers'} planted by you`;
  return (
    <div className="topbar">
      <h1 className="wordmark"><Sprig className="sprig" />Everbloom</h1>
      <p className="status">{status}</p>
    </div>
  );
}

function SkyChip() {
  useTicker(15000);
  const sky = useStore((s) => s.sky);
  const weather = useStore((s) => s.weather);
  const open = useStore((s) => s.panel === 'sky');
  const setPanel = useStore((s) => s.setPanel);
  const time = sky.mode === 'pick' ? hourLabel(sky.hour) : formatClock(new Date());
  const loc = sky.location ?? guessLocation();
  const when = new Date();
  if (sky.mode === 'pick') when.setHours(Math.floor(sky.hour), Math.round((sky.hour % 1) * 60), 0, 0);
  const night = sunPosition(when, loc.lat, loc.lon).elevDeg < -2;
  const parts = [time, weather.label?.toLowerCase()];
  if (weather.temp != null) parts.push(`${weather.temp}°C`);
  const extra = parts.slice(1).filter(Boolean).join(', ');
  return (
    <button type="button" className={`sky-chip${open ? ' on' : ''}`} onClick={() => setPanel('sky')} aria-expanded={open} aria-label={`Sky and weather: ${parts.join(', ')}`}>
      <span className="sky-chip-icon">{night ? <IconMoon /> : <IconSun />}</span>
      <span className="sky-chip-time">{time}</span>
      {extra && <span className="sky-chip-extra">{extra}</span>}
    </button>
  );
}

function SkyPanel() {
  const moreRef = useMoreBelow();
  const sky = useStore((s) => s.sky);
  const weather = useStore((s) => s.weather);
  const setSkyMode = useStore((s) => s.setSkyMode);
  const setHour = useStore((s) => s.setHour);
  const setWeatherPreset = useStore((s) => s.setWeatherPreset);
  const setLocation = useStore((s) => s.setLocation);
  const forgetLocation = useStore((s) => s.forgetLocation);
  const wantLive = useStore((s) => s.wantLiveWeather);
  const toast = useStore((s) => s.toast);
  const close = useStore((s) => s.closePanel);
  const [locating, setLocating] = useState(false);
  useTicker(15000);
  const now = new Date();
  // In "Right now" mode the slider shows the real clock; dragging it switches to "Pick a time".
  const shownHour = sky.mode === 'live' ? Math.round((now.getHours() + now.getMinutes() / 60) * 4) / 4 % 24 : sky.hour;

  const locate = () => {
    if (!navigator.geolocation) { toast("This browser can't share a location. The sky follows your time zone."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setLocation({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) });
        toast('Sun, moon and weather now follow your location.');
      },
      () => {
        setLocating(false);
        toast('Location is off, so the sky follows your time zone instead.');
      },
      { maximumAge: 3600_000, timeout: 12_000 },
    );
  };

  return (
    <section ref={moreRef} className="panel sky-panel" aria-label="Sky and weather">
      <header className="panel-head">
        <h2>Sky and weather</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label="Close panel"><IconClose /></button>
      </header>
      <div className="row">
        <span className="row-label">Time</span>
        <div className="segmented" role="radiogroup" onKeyDown={radioKeys} aria-label="Time of day">
          <button type="button" role="radio" aria-checked={sky.mode === 'live'} tabIndex={(sky.mode === 'live') ? 0 : -1} className={sky.mode === 'live' ? 'on' : ''} onClick={() => setSkyMode('live')}>Right now</button>
          <button type="button" role="radio" aria-checked={sky.mode === 'pick'} tabIndex={(sky.mode === 'pick') ? 0 : -1} className={sky.mode === 'pick' ? 'on' : ''} onClick={() => setSkyMode('pick')}>Pick a time</button>
        </div>
      </div>
      <label className="field slider">
        <span className="slider-head">
          <span className="clock">{sky.mode === 'live' ? formatClock(now) : hourLabel(sky.hour)}</span>
          <span className="slider-hint">{sky.mode === 'live' ? 'Drag to choose another hour' : 'Drag through the day'}</span>
        </span>
        <input
          type="range" min={0} max={23.75} step={0.25} value={Math.min(23.75, shownHour)}
          onChange={(e) => setHour(+e.target.value)} aria-label="Time of day"
          style={{ '--fill': `${(Math.min(23.75, shownHour) / 23.75) * 100}%` }}
        />
        <span className="slider-scale" aria-hidden><span>Midnight</span><span>Noon</span><span>Midnight</span></span>
      </label>
      <div className="row wrap">
        <span className="row-label">Weather</span>
        <div className="chips" role="radiogroup" onKeyDown={radioKeys} aria-label="Weather">
          {sky.location && (
            <button type="button" role="radio" aria-checked={weather.source === 'live'} tabIndex={(weather.source === 'live') ? 0 : -1} className={weather.source === 'live' ? 'on' : ''} onClick={wantLive}><IconLive />Live</button>
          )}
          {WEATHER_ORDER.map((k) => {
            const on = weather.source === 'manual' && weather.kind === k;
            const Icon = WEATHER_ICONS[k];
            return (
              <button type="button" key={k} role="radio" aria-checked={on} tabIndex={(on) ? 0 : -1} className={on ? 'on' : ''} onClick={() => setWeatherPreset(k)}>
                {Icon && <Icon />}
                {WEATHER_PRESETS[k].label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="row actions">
        {sky.location ? (
          <>
            <p className="note small">Using your location for the sun, the moon and live weather.</p>
            <button type="button" className="btn ghost" onClick={forgetLocation}>Stop using location</button>
          </>
        ) : (
          <>
            <p className="note small">The sky follows your time zone. Share your location for the real sun position and live weather.</p>
            <button type="button" className="btn primary" onClick={locate} disabled={locating}>{locating ? 'Finding you…' : 'Use my location'}</button>
          </>
        )}
      </div>
    </section>
  );
}

function Dock() {
  const tool = useStore((s) => s.tool);
  const panel = useStore((s) => s.panel);
  const setTool = useStore((s) => s.setTool);
  const setPanel = useStore((s) => s.setPanel);
  const closePanel = useStore((s) => s.closePanel);
  const soundOn = useStore((s) => s.soundOn);
  const setSound = useStore((s) => s.setSound);

  const toggleSound = () => {
    if (soundOn) { audio.stop(); setSound(false); } else { audio.start(); setSound(true); }
  };
  // `on` mirrors aria-pressed; `here` marks the one place you are right now (the open panel, or Look).
  const item = (key, label, Icon, onClick, pressed, here = pressed) => (
    <button type="button" key={key} className={`dock-btn${pressed ? ' on' : ''}${here ? ' here' : ''}`} onClick={onClick} aria-pressed={pressed}>
      <Icon />
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="dock" aria-label="Tools">
      {item('look', 'Look', IconLook, () => { setTool('look'); closePanel(); }, tool === 'look' && !panel)}
      {item('plant', 'Garden', IconPlant, () => { if (tool === 'look') setTool('plant'); setPanel('plant'); }, tool !== 'look', panel === 'plant' || (tool !== 'look' && !panel))}
      <span className="dock-gap" aria-hidden />
      {item('stars', 'Stars', IconStars, () => setPanel('stars'), panel === 'stars')}
      {item('share', 'Share', IconShare, () => setPanel('share'), panel === 'share')}
      {item('reel', 'Video', IconVideo, () => setPanel('reel'), panel === 'reel')}
      <span className="dock-gap" aria-hidden />
      {item('sound', soundOn ? 'Sound on' : 'Sound off', soundOn ? IconSoundOn : IconSoundOff, toggleSound, soundOn)}
    </nav>
  );
}

function VisitBanner() {
  const visiting = useStore((s) => s.visiting);
  const leave = useStore((s) => s.leaveVisit);
  const keep = useStore((s) => s.keepVisit);
  const write = useStore((s) => s.writeInStars);
  if (!visiting) return null;
  return (
    <div className="banner" role="status">
      <span className="banner-text">You're visiting a garden someone shared with you.</span>
      <span className="banner-actions">
        {visiting.message && <button type="button" className="btn primary" onClick={() => write(visiting.message)}>Read their message</button>}
        <button type="button" className="btn ghost" onClick={keep}>Keep a copy</button>
        <button type="button" className="btn ghost" onClick={leave}>Back to my garden</button>
      </span>
    </div>
  );
}

function Hint() {
  const dismissed = useStore((s) => s.hintDismissed);
  const dismiss = useStore((s) => s.dismissHint);
  const panelOpen = useStore((s) => s.panel !== null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 5200);
    return () => clearTimeout(id);
  }, []);
  // A panel takes the same space at the bottom, so the tip waits while one is open.
  if (dismissed || !ready || panelOpen) return null;
  return (
    <div className="hint" role="note">
      <p>Drag to look around. Brush over the flowers to wake them, or open Garden to plant your own.</p>
      <button type="button" className="icon-btn" onClick={dismiss} aria-label="Dismiss tip"><IconClose /></button>
    </div>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}
    </div>
  );
}

export function ReelStatus() {
  const reel = useStore((s) => s.reel);
  const setReel = useStore((s) => s.setReel);
  const secs = Math.min(REEL_SECONDS, Math.round(reel.progress * REEL_SECONDS));
  const label = reel.phase === 'recording' ? `Recording, ${secs} of ${REEL_SECONDS} seconds` : `Preview, ${secs} of ${REEL_SECONDS} seconds`;
  return (
    <div className="reel-status">
      <span className={`rec-dot${reel.phase === 'recording' ? '' : ' preview'}`} aria-hidden />
      {/* Screen readers hear only the phase; the seconds tick four times a second and would talk over everything. */}
      <span className="sr-only" role="status">{reel.phase === 'recording' ? 'Recording the video' : 'Previewing the video'}</span>
      <span className="reel-label" aria-hidden>{label}</span>
      <div className="bar" aria-hidden><i style={{ width: `${reel.progress * 100}%` }} /></div>
      <button type="button" className="btn ghost" onClick={() => setReel({ phase: 'idle', progress: 0 })}>
        {reel.phase === 'recording' ? 'Stop without saving' : 'Stop'}
      </button>
    </div>
  );
}

const PANELS = { plant: PlantPanel, stars: StarsPanel, share: SharePanel, reel: ReelPanel };

export default function Overlay() {
  const panel = useStore((s) => s.panel);
  const Body = PANELS[panel];
  return (
    <div className={`overlay${panel ? ` has-${panel}` : ''}`}>
      <header className="masthead">
        <TopBar />
        <SkyChip />
      </header>
      <VisitBanner />
      {/* Every panel lives in the bottom stack. On wide screens the Garden and Sky panels float to the
          left and right edges instead (see styles.css), so the ground in the middle stays free. */}
      <div className="bottom">
        <Toasts />
        <Hint />
        {panel === 'sky' && <SkyPanel />}
        {panel === 'plant' && <div className="side"><PlantPanel /></div>}
        {Body && panel !== 'plant' && <Body />}
        <Dock />
      </div>
    </div>
  );
}
