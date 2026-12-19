import { fbm } from './noise.js';
import { smoothstep } from './random.js';

export const WORLD = {
  size: 240, // terrain plane edge length (m)
  plantRadius: 36, // how far from the centre you can plant
  meadowRadius: 46, // wild flowers grow inside this
};

/** Height of the ground at (x, z): a gentle valley floor rising into a rim of hills. */
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const rolling = fbm(x * 0.03 + 3.1, z * 0.03 - 1.7, 4) * 1.4;
  const detail = fbm(x * 0.13, z * 0.13, 2) * 0.12;
  const rim = smoothstep(44, 120, r);
  const ridges = fbm(x * 0.018 - 8, z * 0.018 + 5, 3) * 10 * rim;
  return rolling + detail + rim * rim * 20 + ridges;
}

/** Ray march against the height field. Returns the hit point or null. */
export function intersectTerrain(origin, dir, maxDist = 260) {
  let prevT = 0;
  let prevDiff = origin.y - heightAt(origin.x, origin.z);
  if (prevDiff < 0) return null;
  let t = 0.25;
  while (t < maxDist) {
    const x = origin.x + dir.x * t;
    const y = origin.y + dir.y * t;
    const z = origin.z + dir.z * t;
    const diff = y - heightAt(x, z);
    if (diff < 0) {
      // Refine by bisection between prevT and t.
      let lo = prevT;
      let hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        const my = origin.y + dir.y * mid;
        const mx = origin.x + dir.x * mid;
        const mz = origin.z + dir.z * mid;
        if (my - heightAt(mx, mz) < 0) hi = mid;
        else lo = mid;
      }
      const ht = (lo + hi) / 2;
      const hx = origin.x + dir.x * ht;
      const hz = origin.z + dir.z * ht;
      return { x: hx, y: heightAt(hx, hz), z: hz, dist: ht };
    }
    prevT = t;
    prevDiff = diff;
    t += Math.max(0.2, t * 0.02);
  }
  return null;
}
