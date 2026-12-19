import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Raycaster, Vector2 } from 'three';
import { env } from '../state/env.js';
import { useStore } from '../state/store.js';
import { intersectTerrain, WORLD } from '../lib/terrain.js';
import { audio } from '../audio/engine.js';

const ray = new Raycaster();
const ndc = new Vector2();

/** Turns the pointer into a point on the ground: wakes flowers in Look, plants in Plant. */
export default function Picker() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const el = gl.domElement;
    let down = null;

    const locate = (e) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = intersectTerrain(ray.ray.origin, ray.ray.direction);
      const p = env.pointer;
      p.ndcX = ndc.x;
      p.ndcY = ndc.y;
      p.hit = !!hit;
      if (hit) { p.x = hit.x; p.y = hit.y; p.z = hit.z; }
      return hit;
    };

    const move = (e) => {
      if (useStore.getState().reel.phase !== 'idle') return;
      const hit = locate(e);
      const tool = useStore.getState().tool;
      env.brush.active = !!hit && tool === 'look' && (e.pointerType === 'mouse' ? true : e.buttons > 0);
      if (hit) { env.brush.x = hit.x; env.brush.z = hit.z; env.brush.r = 1.5; }
    };
    const pointerDown = (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      useStore.getState().dismissHint();
      audio.unlock();
    };
    const pointerUp = (e) => {
      const st = useStore.getState();
      if (!down || st.reel.phase !== 'idle') return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 7) return; // that was a drag to look around
      const hit = locate(e);
      if (st.tool === 'plant') {
        if (st.visiting) { st.toast('This is a shared garden. Go back to yours to plant.'); return; }
        if (!hit) return;
        if (Math.hypot(hit.x, hit.z) > WORLD.plantRadius) {
          st.toast('Plant closer to the middle of the valley.');
          return;
        }
        if (st.plant(hit.x, hit.z)) audio.plant();
      } else if (hit && e.pointerType !== 'mouse') {
        // Taps wake flowers briefly on touch screens.
        env.brush.active = true;
        env.brush.x = hit.x;
        env.brush.z = hit.z;
        setTimeout(() => { env.brush.active = false; }, 900);
      }
    };
    const leave = () => { env.brush.active = false; env.pointer.hit = false; };

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', pointerDown);
    el.addEventListener('pointerup', pointerUp);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', pointerDown);
      el.removeEventListener('pointerup', pointerUp);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl, camera]);

  return null;
}
