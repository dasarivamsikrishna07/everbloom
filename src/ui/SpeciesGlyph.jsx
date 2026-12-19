import { SPECIES } from '../lib/species.js';

const GOLDEN_DEG = 137.508;

/** A tiny drawing of a species in a chosen colour, built from the same numbers as its 3D petals. */
export default function SpeciesGlyph({ index, variant = 0, size = 40 }) {
  const sp = SPECIES[index];
  const [, base, tip] = sp.variants[variant] ?? sp.variants[0];
  const id = `g-${sp.id}-${variant}`;

  if (sp.spike) {
    // Lavender: a stem with buds stacked toward the top.
    const buds = [];
    for (let i = 0; i < 9; i++) {
      const y = 10 - i * 3;
      const w = 3.4 - i * 0.22;
      buds.push(<ellipse key={`l${i}`} cx={-w * 0.55} cy={y} rx={w * 0.55} ry={2} fill={i % 2 ? tip : base} />);
      buds.push(<ellipse key={`r${i}`} cx={w * 0.55} cy={y - 1.2} rx={w * 0.55} ry={2} fill={i % 2 ? base : tip} />);
    }
    return (
      <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden>
        <path d="M0 19 V-14" stroke="#5f9140" strokeWidth="1.6" strokeLinecap="round" />
        {buds}
      </svg>
    );
  }

  const petals = [];
  for (let L = sp.layers - 1; L >= 0; L--) {
    const scale = 1 - L * Math.max(sp.shrink ?? 0, 0.12);
    const len = Math.min(17, 8 + sp.len * 55) * scale;
    const w = Math.min(9, Math.max(1.8, sp.width * 70)) * scale;
    for (let p = 0; p < sp.petals; p++) {
      const a = sp.golden ? (L * sp.petals + p) * GOLDEN_DEG : ((p + (L % 2) * 0.5) / sp.petals) * 360;
      petals.push(
        <path
          key={`${L}-${p}`}
          d={`M0 0 C ${w} ${-len * 0.25} ${w} ${-len * 0.85} 0 ${-len} C ${-w} ${-len * 0.85} ${-w} ${-len * 0.25} 0 0 Z`}
          transform={`rotate(${a})`}
          fill={`url(#${id})`}
          stroke={sp.layers > 2 ? 'rgba(0,0,0,0.18)' : 'none'}
          strokeWidth="0.4"
        />,
      );
    }
  }
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden>
      <defs>
        <radialGradient id={id} cx="0" cy="0" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0.1" stopColor={base} />
          <stop offset="1" stopColor={tip} />
        </radialGradient>
      </defs>
      {petals}
      {sp.centerSize > 0.012 && <circle r={Math.min(9, Math.max(2.2, sp.centerSize * 75))} fill={sp.center} />}
    </svg>
  );
}
