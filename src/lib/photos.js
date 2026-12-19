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
  texture = new TextureLoader().load(`${import.meta.env.BASE_URL}flowers/atlas.png`);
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
export function photoFor(s, v, rand = Math.random) {
  const sp = SPECIES[s];
  const list = bySpecies[sp.id];
  if (!list) return null;
  const variant = sp.variants[v] ?? sp.variants[0];
  const want = tmp.set(variant[2]).lerp(new Color(variant[1]), 0.4);
  let best = list[0];
  let bd = Infinity;
  for (const c of list) {
    const d = dist(c.meanLin, want) + rand() * 0.15; // a little variety between close matches
    if (d < bd) { bd = d; best = c; }
  }
  // Recolour keeps the photo's light and shade (its luminance) and takes the hue from the variant.
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const k = 1 / Math.max(lum(best.meanLin), 0.02);
  const tint = [want.r * k, want.g * k, want.b * k].map((x) => Math.min(x, 6));
  const mixAmt = bd < 0.3 ? 0 : Math.min(0.92, (bd - 0.3) * 1.6);
  return { cell: best.i, w: best.w, h: best.h, tint, mix: mixAmt };
}
