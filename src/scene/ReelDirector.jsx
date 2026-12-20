import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, Vector3 } from 'three';
import { env } from '../state/env.js';
import { useStore } from '../state/store.js';
import { heightAt } from '../lib/terrain.js';
import { clamp, smoothstep } from '../lib/random.js';
import { audio } from '../audio/engine.js';
import { download, startRecording } from '../record/recorder.js';

export const REEL_SECONDS = 20;
const WARMUP = 0.8;
const STARS_AT = 8;

// Camera keys: positions are [x, height above ground, z]; looks likewise. Sun elevation in degrees.
const KEYS = [
  { t: 0, pos: [0, 36, 50], look: [0, 0, 0], elev: 9 },
  { t: 5, pos: [17, 9, 17], look: [0, 0.8, 0], elev: 4.5 },
  { t: 9, pos: [6.5, 1.9, 6.5], look: [0, 0.6, -1], elev: -1 },
  { t: 12.5, pos: [-1.2, 0.9, 2.4], look: [-6, 0.8, -6], elev: -7 },
  { t: 16, pos: [-3.4, 0.75, -1.4], look: [-10, 9, -28], elev: -12 },
  { t: 20, pos: [-4.1, 0.7, -2.5], look: [-12, 17, -38], elev: -14 },
];
const onGround = ([x, y, z]) => new Vector3(x, heightAt(x, z) + y, z);
const POS = new CatmullRomCurve3(KEYS.map((k) => onGround(k.pos)), false, 'centripetal');
const LOOK = new CatmullRomCurve3(KEYS.map((k) => onGround(k.look)), false, 'centripetal');

function keyParam(t) {
  const n = KEYS.length - 1;
  let i = 0;
  while (i < n - 1 && t > KEYS[i + 1].t) i++;
  const f = clamp((t - KEYS[i].t) / (KEYS[i + 1].t - KEYS[i].t), 0, 1);
  return { u: (i + f) / n, i, f };
}

function elevAt(t) {
  const { i, f } = keyParam(t);
  return KEYS[i].elev + (KEYS[i + 1].elev - KEYS[i].elev) * smoothstep(0, 1, f);
}

const lookV = new Vector3();
const REEL_SKY = { elev: 0, az: 320, moonElev: 33, moonAz: 27 }; // reused every frame
const ahead = new Vector3();

/** Plays the 20-second cinematic and, when asked, records it. */
export default function ReelDirector() {
  const phase = useStore((s) => s.reel.phase);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const run = useRef(null);

  useEffect(() => {
    if (phase === 'idle') return undefined;
    const ctl = env.controls;
    run.current = {
      t: -WARMUP,
      saved: { pos: camera.position.clone(), target: ctl?.target.clone(), fov: camera.fov },
      rec: null,
      starsDone: false,
      lastProgress: 0,
      finishing: false,
      cancelled: false,
    };
    if (ctl) ctl.enabled = false;
    useStore.getState().endStars();
    return () => {
      // Cancelled or finished: put everything back.
      const r = run.current;
      if (r) r.cancelled = true; // a save still in flight must not download after a stop
      if (r?.rec && !r.finishing) r.rec.cancel();
      env.reelSky = null;
      env.brush.active = false;
      useStore.getState().endStars();
      if (r?.saved) {
        camera.position.copy(r.saved.pos);
        camera.fov = r.saved.fov;
        camera.updateProjectionMatrix();
        if (ctl && r.saved.target) { ctl.target.copy(r.saved.target); ctl.enabled = true; ctl.update(); }
      }
      run.current = null;
    };
  }, [phase, camera]);

  useFrame((_, rawDt) => {
    const r = run.current;
    if (!r || phase === 'idle') return;
    const prevT = r.t;
    r.t += Math.min(rawDt, 0.1);
    const t = clamp(r.t, 0, REEL_SECONDS);

    const { u } = keyParam(t);
    POS.getPoint(u, camera.position);
    LOOK.getPoint(u, lookV);
    camera.lookAt(lookV);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }

    REEL_SKY.elev = elevAt(t);
    env.reelSky = REEL_SKY;

    // Wake the flowers just ahead of the camera as it passes.
    ahead.copy(lookV).sub(camera.position).setY(0).normalize().multiplyScalar(2.5).add(camera.position);
    env.brush.active = t > 6 && t < 14;
    env.brush.x = ahead.x;
    env.brush.z = ahead.z;
    env.brush.r = 4.5;

    if (prevT < 0 && r.t >= 0 && phase === 'recording') {
      try {
        r.rec = startRecording(gl.domElement, useStore.getState().reel.sound ? audio.stream() : null);
      } catch (e) {
        // A throw here would stop the render loop, so give up on the video and say why.
        const store = useStore.getState();
        store.toast("This browser couldn't record the video. Try Preview, or a recent Chrome or Edge.");
        store.setReel({ phase: 'idle', progress: 0 });
        return;
      }
    }
    if (!r.starsDone && t >= STARS_AT) {
      r.starsDone = true;
      const end = KEYS[KEYS.length - 1];
      const endPos = onGround(end.pos);
      const endDir = onGround(end.look).sub(endPos).normalize();
      const { width, height } = gl.domElement;
      const msg = useStore.getState().message.trim() || 'goodnight';
      useStore.getState().writeInStars(msg, { pos: endPos.toArray(), dir: endDir.toArray(), fov: 50, aspect: width / height });
    }
    if (r.t - r.lastProgress > 0.25) {
      r.lastProgress = r.t;
      useStore.getState().setReel({ progress: clamp(r.t / REEL_SECONDS, 0, 1) });
    }
    if (r.t >= REEL_SECONDS + 0.3 && !r.finishing) {
      r.finishing = true;
      const store = useStore.getState();
      if (r.rec) {
        r.rec.stop().then(({ blob, ext }) => {
          if (r.cancelled) return; // stopped during the last moments: don't save
          const name = download(blob, ext);
          store.toast(`Saved ${name}`);
        }).catch(() => {
          store.toast("The video couldn't be saved. Try recording again.");
        }).finally(() => {
          if (useStore.getState().reel.phase !== 'idle') store.setReel({ phase: 'idle', progress: 0 });
        });
      } else {
        store.setReel({ phase: 'idle', progress: 0 });
      }
    }
  });

  return null;
}
