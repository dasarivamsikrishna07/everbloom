import { useMemo, useState } from 'react';
import { radioKeys } from './radioKeys.js';
import { useStore } from '../state/store.js';
import { SPECIES } from '../lib/species.js';
import { gardenLink } from '../lib/share.js';
import { recordingSupported } from '../record/recorder.js';
import { audio } from '../audio/engine.js';
import SpeciesGlyph from './SpeciesGlyph.jsx';
import { useMoreBelow } from './useMoreBelow.js';
import { IconClose, IconDig, IconSeed, IconWater } from './icons.jsx';

function Panel({ title, aside, children, className = '' }) {
  const close = useStore((s) => s.closePanel);
  const ref = useMoreBelow();
  return (
    <section ref={ref} className={`panel ${className}`} aria-label={title}>
      <header className="panel-head">
        <h2>{title}</h2>
        {aside && <span className="panel-aside">{aside}</span>}
        <button type="button" className="icon-btn" onClick={close} aria-label="Close panel"><IconClose /></button>
      </header>
      {children}
    </section>
  );
}

function Segmented({ value, options, onChange, label, className = '' }) {
  return (
    <div className={`segmented ${className}`} role="radiogroup" onKeyDown={radioKeys} aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={value === o.value} tabIndex={(value === o.value) ? 0 : -1}
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Touch screens tap; everything else clicks.
const TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
const TAP = TOUCH ? 'Tap' : 'Click';
const TOOL_HELP = {
  plant: `${TAP} to plant one. Drag to plant a row or a whole bed.`,
  water: 'Hold and move over your flowers. Each watering grows them a quarter of the way.',
  dig: `${TAP} a flower you planted to dig it up.`,
};

export function PlantPanel() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const species = useStore((s) => s.species);
  const setSpecies = useStore((s) => s.setSpecies);
  const variants = useStore((s) => s.variants);
  const setVariant = useStore((s) => s.setVariant);
  const plants = useStore((s) => s.plants);
  const growMode = useStore((s) => s.growMode);
  const setGrowMode = useStore((s) => s.setGrowMode);
  const undo = useStore((s) => s.undoPlant);
  const clear = useStore((s) => s.clearGarden);
  const visiting = useStore((s) => s.visiting);
  const [confirming, setConfirming] = useState(false);

  const sp = SPECIES[species];
  const vi = variants[sp.id] ?? 0;
  const gardenTool = tool === 'look' ? 'plant' : tool;
  return (
    <Panel title="Garden" className="garden" aside={plants.length ? `${plants.length} planted` : null}>
      <Segmented
        label="Garden tool"
        className="tools"
        value={gardenTool}
        onChange={setTool}
        options={[
          { value: 'plant', label: 'Plant', icon: <IconSeed /> },
          { value: 'water', label: 'Water', icon: <IconWater /> },
          { value: 'dig', label: 'Dig up', icon: <IconDig /> },
        ]}
      />
      {gardenTool === 'plant' && (
        <>
          <div className="seeds" role="radiogroup" onKeyDown={radioKeys} aria-label="Flower">
            {SPECIES.map((s, i) => (
              <button
                type="button"
                key={s.id}
                role="radio"
                aria-checked={species === i} tabIndex={(species === i) ? 0 : -1}
                aria-label={s.name}
                className={`seed${species === i ? ' on' : ''}`}
                onClick={() => setSpecies(i)}
                title={s.name}
              >
                <SpeciesGlyph index={i} variant={variants[s.id] ?? 0} size={36} />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          {sp.variants.length === 1 && (
            <div className="swatches"><span className="swatch-name">{sp.variants[0][0]} {sp.name.toLowerCase()}{sp.night ? ', opens at night' : ''}</span></div>
          )}
          {sp.variants.length > 1 && (
            <div className="swatches" role="radiogroup" onKeyDown={radioKeys} aria-label={`${sp.name} colour`}>
              {sp.variants.map(([name, base, tip], i) => (
                <button
                  type="button"
                  key={name}
                  role="radio"
                  aria-checked={vi === i} tabIndex={(vi === i) ? 0 : -1}
                  className={`swatch${vi === i ? ' on' : ''}`}
                  style={{ background: `radial-gradient(circle at 50% 60%, ${base}, ${tip} 70%)` }}
                  onClick={() => setVariant(species, i)}
                  title={name}
                  aria-label={name}
                />
              ))}
              <span className="swatch-name">{sp.variants[vi]?.[0]} {sp.name.toLowerCase()}{sp.night ? ', opens at night' : ''}</span>
            </div>
          )}
        </>
      )}
      <p className={`note picked${visiting ? '' : ' tool-help'}`}>
        {visiting ? "This is a shared garden. Go back to yours, or keep a copy, to plant." : TOOL_HELP[gardenTool]}
        <span className="turn-tip">{TOUCH ? ' Turn the view with two fingers.' : ' Turn the view with the right mouse button or two fingers.'}</span>
      </p>
      <div className="row actions garden-foot">
        <span className="grow">
          <span className="row-label" aria-hidden>Grows in</span>
          <Segmented
            label="Growing time"
            value={growMode}
            onChange={setGrowMode}
            options={[
              { value: 'fast', label: <><span className="sr-only">Grows in </span>1 minute</> },
              { value: 'real', label: <><span className="sr-only">in </span>3 days</> },
            ]}
          />
        </span>
        {confirming ? (
          <span className="confirm">
            Remove all {plants.length}?
            <button type="button" className="btn danger" onClick={() => { clear(); setConfirming(false); }}>Remove</button>
            <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Keep</button>
          </span>
        ) : (
          <span className="confirm">
            <button type="button" className="btn ghost" onClick={undo} disabled={!plants.length || !!visiting}>Undo</button>
            <button type="button" className="btn ghost" onClick={() => setConfirming(true)} disabled={!plants.length || !!visiting}>Clear</button>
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
  const style = useStore((s) => s.starStyle);
  const setStyle = useStore((s) => s.setStarStyle);
  const submit = (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    write(message.trim());
    close();
  };
  return (
    <Panel title="Write in the stars">
      <p className="note">Petals lift off the flowers and become stars that spell your words.</p>
      <div className="row stack">
        <Segmented
          label="Lettering"
          value={style.script ? 'script' : 'bold'}
          onChange={(v) => setStyle({ script: v === 'script' })}
          options={[{ value: 'script', label: 'Handwriting' }, { value: 'bold', label: 'Bold' }]}
        />
        <Segmented
          label="Hearts"
          value={style.hearts ? 'on' : 'off'}
          onChange={(v) => setStyle({ hearts: v === 'on' })}
          options={[{ value: 'on', label: 'With hearts' }, { value: 'off', label: 'No hearts' }]}
        />
      </div>
      <form className="row stack" onSubmit={submit}>
        <label className="field">
          <span>Message</span>
          <input className={style.script ? 'script' : 'bold'} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={32} placeholder="for you" autoComplete="off" />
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
