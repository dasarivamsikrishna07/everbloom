import { SPECIES } from '../lib/species.js';

/*
 * Little botanical drawings for the seed picker, one per species, in the chosen colour.
 * Each is drawn the way a field guide would show it: face-on for daisy-like heads,
 * from the side for cups and spikes (rose, tulip, lavender), always on a short stem.
 * Colours follow the 3D petals: `base` at the root of a petal, `tip` at its edge.
 */

const STEM = '#7f9f63';
const LEAF = '#6d8f55';
const LEAF_DARK = '#4e7040';
const INK = 'rgba(20, 30, 22, 0.34)';

// Petal outlines, pointing up from the origin. L = length, W = half width.
const SHAPES = {
  oval: (L, W) => `M0 0C${W} ${-L * 0.15} ${W} ${-L * 0.92} 0 ${-L}C${-W} ${-L * 0.92} ${-W} ${-L * 0.15} 0 0Z`,
  point: (L, W) => `M0 0C${W} ${-L * 0.3} ${W * 0.55} ${-L * 0.8} 0 ${-L}C${-W * 0.55} ${-L * 0.8} ${-W} ${-L * 0.3} 0 0Z`,
  round: (L, W) => `M0 0C${W * 1.35} ${-L * 0.15} ${W * 1.25} ${-L} 0 ${-L}C${-W * 1.25} ${-L} ${-W * 1.35} ${-L * 0.15} 0 0Z`,
  notch: (L, W) => `M0 0C${W} ${-L * 0.2} ${W * 1.05} ${-L} ${W * 0.5} ${-L}L0 ${-L * 0.86}L${-W * 0.5} ${-L}C${-W * 1.05} ${-L} ${-W} ${-L * 0.2} 0 0Z`,
  fringe: (L, W) => `M0 0L${W * 0.55} ${-L * 0.6}L${W} ${-L}L${W * 0.35} ${-L * 0.84}L0 ${-L * 1.04}L${-W * 0.35} ${-L * 0.84}L${-W} ${-L}L${-W * 0.55} ${-L * 0.6}Z`,
};

function ring(key, n, L, W, shape, fill, { offset = 0, stroke = INK, sw = 0.45, cy = 0 } = {}) {
  const d = SHAPES[shape](L, W);
  return Array.from({ length: n }, (_, i) => (
    <path key={`${key}${i}`} d={d} fill={fill} stroke={stroke} strokeWidth={sw} transform={`translate(0 ${cy}) rotate(${offset + (i / n) * 360})`} />
  ));
}

const Leaf = ({ x, y, rot, len = 9, w = 3.4, fill = LEAF }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <path d={`M0 0C${w} ${-len * 0.25} ${w * 0.8} ${-len * 0.8} 0 ${-len}C${-w * 0.8} ${-len * 0.8} ${-w} ${-len * 0.25} 0 0Z`} fill={fill} />
    <path d={`M0 -0.5L0 ${-len * 0.85}`} stroke={LEAF_DARK} strokeWidth="0.5" />
  </g>
);

const Stem = ({ d = 'M0 20C0 14 -0.6 8 0 2', w = 1.5 }) => (
  <path d={d} fill="none" stroke={STEM} strokeWidth={w} strokeLinecap="round" />
);

/** A short stem with one leaf, under a face-on flower head centred at (0, -5). */
const FaceStem = ({ leafSide = 1 }) => (
  <>
    <Stem d="M0 20C0.4 14 -0.4 8 0 0" />
    <Leaf x={0.2} y={15} rot={leafSide * 52} len={8} w={3} />
  </>
);

const HEAD = 'translate(0 -5)';

function draw(sp, base, tip, gid) {
  const radial = `url(#${gid}r)`;
  const linear = `url(#${gid}l)`;
  switch (sp.id) {
    case 'rose':
      return (
        <>
          <Stem d="M0 20C1 13 -1 7 0 1" />
          <Leaf x={0.3} y={14} rot={-55} len={8} w={3.4} />
          <Leaf x={0} y={9} rot={58} len={6.5} w={2.8} />
          <path d="M-5 1C-4 -2 -1 -2 0 0C1 -2 4 -2 5 1C2 3 -2 3 -5 1Z" fill={LEAF_DARK} />
          <path d="M-10.5 -8C-12 1 -5 4.5 0 4.5C5 4.5 12 1 10.5 -8C6 -4 -6 -4 -10.5 -8Z" fill={linear} stroke={INK} strokeWidth="0.5" />
          <path d="M-7.5 -9C-8 -17 8 -17 7.5 -9C7 -5 -7 -5 -7.5 -9Z" fill={linear} stroke={INK} strokeWidth="0.5" />
          <path d="M-8.5 -6.5C-7 -2 -2 -0.5 1 -1" fill="none" stroke={INK} strokeWidth="0.55" />
          <path d="M-2.4 -10.5C-2.4 -13.6 3.6 -13.6 3.6 -10.5C3.6 -7.6 -2.8 -7.8 -3.6 -10.5" fill="none" stroke={base} strokeWidth="0.9" strokeLinecap="round" />
        </>
      );
    case 'tulip':
      return (
        <>
          <Stem d="M0 20C0 13 0.5 7 0 0" />
          <path d="M0 20C-6 15 -8 8 -6.5 1C-4 7 -2 12 0 20Z" fill={LEAF} />
          <path d="M0 20C5 16 8 10 7 4C4.5 9 2 14 0 20Z" fill={LEAF_DARK} />
          <path d="M-8.5 -15L-4 -8.5L0 -17L4 -8.5L8.5 -15C10.5 -5 7.5 1.5 0 1.5C-7.5 1.5 -10.5 -5 -8.5 -15Z" fill={linear} stroke={INK} strokeWidth="0.5" />
          <path d="M0 -17C-3 -10 -3 -3 0 1.5M0 -17C3 -10 3 -3 0 1.5" fill="none" stroke={INK} strokeWidth="0.5" />
        </>
      );
    case 'sunflower':
      return (
        <>
          <Stem d="M0 20C0.5 14 -0.5 8 0 0" w={2} />
          <Leaf x={0.3} y={15} rot={55} len={9} w={4} />
          <g transform={HEAD}>
            {ring('a', 14, 13.5, 2.4, 'point', tip, { offset: 13 })}
            {ring('b', 14, 12, 2.2, 'point', radial)}
            <circle r="6" fill={sp.center} />
            <circle r="6" fill="none" stroke="#6a4a1a" strokeWidth="0.9" strokeDasharray="0.8 1.2" />
            <circle r="3.4" fill="none" stroke="#5a3d16" strokeWidth="0.7" strokeDasharray="0.6 1" />
          </g>
        </>
      );
    case 'lavender': {
      const buds = [];
      for (let i = 0; i < 11; i++) {
        const y = 2 - i * 2.05;
        const w = 2.7 - i * 0.14;
        const c = i % 2 ? tip : base;
        buds.push(<ellipse key={`l${i}`} cx={-w * 0.58} cy={y} rx={w * 0.6} ry={1.5} fill={c} transform={`rotate(-24 ${-w * 0.58} ${y})`} />);
        buds.push(<ellipse key={`r${i}`} cx={w * 0.58} cy={y - 1} rx={w * 0.6} ry={1.5} fill={i % 2 ? base : tip} transform={`rotate(24 ${w * 0.58} ${y - 1})`} />);
      }
      return (
        <>
          <Stem d="M0 20V-19" w={1.1} />
          <path d="M0 20C-3 14 -6 12 -8 8C-5 11 -2 14 0 20Z" fill={LEAF} />
          <path d="M0 20C3 15 6 13 8.5 10C5.5 12 2 15 0 20Z" fill={LEAF_DARK} />
          <path d="M-0.3 18C-2 12 -4 9 -5 4" fill="none" stroke={LEAF} strokeWidth="1" strokeLinecap="round" />
          {buds}
        </>
      );
    }
    case 'daisy':
      return (
        <>
          <FaceStem />
          <g transform={HEAD}>
            {ring('a', 16, 13, 1.9, 'oval', radial, { offset: 11 })}
            {ring('b', 16, 12, 1.8, 'oval', radial)}
            <circle r="4.2" fill={sp.center} />
            <circle r="4.2" fill="none" stroke="#c07d12" strokeWidth="0.7" strokeDasharray="0.7 1" />
          </g>
        </>
      );
    case 'poppy':
      return (
        <>
          <Stem d="M0 20C-2 14 2 8 0 0" w={1.3} />
          <path d="M-1 16C-4 14 -6 15 -8 12C-5 12 -3 13 -1 16Z" fill={LEAF} />
          <g transform={HEAD}>
            {ring('a', 4, 13.5, 8.2, 'round', radial, { offset: 45 })}
            {ring('b', 4, 11.5, 7, 'round', radial, { sw: 0.6 })}
            <circle r="3.6" fill={sp.center} />
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return <circle key={i} cx={Math.cos(a) * 4.8} cy={Math.sin(a) * 4.8} r="0.7" fill={sp.center} />;
            })}
            <circle r="1.6" fill="#6f7f4a" />
          </g>
        </>
      );
    case 'lily':
      return (
        <>
          <FaceStem leafSide={-1} />
          <g transform={HEAD}>
            {ring('a', 3, 14.5, 4.3, 'point', radial, { offset: 0 })}
            {ring('b', 3, 13.5, 4, 'point', radial, { offset: 60 })}
            {Array.from({ length: 6 }, (_, i) => (
              <path key={`v${i}`} d="M0 -2L0 -9" stroke={base === tip ? INK : base} strokeWidth="0.6" strokeDasharray="0.6 1.1" transform={`rotate(${i * 60 + 4})`} />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <g key={`s${i}`} transform={`rotate(${i * 60 + 30})`}>
                <path d="M0 0L0 -7.5" stroke="#d8e0a0" strokeWidth="0.55" />
                <ellipse cy="-7.8" rx="0.8" ry="1.4" fill="#a8521c" />
              </g>
            ))}
            <circle r="1.6" fill={sp.center} />
          </g>
        </>
      );
    case 'peony':
      return (
        <>
          <FaceStem />
          <g transform={HEAD}>
            {ring('a', 7, 13.5, 6.4, 'round', radial)}
            {ring('b', 7, 10.5, 5.2, 'round', radial, { offset: 26 })}
            {ring('c', 6, 7.5, 4, 'round', tip, { offset: 10 })}
            {ring('d', 5, 4.6, 2.8, 'round', radial, { offset: 40 })}
            <circle r="1.5" fill={sp.center} />
          </g>
        </>
      );
    case 'marigold':
      return (
        <>
          <FaceStem leafSide={-1} />
          <g transform={HEAD}>
            {ring('a', 14, 12.5, 3, 'notch', base, { sw: 0.35 })}
            {ring('b', 13, 10, 2.8, 'notch', radial, { offset: 14, sw: 0.35 })}
            {ring('c', 11, 7.4, 2.5, 'notch', tip, { offset: 5, sw: 0.35 })}
            {ring('d', 8, 4.6, 2, 'notch', radial, { offset: 20, sw: 0.35 })}
            <circle r="1.4" fill={sp.center} />
          </g>
        </>
      );
    case 'cornflower':
      return (
        <>
          <Stem d="M0 20C0 14 0.6 8 0 0" w={1.1} />
          <path d="M0 15C-3 12 -6 11 -9 9C-6 9.5 -3 11 0 15Z" fill={LEAF} />
          <g transform={HEAD}>
            {ring('a', 10, 13, 3.6, 'fringe', radial, { sw: 0.4 })}
            {ring('b', 8, 7.5, 2.4, 'fringe', tip, { offset: 22, sw: 0.4 })}
            <circle r="3" fill={sp.center} />
            {Array.from({ length: 7 }, (_, i) => (
              <path key={`s${i}`} d="M0 -1L0 -4.2" stroke="#b7a6e8" strokeWidth="0.5" transform={`rotate(${i * 51})`} />
            ))}
          </g>
        </>
      );
    case 'moonflower':
      return (
        <>
          <FaceStem />
          <g transform={HEAD}>
            <circle r="15" fill="#c8d6ff" opacity="0.16" />
            {ring('a', 5, 13.5, 7.8, 'round', radial, { sw: 0.5 })}
            <circle r="11.5" fill="none" stroke="rgba(150,170,210,0.35)" strokeWidth="0.5" />
            {Array.from({ length: 5 }, (_, i) => (
              <path key={`c${i}`} d="M0 -2.5L0 -13" stroke="rgba(170,190,225,0.9)" strokeWidth="0.7" transform={`rotate(${i * 72 + 36})`} />
            ))}
            <circle r="2.6" fill={sp.center} />
          </g>
        </>
      );
    case 'ranunculus':
      return (
        <>
          <FaceStem leafSide={-1} />
          <g transform={HEAD}>
            {[13, 11.2, 9.4, 7.7, 6.1, 4.6, 3.2].map((r, i) => (
              <circle key={i} cx={i * 0.18} cy={-i * 0.22} r={r} fill={i % 2 ? radial : tip} stroke={INK} strokeWidth="0.45" />
            ))}
            <path d="M-1.6 -1.2C-1.6 -3.2 2 -3.2 2 -1C2 1 -1 1.4 -2.4 -0.2" fill="none" stroke={base} strokeWidth="0.7" />
            <circle cx="1.4" cy="-1.6" r="0.9" fill={sp.center} />
          </g>
        </>
      );
    case 'cosmos':
      return (
        <>
          <Stem d="M0 20C-1 13 1 7 0 0" w={1.1} />
          <path d="M0 14L-3.5 10M-1.8 12L-6 11M0 14L3 11M1.6 12.4L5 12.6" stroke={LEAF} strokeWidth="0.8" strokeLinecap="round" />
          <g transform={HEAD}>
            {ring('a', 8, 13.5, 4.8, 'notch', radial, { offset: 22.5 })}
            <circle r="3.6" fill={sp.center} />
            <circle r="3.6" fill="none" stroke="#b07a10" strokeWidth="0.6" strokeDasharray="0.6 0.9" />
          </g>
        </>
      );
    case 'dahlia':
      return (
        <>
          <FaceStem />
          <g transform={HEAD}>
            {ring('a', 12, 13.5, 2.8, 'point', base, { sw: 0.4 })}
            {ring('b', 12, 11, 2.6, 'point', radial, { offset: 15, sw: 0.4 })}
            {ring('c', 10, 8.2, 2.3, 'point', tip, { offset: 6, sw: 0.4 })}
            {ring('d', 8, 5.2, 1.9, 'point', radial, { offset: 22, sw: 0.4 })}
            <circle r="1.6" fill={sp.center} />
          </g>
        </>
      );
    case 'zinnia':
      return (
        <>
          <FaceStem leafSide={-1} />
          <g transform={HEAD}>
            {ring('a', 13, 13, 3.4, 'oval', radial, { sw: 0.4 })}
            {ring('b', 11, 9.6, 3, 'oval', radial, { offset: 16, sw: 0.4 })}
            {ring('c', 9, 6.6, 2.4, 'oval', tip, { offset: 4, sw: 0.4 })}
            <circle r="3.2" fill={sp.center} />
            {Array.from({ length: 8 }, (_, i) => (
              <circle key={`f${i}`} cx={Math.cos(i * 0.785) * 3.3} cy={Math.sin(i * 0.785) * 3.3} r="0.75" fill="#f3c63a" />
            ))}
          </g>
        </>
      );
    default:
      return (
        <>
          <FaceStem />
          <g transform={HEAD}>
            {ring('a', sp.petals || 6, 12, 3.5, 'oval', radial)}
            <circle r="3" fill={sp.center} />
          </g>
        </>
      );
  }
}

/** A tiny field-guide drawing of a species in a chosen colour. */
export default function SpeciesGlyph({ index, variant = 0, size = 40 }) {
  const sp = SPECIES[index];
  const [, base, tip] = sp.variants[variant] ?? sp.variants[0];
  const gid = `g-${sp.id}-${variant}`;
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden focusable="false" className="glyph">
      <defs>
        <radialGradient id={`${gid}r`} cx="0" cy="0" r="14" gradientUnits="userSpaceOnUse">
          <stop offset="0.12" stopColor={base} />
          <stop offset="0.95" stopColor={tip} />
        </radialGradient>
        <linearGradient id={`${gid}l`} x1="0" y1="4" x2="0" y2="-17" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={base} />
          <stop offset="1" stopColor={tip} />
        </linearGradient>
      </defs>
      {draw(sp, base, tip, gid)}
    </svg>
  );
}
