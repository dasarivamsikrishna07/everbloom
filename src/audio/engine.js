// Every sound is made live with Web Audio: no audio files.
//   wind + rain: filtered noise    birds: quick FM chirps by day    crickets: pulsed tones by night
//   pad: three soft detuned tones   chimes: little bells when flowers wake   thunder: low noise bursts
import { env } from '../state/env.js';

const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
const DAY_CHORD = [130.81, 196.0, 329.63];
const NIGHT_CHORD = [110.0, 164.81, 261.63];

class AudioEngine {
  ctx = null;
  enabled = false;
  nextBird = 0;
  nextCricket = 0;
  updateTimer = 0;

  /** Must be called from a user gesture the first time. */
  start() {
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') this.ctx.resume();
    this.enabled = true;
    this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.4);
  }

  stop() {
    if (!this.ctx) return;
    this.enabled = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }

  /** Browsers unlock audio only after a gesture; resume if we already exist. */
  unlock() {
    // iOS reports 'interrupted' after calls or app switches, not just 'suspended'.
    if (this.ctx && this.ctx.state !== 'running' && this.enabled) this.ctx.resume();
  }

  stream() {
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.dest.stream;
  }

  build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.dest = ctx.createMediaStreamDestination();
    comp.connect(this.dest);

    // Shared noise buffers.
    const len = ctx.sampleRate * 3;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }

    const loop = (buf, offset = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.start(0, offset);
      return s;
    };

    // Wind.
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loop(this.brown).connect(this.windFilter).connect(this.windGain).connect(this.master);

    // Rain.
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    loop(this.white, 1.3).connect(hp).connect(lp).connect(this.rainGain).connect(this.master);

    // Pad.
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 700;
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0;
    this.padFilter.connect(this.padGain).connect(this.master);
    this.pad = DAY_CHORD.map((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = (i - 1) * 6;
      o.connect(this.padFilter);
      o.start();
      return o;
    });

    // Crickets: a high tone, chopped by a fast LFO, gated in bursts.
    this.cricketGate = ctx.createGain();
    this.cricketGate.gain.value = 0;
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 32;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(chop.gain);
    lfo.start();
    const tone = ctx.createOscillator();
    tone.frequency.value = 4300;
    tone.connect(chop).connect(this.cricketGate);
    tone.start();
    this.cricketPan = ctx.createStereoPanner();
    this.cricketGate.connect(this.cricketPan).connect(this.master);
  }

  /** Called every frame from the scene; adjusts the ambience a few times a second. */
  update(dt) {
    // Lightning queues thunder even while muted; drop it so turning sound on can't fire a backlog at once.
    if (!this.ctx || !this.enabled) { env.thunder.length = 0; return; }
    const now = this.ctx.currentTime;
    const day = env.palette.day;
    const w = env.weather;

    // Thunder follows lightning.
    for (let i = env.thunder.length - 1; i >= 0; i--) {
      env.thunder[i] -= dt;
      if (env.thunder[i] <= 0) { env.thunder.splice(i, 1); this.thunder(); }
    }

    this.updateTimer -= dt;
    if (this.updateTimer > 0) return;
    this.updateTimer = 0.2;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); // recover after an iOS interruption
    const gust = Math.sin(env.time * 0.45) * 0.5 + 0.5;
    this.windGain.gain.setTargetAtTime(0.03 + w.wind * 0.16 + gust * w.wind * 0.06, now, 0.5);
    this.windFilter.frequency.setTargetAtTime(280 + gust * 420 + w.wind * 300, now, 0.6);
    this.rainGain.gain.setTargetAtTime(w.rain * 0.2, now, 0.8);
    this.padGain.gain.setTargetAtTime(0.022, now, 1.0);
    const chord = day > 0.5 ? DAY_CHORD : NIGHT_CHORD;
    this.pad.forEach((o, i) => o.frequency.setTargetAtTime(chord[i], now, 2.5));
    this.padFilter.frequency.setTargetAtTime(380 + day * 700, now, 2);

    const quiet = 1 - Math.min(1, w.rain * 1.4);
    if (day > 0.35 && quiet > 0.2 && env.time > this.nextBird) {
      this.nextBird = env.time + 2.5 + Math.random() * 6 / day;
      this.bird(quiet * day);
    }
    if (day < 0.3 && quiet > 0.2 && env.time > this.nextCricket) {
      this.nextCricket = env.time + 0.5 + Math.random() * 1.2;
      const g = this.cricketGate.gain;
      const t0 = now + 0.02;
      const amp = 0.035 * (1 - day / 0.3) * quiet;
      this.cricketPan.pan.setValueAtTime(Math.random() * 1.6 - 0.8, t0);
      g.setValueAtTime(0, t0);
      g.linearRampToValueAtTime(amp, t0 + 0.04);
      g.setValueAtTime(amp, t0 + 0.22);
      g.linearRampToValueAtTime(0, t0 + 0.3);
    }
  }

  bird(level) {
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.master);
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2400 + Math.random() * 1600;
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < notes; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = base * (1 + (Math.random() - 0.5) * 0.25);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.3), t + 0.07);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05 * level, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + 0.1);
      t += 0.09 + Math.random() * 0.07;
    }
  }

  bell(freq, when, pan = 0, gain = 0.09, decay = 1.8) {
    const ctx = this.ctx;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.master);
    for (const [mult, amp] of [[1, 1], [2.76, 0.32], [5.4, 0.1]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(gain * amp, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay / mult ** 0.5);
      o.connect(g).connect(p);
      o.start(when);
      o.stop(when + decay + 0.1);
    }
  }

  chime(note, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    this.bell(SCALE[note % SCALE.length], this.ctx.currentTime + 0.01, pan * 0.8, 0.06);
  }

  arpeggio(count = 12, seconds = 3.4) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + 0.05;
    const order = [0, 2, 4, 5, 7, 4, 2, 5, 8, 7, 4, 0];
    for (let i = 0; i < count; i++) {
      this.bell(SCALE[order[i % order.length]] / 2, t0 + (i / count) * seconds, Math.sin(i) * 0.6, 0.07, 2.6);
    }
  }

  plant() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  water() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400 + Math.random() * 1200;
    f.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 2);
    s.stop(t + 0.4);
  }

  dig() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.brown;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 2);
    s.stop(t + 0.3);
  }

  thunder() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.brown;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 160 + Math.random() * 120;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.5);
    s.stop(t + 3.6);
  }
}

export const audio = new AudioEngine();
