import { heightAt } from './terrain.js';
import { mulberry32 } from './random.js';
import { noise2 } from './noise.js';

export const TREE = { oak: 0, birch: 1, poplar: 2, spruce: 3, bush: 4 };

/**
 * Where every tree and bush stands. Shared by the trees and by the ground, which darkens
 * under each crown. Trees gather in groves on the rim of the valley, with gaps between.
 */
export function treePlan(count) {
  const rand = mulberry32(99);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const a = rand() * Math.PI * 2;
    const r = 50 + Math.pow(rand(), 0.8) * 64;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (noise2(x * 0.045, z * 0.045) < -0.05) continue; // groves, with meadow between them
    const y = heightAt(x, z);
    const conifer = noise2(x * 0.03 + 9, z * 0.03) > 0.2;
    const u = rand();
    const type = conifer ? TREE.spruce : u < 0.55 ? TREE.oak : u < 0.82 ? TREE.birch : TREE.poplar;
    const h = type === TREE.spruce ? 7 + rand() * 7 : type === TREE.poplar ? 8 + rand() * 5 : type === TREE.birch ? 6 + rand() * 4 : 5 + rand() * 5;
    out.push({ x, y, z, h, type, crown: type === TREE.spruce ? h * 0.3 : type === TREE.poplar ? h * 0.2 : h * 0.4, seed: rand() });
    // Bushes grow at the edge of each grove.
    if (rand() < 0.7) {
      const ba = rand() * 6.28;
      const bx = x + Math.cos(ba) * (2 + rand() * 4);
      const bz = z + Math.sin(ba) * (2 + rand() * 4);
      if (Math.hypot(bx, bz) > 47) out.push({ x: bx, y: heightAt(bx, bz), z: bz, h: 0.9 + rand() * 1.2, type: TREE.bush, crown: 1.1, seed: rand() });
    }
  }
  return out;
}
