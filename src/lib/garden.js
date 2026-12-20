import { SPECIES } from './species.js';
import { noise2 } from './noise.js';

// The layout of the garden. One plan feeds the 3D flowers, the far flower carpet, the grass
// and the ground colour, so beds, paths and fields line up at every distance.
//
//   You stand at the south end of a mown lawn path, edged with stones, that runs away from you (toward -z).
//   Beds line both sides of it, one flower and one colour per bed, with a cross path halfway.
//   Beyond the beds, long stripes of flowers run toward the hills like a flower farm.
//
//          stripes | beds | path | beds | stripes
//                  |  ▒▒  |  ░░  |  ▒▒  |
//                  |  ▒▒  |  ░░  |  ▒▒  |
//                  |      ░░░░░░░░      |   ← cross path, under the rose arch
//                  |  ▒▒  |  ░░  |  ▒▒  |
//                         you are here

export const PLAN = {
  pathHalf: 0.8, // main path half width
  pathFrom: 9.2, // the path starts at your feet …
  pathTo: -40, // … and runs to here
  crossZ: -15.7,
  crossHalf: 0.6,
  bedIn: 1.0, // beds run from here (distance from the path's centre line) …
  bedOut: 7.0, // … to here
  bedStart: 8.0,
  bedLen: 4.2,
  bedGap: 0.35,
  stripeFrom: 7.6, // flower-farm stripes start here
  stripeW: 2.5,
  stripeGap: 0.45,
  stripeRun: 18, // a stripe changes flower every this many metres
};

const byName = (id, colour) => {
  const s = SPECIES.findIndex((sp) => sp.id === id);
  const v = colour ? Math.max(0, SPECIES[s].variants.findIndex((x) => x[0] === colour)) : 0;
  return { s, v };
};

// Near to far. Tall sunflowers stand at the back so they don't hide the rest.
const LEFT = [
  byName('rose', 'Red'), byName('rose', 'Pink'), byName('lavender', 'Lavender'), byName('daisy', 'White'),
  byName('rose', 'White'), byName('tulip', 'Yellow'), byName('cornflower', 'Blue'), byName('rose', 'Peach'),
  byName('sunflower', 'Gold'),
];
const RIGHT = [
  byName('tulip', 'Red'), byName('peony', 'Pink'), byName('ranunculus', 'Orange'), byName('cosmos', 'Magenta'),
  byName('marigold', 'Orange'), byName('dahlia', 'Lilac'), byName('lily', 'Pink'), byName('zinnia', 'Scarlet'),
  byName('sunflower', 'Lemon'),
];
const STRIPES = [
  byName('poppy', 'Red'), byName('lavender', 'Lavender'), byName('daisy', 'White'), byName('cosmos', 'Pink'),
  byName('marigold', 'Gold'), byName('cornflower', 'Blue'), byName('tulip', 'Pink'), byName('rose', 'Yellow'),
  byName('zinnia', 'Hot pink'), byName('poppy', 'Orange'), byName('ranunculus', 'Blush'), byName('moonflower'),
  byName('peony', 'Coral'), byName('dahlia', 'Wine'), byName('cosmos', 'White'), byName('tulip', 'Purple'),
  byName('rose', 'Red'), byName('sunflower', 'Gold'),
];

const mod = (a, n) => ((a % n) + n) % n;

/** The mown lawn paths. */
export function onPath(x, z) {
  const P = PLAN;
  const ax = Math.abs(x);
  if (z > P.pathFrom || z < P.pathTo) return false;
  return ax < P.pathHalf || (Math.abs(z - P.crossZ) < P.crossHalf && ax < P.bedOut + 0.6);
}

/** What grows at (x, z): null for paths and the grass between beds, else { s, v, bed }. */
export function gardenAt(x0, z0) {
  const P = PLAN;
  if (onPath(x0, z0)) return null;
  // Soft, irregular edges: a garden planted by hand, not by ruler.
  const x = x0 + noise2(x0 * 0.7, z0 * 0.7) * 0.32;
  const z = z0 + noise2(x0 * 0.7 + 31, z0 * 0.7 - 17) * 0.32;
  const ax = Math.abs(x);
  if (Math.abs(x0) < P.pathHalf + 0.15) return null;
  const hit = gardenCore(x, z, ax);
  if (!hit) return null;
  // A few companions self-seeded among each bed, as in a real garden.
  const h = Math.abs(Math.sin(x0 * 127.1 + z0 * 311.7) * 43758.5453) % 1;
  if (h < 0.05) return { ...STRIPES[Math.floor(h * 2000) % STRIPES.length], bed: hit.bed };
  return hit;
}

function gardenCore(x, z, ax) {
  const P = PLAN;

  if (z <= P.bedStart && z >= P.pathTo && ax < P.stripeFrom) {
    if (ax < P.bedIn || ax > P.bedOut) return null;
    const along = P.bedStart - z;
    const block = Math.floor(along / (P.bedLen + P.bedGap));
    if (mod(along, P.bedLen + P.bedGap) > P.bedLen) return null;
    const list = x < 0 ? LEFT : RIGHT;
    return { ...list[block % list.length], bed: true };
  }

  // Flower-farm stripes, parallel to the path; behind you they simply continue across.
  const across = ax < P.stripeFrom ? x + 100 : ax - P.stripeFrom;
  const pitch = P.stripeW + P.stripeGap;
  if (mod(across, pitch) > P.stripeW) return null;
  const band = Math.floor(across / pitch) + (x < 0 ? 7 : 0);
  const run = Math.floor(z / P.stripeRun);
  return { ...STRIPES[mod(band * 5 + run * 3, STRIPES.length)], bed: false };
}

const f = (n) => n.toFixed(3);

/** GLSL: the lawn paths and bed soil, matching gardenAt, with soft edges. */
export const GARDEN_GLSL = /* glsl */ `
float gardenPath(vec2 p) {
  float ax = abs(p.x);
  float inZ = step(${f(PLAN.pathTo)}, p.y) * step(p.y, ${f(PLAN.pathFrom)});
  float main = 1.0 - smoothstep(${f(PLAN.pathHalf - 0.08)}, ${f(PLAN.pathHalf + 0.04)}, ax);
  float cross = (1.0 - smoothstep(${f(PLAN.crossHalf - 0.08)}, ${f(PLAN.crossHalf + 0.04)}, abs(p.y - (${f(PLAN.crossZ)}))))
              * (1.0 - smoothstep(${f(PLAN.bedOut + 0.5)}, ${f(PLAN.bedOut + 0.65)}, ax));
  return max(main, cross) * inZ;
}
float gardenBed(vec2 p) {
  float ax = abs(p.x);
  float along = ${f(PLAN.bedStart)} - p.y;
  float pitch = ${f(PLAN.bedLen + PLAN.bedGap)};
  float m = mod(along, pitch);
  float inBlock = smoothstep(0.0, 0.12, m) * (1.0 - smoothstep(${f(PLAN.bedLen - 0.12)}, ${f(PLAN.bedLen)}, m));
  float inX = smoothstep(${f(PLAN.bedIn)}, ${f(PLAN.bedIn + 0.12)}, ax) * (1.0 - smoothstep(${f(PLAN.bedOut - 0.12)}, ${f(PLAN.bedOut)}, ax));
  float inZ = step(${f(PLAN.pathTo)}, p.y) * step(p.y, ${f(PLAN.bedStart)});
  return inBlock * inX * inZ * (1.0 - gardenPath(p));
}
`;
