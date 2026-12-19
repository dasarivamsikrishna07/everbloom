import { Color, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace, TextureLoader } from 'three';
import ATLAS from '../../public/flowers/atlas.json';
import { SPECIES } from './species.js';

// Real photographs of flower heads (public domain / CC0, see public/flowers/CREDITS.md),
// cut out and packed into one atlas. Each species' colour variant uses the photo closest
// in colour, gently recoloured toward the variant so a garden keeps its palette.

export const PHOTO_COLS = ATLAS.cols;
export const PHOTO_ROWS = ATLAS.rows;

let texture = null;
export function photoTexture() {
  if (texture) return texture;
  texture = new TextureLoader().load(`${import.meta.env.BASE_URL}flowers/atlas.webp`);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  return texture;
}

const bySpecies = {};
for (const [key, cell] of Object.entries(ATLAS.cells)) {
  const sp = key.split('_')[0];
  // means are sRGB 0..1; compare in linear light like the variant colours
  const mean = new Color().setRGB(cell.mean[0], cell.mean[1], cell.mean[2], SRGBColorSpace);
  (bySpecies[sp] ??= []).push({ ...cell, key, meanLin: mean });
}

// How big a photographed head is relative to the modelled flower it replaces.
export const PHOTO_SCALE = { tulip: 0.55, poppy: 0.62, lily: 0.72, daisy: 0.85, cosmos: 0.78, dahlia: 0.85, ranunculus: 0.9, rose: 1, sunflower: 1, peony: 0.85, marigold: 0.9, zinnia: 0.85, moonflower: 0.8 };

const LOOKALIKE = { ranunculus: ['rose', 'peony'], zinnia: ['dahlia'] };

// Lavender florets: photographed whorls that texture each bud of the 3D lavender spike.
export const BUD_CELLS = (bySpecies.lavbud ?? []).map((c) => [c.i, c.w, c.h]);
export const BUD_MEAN = (bySpecies.lavbud ?? []).reduce((m, c) => m.add(c.meanLin.clone().multiplyScalar(1 / bySpecies.lavbud.length)), new Color(0, 0, 0));

export const hasPhoto = (s) => !!bySpecies[SPECIES[s].id];

const tmp = new Color();
const dist = (a, b) => {
  // compare chroma more than brightness
  const la = (a.r + a.g + a.b) / 3 + 1e-3;
  const lb = (b.r + b.g + b.b) / 3 + 1e-3;
  return Math.hypot(a.r / la - b.r / lb, a.g / la - b.g / lb, a.b / la - b.b / lb) + Math.abs(Math.log(la / lb)) * 0.35;
};

/**
 * Picks the photo for a flower: { cell, w, h, tint: [r,g,b], mix }.
 * tint/mix recolour the photo toward the variant when no photo of that colour exists.
 */
export function photoFor(s, v, rand = Math.random, far = false) {
  const sp = SPECIES[s];
  // From far off a lavender spike is just a purple tuft, so a floret photo stands in.
  const own = bySpecies[sp.id] ?? (far && sp.spike ? bySpecies.lavbud : undefined);
  if (!own) return null;
  // Similar-looking flowers can lend a photo when a species has none close to a colour.
  const list = [...own.map((c) => ({ c, pen: 0 })), ...(LOOKALIKE[sp.id] ?? []).flatMap((o) => (bySpecies[o] ?? []).map((c) => ({ c, pen: 0.3 })))];
  const variant = sp.variants[v] ?? sp.variants[0];
  const want = tmp.set(variant[2]).lerp(new Color(variant[1]), 0.4);
  // Every photo near the wanted colour is a candidate; pick one at random so a bed of one
  // colour mixes several different flowers instead of repeating the closest match.
  const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b + 1e-3;
  // Recolouring can't brighten a dark photo convincingly (a dark red turns brown), so
  // photos much darker or lighter than the wanted colour count as poor matches.
  const scored = list.map(({ c, pen }) => ({ c, d: dist(c.meanLin, want) + pen + 0.8 * Math.abs(Math.log(lumOf(c.meanLin) / lumOf(want))) }));
  const min = Math.min(...scored.map((x) => x.d));
  const near = scored.filter((x) => x.d <= min + 0.3);
  const best = near[Math.floor(rand() * near.length) % near.length].c;
  const bd = dist(best.meanLin, want);
  // Recolour keeps the photo's light and shade (its luminance) and takes the hue from the variant.
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const k = 1 / Math.max(lum(best.meanLin), 0.02);
  const tint = [want.r * k, want.g * k, want.b * k].map((x) => Math.min(x, 6));
  const mixAmt = bd < 0.3 ? 0 : Math.min(0.92, (bd - 0.3) * 1.6);
  // Half are mirrored: a free second look for every photo.
  return { cell: best.i, w: rand() < 0.5 ? -best.w : best.w, h: best.h, tint, mix: mixAmt };
}
