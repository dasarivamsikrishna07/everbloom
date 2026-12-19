import { SPECIES } from '../lib/species.js';

/** A tiny top-down drawing of a species, built from the same numbers as its 3D petals. */
export default function SpeciesGlyph({ index, size = 40 }) {
  const sp = SPECIES[index];
  const id = `g-${sp.id}`;
  const petals = [];
  for (let L = sp.layers - 1; L >= 0; L--) {
    const scale = 1 - L * 0.22;
    const len = Math.min(17, 9 + sp.len * 50) * scale;
    const w = Math.min(9, Math.max(1.8, sp.width * 70)) * scale;
    for (let p = 0; p < sp.petals; p++) {
      const a = ((p + (L % 2) * 0.5) / sp.petals) * 360;
      petals.push(
        <path
          key={`${L}-${p}`}
          d={`M0 0 C ${w} ${-len * 0.25} ${w} ${-len * 0.85} 0 ${-len} C ${-w} ${-len * 0.85} ${-w} ${-len * 0.25} 0 0 Z`}
          transform={`rotate(${a})`}
          fill={`url(#${id})`}
          opacity={1 - L * 0.08}
        />,
      );
    }
  }
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden>
      <defs>
        <radialGradient id={id} cx="0" cy="0" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0.1" stopColor={sp.base} />
          <stop offset="1" stopColor={sp.tip} />
        </radialGradient>
      </defs>
      {petals}
      <circle r={Math.max(2.2, sp.centerSize * 75)} fill={sp.center} />
    </svg>
  );
}
