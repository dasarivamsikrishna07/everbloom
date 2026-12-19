// Seven invented flower varieties. Every shape is described by numbers the petal shader turns
// into geometry: no images anywhere.
//
// petals   petals per layer          layers   rings of petals (inner ones smaller, less open)
// len      petal length (m)          width    max petal width (m)
// pow      where the petal is widest (<1 near the base, >1 near the tip)
// cup      how much the edges curl in   curl   bend along the length (rad, + curls back)
// closed   angle from vertical when shut  open  angle when fully open (rad)
// base/tip colours (sRGB hex)        center colour + size
// pattern  0 plain, 1 freckles, 2 fringed tip, 3 veins
// night    true = opens at night (and glows)
// note     index into the chime scale

export const SPECIES = [
  {
    id: 'sundisc', name: 'Sun daisy', petals: 15, layers: 1, len: 0.17, width: 0.034, pow: 1.0,
    cup: 0.05, curl: -0.25, closed: 0.22, open: 1.42, base: '#f3e7c9', tip: '#fffdf6',
    center: '#f0a92a', centerSize: 0.05, stem: [0.38, 0.62], pattern: 3, night: false, glow: 0, note: 0,
  },
  {
    id: 'ember', name: 'Ember poppy', petals: 4, layers: 1, len: 0.15, width: 0.15, pow: 1.6,
    cup: 0.55, curl: -0.55, closed: 0.12, open: 1.0, base: '#5c0a1a', tip: '#ff5b33',
    center: '#1c1418', centerSize: 0.03, stem: [0.48, 0.8], pattern: 0, night: false, glow: 0, note: 1,
  },
  {
    id: 'blush', name: 'Blush cup', petals: 3, layers: 2, len: 0.14, width: 0.085, pow: 1.3,
    cup: 0.6, curl: -0.45, closed: 0.05, open: 0.6, base: '#f7c3cf', tip: '#e2486f',
    center: '#f6dc78', centerSize: 0.02, stem: [0.36, 0.55], pattern: 0, night: false, glow: 0, note: 2,
  },
  {
    id: 'starlily', name: 'Star lily', petals: 6, layers: 1, len: 0.21, width: 0.048, pow: 0.9,
    cup: 0.18, curl: 1.5, closed: 0.1, open: 1.05, base: '#fff6f1', tip: '#f28db0',
    center: '#d39a33', centerSize: 0.024, stem: [0.55, 0.88], pattern: 1, night: false, glow: 0, note: 3,
  },
  {
    id: 'coral', name: 'Coral puff', petals: 5, layers: 3, len: 0.12, width: 0.095, pow: 1.5,
    cup: 0.65, curl: -0.3, closed: 0.08, open: 0.95, base: '#ffd5c4', tip: '#ff7c66',
    center: '#ffe08a', centerSize: 0.02, stem: [0.4, 0.62], pattern: 0, night: false, glow: 0, note: 4,
  },
  {
    id: 'fringe', name: 'Blue fringe', petals: 10, layers: 1, len: 0.1, width: 0.034, pow: 1.1,
    cup: 0.12, curl: 0.25, closed: 0.3, open: 1.3, base: '#24339a', tip: '#7a95ff',
    center: '#2a1f52', centerSize: 0.022, stem: [0.42, 0.68], pattern: 2, night: false, glow: 0, note: 5,
  },
  {
    id: 'moonflower', name: 'Moonflower', petals: 5, layers: 1, len: 0.11, width: 0.075, pow: 1.4,
    cup: 0.2, curl: -0.15, closed: 0.08, open: 1.45, base: '#e9f4ff', tip: '#ffffff',
    center: '#fff1a6', centerSize: 0.018, stem: [0.32, 0.5], pattern: 3, night: true, glow: 1.6, note: 6,
  },
];

export const LEAF = { len: 0.17, width: 0.036, pow: 1.0, cup: 0.45, curl: 0.95, angle: 1.0, base: '#2c5527', tip: '#6a9a40' };
