import { useMemo, useState } from 'react';
import { useStore } from '../state/store.js';
import { SPECIES } from '../lib/species.js';
import { gardenLink } from '../lib/share.js';
import { recordingSupported } from '../record/recorder.js';
import { audio } from '../audio/engine.js';
import SpeciesGlyph from './SpeciesGlyph.jsx';
import { IconClose } from './icons.jsx';

function Panel({ title, children }) {
  const close = useStore((s) => s.closePanel);
  return (
    <section className="panel" aria-label={title}>
      <header className="panel-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label="Close panel"><IconClose /></button>
      </header>
      {children}
    </section>
  );
}

function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PlantPanel() {
  const species = useStore((s) => s.species);
  const setSpecies = useStore((s) => s.setSpecies);
  const plants = useStore((s) => s.plants);
  const growMode = useStore((s) => s.growMode);
  const setGrowMode = useStore((s) => s.setGrowMode);
  const undo = useStore((s) => s.undoPlant);
  const clear = useStore((s) => s.clearGarden);
  const visiting = useStore((s) => s.visiting);
  const [confirming, setConfirming] = useState(false);

  const sp = SPECIES[species];
  return (
    <Panel title="Plant a seed">
      <div className="seeds" role="radiogroup" aria-label="Flower">
        {SPECIES.map((s, i) => (
          <button
            type="button"
            key={s.id}
            role="radio"
            aria-checked={species === i}
            aria-label={s.name}
            className={`seed${species === i ? ' on' : ''}`}
            onClick={() => setSpecies(i)}
            title={`${s.name} (key ${i + 1})`}
          >
            <SpeciesGlyph index={i} size={36} />
          </button>
        ))}
      </div>
      <p className="note picked">
        {visiting
          ? "This is a shared garden. Go back to yours, or keep a copy, to plant."
          : <><strong>{sp.name}</strong>{sp.night ? ', opens at night' : ''}. Click the valley to plant it.</>}
      </p>
      <div className="row actions">
        <Segmented
          label="Growing time"
          value={growMode}
          onChange={setGrowMode}
          options={[{ value: 'fast', label: 'Grows in 1 minute' }, { value: 'real', label: 'in 3 days' }]}
        />
        {confirming ? (
          <span className="confirm">
            Remove all {plants.length}?
            <button type="button" className="btn danger" onClick={() => { clear(); setConfirming(false); }}>Remove</button>
            <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Keep</button>
          </span>
        ) : (
          <span className="confirm">
            <button type="button" className="btn ghost" onClick={undo} disabled={!plants.length}>Undo</button>
            <button type="button" className="btn ghost" onClick={() => setConfirming(true)} disabled={!plants.length}>Clear</button>
          </span>
        )}
      </div>
    </Panel>
  );
}

export function StarsPanel() {
  const message = useStore((s) => s.message);
  const setMessage = useStore((s) => s.setMessage);
  const write = useStore((s) => s.writeInStars);
  const running = useStore((s) => s.starsRun);
  const close = useStore((s) => s.closePanel);
  const submit = (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    write(message.trim());
    close();
  };
  return (
    <Panel title="Write in the stars">
      <p className="note">Petals lift off the flowers and become stars that spell your words.</p>
      <form className="row stack" onSubmit={submit}>
        <label className="field">
          <span>Message</span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={32} placeholder="goodnight" autoComplete="off" />
        </label>
        <button type="submit" className="btn primary" disabled={!message.trim() || !!running}>
          {running ? 'Writing…' : 'Write it in the stars'}
        </button>
      </form>
    </Panel>
  );
}

export function SharePanel() {
  const plants = useStore((s) => s.plants);
  const visiting = useStore((s) => s.visiting);
  const message = useStore((s) => s.message);
  const toast = useStore((s) => s.toast);
  const list = visiting ? visiting.plants : plants;
  const msg = visiting ? visiting.message : message;
  const link = useMemo(() => gardenLink(list, msg), [list, msg]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copied.');
    } catch {
      toast('Copying was blocked. Select the link and copy it by hand.');
    }
  };
  return (
    <Panel title="Share your garden">
      <p className="note">
        {list.length
          ? `The link holds all ${list.length} of your flowers and your message. Nothing is uploaded: the garden lives inside the link.`
          : 'Plant a few flowers first. The link holds your flowers and your message, and nothing is uploaded.'}
      </p>
      <div className="row stack">
        <input className="link" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Garden link" />
        <button type="button" className="btn primary" onClick={copy}>Copy link</button>
      </div>
    </Panel>
  );
}

export function ReelPanel() {
  const reel = useStore((s) => s.reel);
  const setReel = useStore((s) => s.setReel);
  const message = useStore((s) => s.message);
  const setMessage = useStore((s) => s.setMessage);
  const setSound = useStore((s) => s.setSound);
  const supported = recordingSupported();

  const go = (phase) => {
    if (reel.sound || phase === 'preview') {
      audio.start();
      setSound(true);
    }
    setReel({ phase, progress: 0 });
  };
  return (
    <Panel title="Make a video">
      <p className="note">A 20-second film: the camera drops into the valley, dusk falls, and your message rises into the stars.</p>
      <div className="row">
        <span className="row-label">Shape</span>
        <Segmented label="Shape" value={reel.aspect} onChange={(aspect) => setReel({ aspect })}
          options={[{ value: 'portrait', label: 'Portrait 9:16' }, { value: 'landscape', label: 'Landscape 16:9' }]} />
      </div>
      <div className="row">
        <span className="row-label">Size</span>
        <Segmented label="Size" value={reel.res} onChange={(res) => setReel({ res })}
          options={[{ value: 1080, label: '1080p' }, { value: 720, label: '720p' }]} />
      </div>
      <label className="row check">
        <input type="checkbox" checked={reel.sound} onChange={(e) => setReel({ sound: e.target.checked })} />
        <span>Record the sound too</span>
      </label>
      <label className="field">
        <span>Message in the stars</span>
        <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={32} placeholder="goodnight" autoComplete="off" />
      </label>
      <div className="row actions">
        <button type="button" className="btn ghost" onClick={() => go('preview')}>Preview</button>
        <button type="button" className="btn primary" onClick={() => go('recording')} disabled={!supported}>Record video</button>
      </div>
      {!supported && <p className="note warn">This browser can't record video. Chrome, Edge and Firefox can.</p>}
      <p className="note small">Keep this tab in front while it records. 720p is smoother on slower laptops.</p>
    </Panel>
  );
}
