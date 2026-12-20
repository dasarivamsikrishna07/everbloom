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

// Cut-outs kept in the atlas but not worn in the garden (none at the moment: the weak ones were
// replaced with better photographs when the atlas was rebuilt).
const WEAK = new Set([]);

const bySpecies = {};
for (const [key, cell] of Object.entries(ATLAS.cells)) {
  if (WEAK.has(key)) continue;
  const sp = key.split('_')[0];
  // means are sRGB 0..1; compare in linear light like the variant colours
  const mean = new Color().setRGB(cell.mean[0], cell.mean[1], cell.mean[2], SRGBColorSpace);
  const rec = { ...cell, key, meanLin: mean };
  (bySpecies[sp] ??= []).push(rec);
  bySpecies[key] = [rec]; // a lookalike can name one photo instead of a whole species
}

// How big a photographed head is relative to the modelled flower it replaces.
export const PHOTO_SCALE = { tulip: 0.55, poppy: 0.62, lily: 0.72, daisy: 0.85, cosmos: 0.78, dahlia: 0.85, ranunculus: 0.9, rose: 1, sunflower: 1, peony: 0.85, marigold: 0.9, zinnia: 0.85, moonflower: 0.8 };

// Similar-looking flowers that can lend a photo, with how much worse a match they count as.
// A lookalike can name a whole species or one photo by its key (e.g. 'zinnia_orange').
const LOOKALIKE = { ranunculus: [['rose', 0.3], ['peony', 0.3]], zinnia: [['dahlia', 0.3]] };

// Lavender florets: photographed whorls that texture each bud of the 3D lavender spike.
export const BUD_CELLS = (bySpecies.lavbud ?? []).map((c) => [c.i, c.w, c.h]);
export const BUD_MEAN = (bySpecies.lavbud ?? []).reduce((m, c) => m.add(c.meanLin.clone().multiplyScalar(1 / bySpecies.lavbud.length)), new Color(0, 0, 0));

export const hasPhoto = (s) => !!bySpecies[SPECIES[s].id] || (LOOKALIKE[SPECIES[s].id] ?? []).some(([o]) => bySpecies[o]);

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
const hsl = { h: 0, s: 0, l: 0 };
export function photoFor(s, v, rand = Math.random, far = false) {
  const sp = SPECIES[s];
  // From far off a lavender spike is just a purple tuft, so a floret photo stands in.
  const own = bySpecies[sp.id] ?? (far && sp.spike ? bySpecies.lavbud : hasPhoto(s) ? [] : undefined);
  if (!own) return null;
  // Similar-looking flowers can lend a photo when a species has none close to a colour.
  const list = [...own.map((c) => ({ c, pen: 0 })), ...(LOOKALIKE[sp.id] ?? []).flatMap(([o, pen]) => (bySpecies[o] ?? []).map((c) => ({ c, pen })))];
  const variant = sp.variants[v] ?? sp.variants[0];
  const want = tmp.set(variant[2]).lerp(new Color(variant[1]), 0.4);
  // Every photo near the wanted colour is a candidate; pick one at random so a bed of one
  // colour mixes several different flowers instead of repeating the closest match.
  const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b + 1e-3;
  // Recolouring can't brighten a dark photo convincingly (a dark red turns brown), so
  // photos much darker or lighter than the wanted colour count as poor matches.
  const scored = list.map(({ c, pen }) => ({ c, d: dist(c.meanLin, want) + pen + 0.8 * Math.abs(Math.log(lumOf(c.meanLin) / lumOf(want))) }));
  // The colour distance can rate two saturated, equally bright colours close even when their
  // hues differ (an orange lily against a magenta one); such a pick is fully recoloured.
  const hueOf = (c) => new Color(c.r, c.g, c.b).getHSL(hsl).h;
  const hw = hueOf(want), sat = new Color(want.r, want.g, want.b).getHSL(hsl).s;
  const hueOk = (c) => sat < 0.25 || new Color(c.meanLin.r, c.meanLin.g, c.meanLin.b).getHSL(hsl).s < 0.2
    || Math.min(Math.abs(hueOf(c.meanLin) - hw), 1 - Math.abs(hueOf(c.meanLin) - hw)) < 0.1;
  const min = Math.min(...scored.map((x) => x.d));
  const near = scored.filter((x) => x.d <= min + 0.3);
  // A bed of one photo, even half mirrored, reads as copies: bring in the runner-up if it's close enough to recolour.
  if (near.length < 2) {
    const next = scored.filter((x) => x.d > min + 0.3).sort((a, b) => a.d - b.d)[0];
    if (next && next.d <= min + 1.0) near.push(next);
  }
  const best = near[Math.floor(rand() * near.length) % near.length].c;
  const bd = dist(best.meanLin, want);
  // Recolour keeps the photo's light and shade (its luminance) and takes the hue from the variant.
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // A recoloured head keeps the photo's own light and shade around a petal-like brightness:
  // pale targets (white, cream, blush) are capped so their shading isn't pushed off the top,
  // which would leave a flat paper-white shape.
  const k = Math.min(0.5 / Math.max(lum(want), 1e-3), 1) / Math.max(lum(best.meanLin), 0.02);
  const tint = [want.r * k, want.g * k, want.b * k].map((x) => Math.min(x, 6));
  const mixAmt = !hueOk(best) ? 0.92 : bd < 0.3 ? 0 : Math.min(0.92, (bd - 0.3) * 1.6);
  // Half are mirrored: a free second look for every photo.
  return { cell: best.i, w: rand() < 0.5 ? -best.w : best.w, h: best.h, tint, mix: mixAmt };
}
