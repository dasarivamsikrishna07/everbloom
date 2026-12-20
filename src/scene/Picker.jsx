import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Raycaster, Vector2 } from 'three';
import { env } from '../state/env.js';
import { useStore } from '../state/store.js';
import { intersectTerrain, WORLD } from '../lib/terrain.js';
import { audio } from '../audio/engine.js';

const ray = new Raycaster();
const ndc = new Vector2();
const SPACING = 0.32; // metres between flowers when you drag to plant a bed
const GARDEN_TOOLS = new Set(['plant', 'water', 'dig']);

/**
 * Turns the pointer into a point on the ground.
 * Look: moving over flowers wakes them.
 * Plant: click to plant one, drag to plant a row or a bed. Water: hold and move to water.
 * Dig: click a planted flower to remove it. (Rotate the view with the right button or two fingers.)
 */
export default function Picker() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const el = gl.domElement;
    let down = null; // { id, x, y, button, last: {x,z}, lastWater, planted, multi }
    const pointers = new Set(); // every finger or button currently down

    const locate = (e) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = intersectTerrain(ray.ray.origin, ray.ray.direction);
      const p = env.pointer;
      p.hit = !!hit;
      if (hit) { p.x = hit.x; p.y = hit.y; p.z = hit.z; }
      return hit;
    };

    const plantAt = (hit, st, quiet) => {
      if (st.visiting) { if (!quiet) st.toast('This is a shared garden. Go back to yours, or keep a copy, to plant.'); return false; }
      if (Math.hypot(hit.x, hit.z) > WORLD.plantRadius) {
        if (!quiet) st.toast('Plant closer to the middle of the valley.');
        return false;
      }
      const ok = st.plant(hit.x, hit.z);
      if (ok) audio.plant();
      return ok;
    };

    const waterAt = (hit, st) => {
      env.splashes.push({ x: hit.x, y: hit.y, z: hit.z, t: env.time });
      const n = st.water(hit.x, hit.z, 0.9);
      audio.water();
      env.brush.active = true;
      env.brush.x = hit.x;
      env.brush.z = hit.z;
      env.brush.r = 1.0;
      return n;
    };

    const move = (e) => {
      const st = useStore.getState();
      if (st.reel.phase !== 'idle') return;
      const hit = locate(e);
      const tool = st.tool;
      if (tool === 'look') {
        env.brush.active = !!hit && (e.pointerType === 'mouse' ? true : e.buttons > 0);
        if (hit) { env.brush.x = hit.x; env.brush.z = hit.z; env.brush.r = 1.5; }
        return;
      }
      if (!down || down.multi || e.pointerId !== down.id || down.button !== 0 || !hit) return;
      if (tool === 'plant') {
        const d = Math.hypot(hit.x - down.last.x, hit.z - down.last.z);
        if (d >= SPACING && plantAt(hit, st, true)) { down.last = { x: hit.x, z: hit.z }; down.planted++; }
      } else if (tool === 'water' && env.time - down.lastWater > 0.18) {
        down.lastWater = env.time;
        waterAt(hit, st);
      }
    };

    const pointerDown = (e) => {
      const st = useStore.getState();
      st.dismissHint();
      audio.unlock();
      pointers.add(e.pointerId);
      if (pointers.size > 1) {
        // A second finger means rotate or zoom, not garden work: take back what the first finger planted.
        if (down && !down.multi) {
          for (let i = 0; i < down.planted; i++) st.undoPlant();
          down.multi = true;
        }
        env.brush.active = false;
        return;
      }
      down = { id: e.pointerId, planted: 0, multi: false, x: e.clientX, y: e.clientY, button: e.button, last: { x: 1e9, z: 1e9 }, lastWater: -1 };
      if (st.reel.phase !== 'idle' || e.button !== 0 || !GARDEN_TOOLS.has(st.tool)) return;
      const hit = locate(e);
      if (!hit) return;
      el.setPointerCapture?.(e.pointerId);
      if (st.tool === 'plant') {
        if (plantAt(hit, st, false)) { down.last = { x: hit.x, z: hit.z }; down.planted++; }
      } else if (st.visiting) {
        st.toast('This is a shared garden. Go back to yours, or keep a copy, to change it.');
      } else if (st.tool === 'water') {
        down.lastWater = env.time;
        const n = waterAt(hit, st);
        if (!n && !st.plants.length) st.toast('Water makes the flowers you planted grow faster. Plant some first.');
      } else if (st.tool === 'dig') {
        if (st.dig(hit.x, hit.z)) audio.dig();
        else st.toast('Click right next to a flower you planted to dig it up.');
      }
    };

    const pointerUp = (e) => {
      const st = useStore.getState();
      pointers.delete(e.pointerId);
      if (down && e.pointerId !== down.id) return;
      const d = down;
      down = null;
      if (st.tool === 'water') env.brush.active = false;
      if (!d || d.multi || st.reel.phase !== 'idle' || st.tool !== 'look') return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) return; // a drag to look around
      const hit = locate(e);
      if (hit && e.pointerType !== 'mouse') {
        env.brush.active = true; // taps wake flowers briefly on touch screens
        env.brush.x = hit.x;
        env.brush.z = hit.z;
        setTimeout(() => { env.brush.active = false; }, 900);
      }
    };
    // Touch screens fire pointerleave right after every tap, so only a mouse leaving clears the brush.
    const leave = (e) => {
      if (e.pointerType === 'mouse') env.brush.active = false;
      env.pointer.hit = false;
    };

    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', pointerDown);
    el.addEventListener('pointerup', pointerUp);
    el.addEventListener('pointercancel', pointerUp);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', pointerDown);
      el.removeEventListener('pointerup', pointerUp);
      el.removeEventListener('pointercancel', pointerUp);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl, camera]);

  return null;
}
