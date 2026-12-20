// Every flower is described by numbers. In the garden most species wear a photographed head
// (src/lib/photos.js) on a modelled stem with modelled leaves; the petal numbers below still drive
// the shader-made petals for lavender's spike, for any species without a usable photo, and the
// colours, opening and closing, and sizes of all of them. Leaf shapes per species: LEAF_FORM in
// src/scene/Flowers.jsx.
//
// petals    petals per ring                 layers     rings of petals (inner rings smaller, more closed)
// golden    rings spiral by the golden angle (roses, peonies) instead of alternating
// len       petal length (m)                width      max petal width (m)
// pow       where the petal is widest (<1 near the base, >1 near the tip)
// cup       edges curling in                roll       edges rolling back near the tip (rose lips)
// curl      bend along the length (rad, + bends outward/down)
// closed    angle from vertical when shut   open       angle when fully open (rad)
// shrink    size lost per inner ring        tighten    openness lost per inner ring
// closes    folds shut at night (tulips, poppies, daisies do; roses don't)
// night     opens at night instead (and glows)
// spike     a stem of small buds instead of a head (lavender); buds = how many
// faceSun   the head turns to follow the sun (sunflowers)
// center    disc colour + size; seeds = draw a seed spiral
// variants  [name, base colour, tip colour]
// pattern   0 plain, 1 freckles, 2 fringed tip, 3 veins, 4 dark blotch at the base, 5 notched tip
// ruffle    wavy petal edges (0 smooth … 1 frilly)
// round     broad petals with rounded tops        sepals     green sepals under the head
// leaves    count + size multiplier
// note      index into the chime scale

export const SPECIES = [
  {
    id: 'rose', name: 'Rose', round: true, sepals: 5, petals: 5, layers: 7, golden: true, len: 0.09, width: 0.088, pow: 1.8,
    cup: 0.9, roll: 0.55, curl: -0.45, closed: 0.02, open: 0.95, shrink: 0.08, tighten: 0.24, closes: false, ruffle: 0.06,
    center: '#7a0d1c', centerSize: 0.01, stem: [0.48, 0.72], pattern: 0, leaves: 5, leafScale: 0.8, note: 0,
    variants: [
      ['Red', '#4d0612', '#c4102a'], ['Pink', '#b8476c', '#f79bb5'], ['White', '#d6cfbf', '#fffaf2'],
      ['Yellow', '#c48f12', '#ffe066'], ['Peach', '#d0714f', '#ffc3a0'],
    ],
  },
  {
    id: 'tulip', name: 'Tulip', round: true, ruffle: 0.05, petals: 3, layers: 2, golden: false, len: 0.11, width: 0.075, pow: 1.35,
    cup: 0.8, roll: 0.12, curl: -0.4, closed: 0.03, open: 0.45, shrink: 0.03, tighten: 0.12, closes: true,
    center: '#e0cc63', centerSize: 0.014, stem: [0.38, 0.56], pattern: 0, leaves: 2, leafScale: 1.6, note: 1,
    variants: [
      ['Red', '#6e0910', '#e8202e'], ['Yellow', '#cf8f00', '#ffd23f'], ['Pink', '#b0405f', '#ff8fb3'],
      ['Purple', '#2e0f44', '#8e44ad'], ['White', '#cfd2c4', '#fbfbf4'],
    ],
  },
  {
    id: 'sunflower', name: 'Sunflower', petals: 14, layers: 2, golden: false, len: 0.13, width: 0.034, pow: 1.1,
    cup: 0.12, roll: 0, curl: 0.25, closed: 0.3, open: 1.45, shrink: 0.04, tighten: 0.05, closes: false, faceSun: true,
    center: '#3a2410', centerSize: 0.085, seeds: true, stem: [1.0, 1.4], pattern: 3, leaves: 4, leafScale: 1.9, note: 2,
    variants: [['Gold', '#b8700b', '#ffc61a'], ['Lemon', '#c9a514', '#ffe76a'], ['Rust', '#7a2a0a', '#d9651c']],
  },
  {
    id: 'lavender', name: 'Lavender', spike: true, buds: 30, len: 0.024, width: 0.011, pow: 1.2,
    cup: 0.3, roll: 0, curl: 0.2, closed: 0.45, open: 0.45, closes: false, center: '#6b4fa0', centerSize: 0,
    stem: [0.45, 0.68], pattern: 0, leaves: 2, leafScale: 0.7, note: 3,
    variants: [['Lavender', '#4a3078', '#9b7fd4'], ['Deep', '#331d5c', '#6f4cb4']],
  },
  {
    id: 'daisy', name: 'Daisy', petals: 16, layers: 1, golden: false, len: 0.14, width: 0.03, pow: 1.0,
    cup: 0.05, roll: 0, curl: -0.2, closed: 0.22, open: 1.42, shrink: 0, tighten: 0, closes: true,
    center: '#f0a92a', centerSize: 0.042, stem: [0.36, 0.58], pattern: 3, leaves: 2, leafScale: 0.8, note: 4,
    variants: [['White', '#e8e0c8', '#fffdf6'], ['Blush', '#e9b8c4', '#fff1f4']],
  },
  {
    id: 'poppy', name: 'Poppy', round: true, ruffle: 0.5, petals: 4, layers: 1, golden: false, len: 0.14, width: 0.14, pow: 1.6,
    cup: 0.5, roll: 0.2, curl: -0.5, closed: 0.12, open: 1.0, shrink: 0, tighten: 0, closes: true,
    center: '#1c1418', centerSize: 0.028, stem: [0.48, 0.78], pattern: 4, leaves: 2, leafScale: 0.8, note: 5,
    variants: [['Red', '#7a0b0b', '#e8321e'], ['Orange', '#b9440b', '#ff9a1f'], ['Pink', '#b23a62', '#ff8ab0']],
  },
  {
    id: 'lily', name: 'Lily', ruffle: 0.35, petals: 6, layers: 1, golden: false, len: 0.2, width: 0.05, pow: 0.9,
    cup: 0.2, roll: 0.3, curl: 1.4, closed: 0.1, open: 1.0, shrink: 0, tighten: 0, closes: false,
    center: '#c98f2c', centerSize: 0.022, stem: [0.55, 0.88], pattern: 1, leaves: 4, leafScale: 0.9, note: 6,
    variants: [['Pink', '#fff3ee', '#f08aae'], ['Tiger', '#e0661a', '#ffa040'], ['White', '#eef0e6', '#ffffff'], ['Stargazer', '#c2185b', '#ff7fb5']], // new colours go last: saved gardens and links store the index
  },
  {
    id: 'peony', name: 'Peony', round: true, petals: 7, layers: 6, ruffle: 0.25, golden: true, len: 0.12, width: 0.1, pow: 1.5,
    cup: 0.85, roll: 0.25, curl: -0.3, closed: 0.08, open: 1.05, shrink: 0.1, tighten: 0.16, closes: false,
    center: '#ffe08a', centerSize: 0.016, stem: [0.42, 0.62], pattern: 0, leaves: 3, leafScale: 1.1, note: 7,
    variants: [['Pink', '#f2b6c6', '#e5648e'], ['Coral', '#ffcbb8', '#ff7b62'], ['Cream', '#f4ead8', '#fffaf0']],
  },
  {
    id: 'marigold', name: 'Marigold', petals: 12, layers: 6, ruffle: 0.4, golden: true, len: 0.055, width: 0.034, pow: 1.2,
    cup: 0.35, roll: 0.1, curl: 0.35, closed: 0.6, open: 1.35, shrink: 0.11, tighten: 0.12, closes: false,
    center: '#a8460a', centerSize: 0.012, stem: [0.32, 0.5], pattern: 2, leaves: 3, leafScale: 0.7, note: 8,
    variants: [['Orange', '#c25000', '#ff9a14'], ['Gold', '#d08a00', '#ffd03a']],
  },
  {
    id: 'cornflower', name: 'Cornflower', petals: 10, layers: 1, golden: false, len: 0.09, width: 0.032, pow: 1.1,
    cup: 0.12, roll: 0, curl: 0.25, closed: 0.3, open: 1.3, shrink: 0, tighten: 0, closes: true,
    center: '#2a1f52', centerSize: 0.02, stem: [0.42, 0.66], pattern: 2, leaves: 2, leafScale: 0.6, note: 9,
    variants: [['Blue', '#22319a', '#6f8cff'], ['Violet', '#46207a', '#a77bff']],
  },
  {
    id: 'moonflower', name: 'Moonflower', round: true, ruffle: 0.3, petals: 5, layers: 1, golden: false, len: 0.11, width: 0.085, pow: 1.4,
    cup: 0.45, roll: 0.15, curl: -0.25, closed: 0.06, open: 1.05, shrink: 0, tighten: 0, closes: false, night: true,
    center: '#fff1a6', centerSize: 0.016, stem: [0.32, 0.5], pattern: 3, glow: 0.7, leaves: 2, leafScale: 1.2, note: 10,
    variants: [['Moon white', '#dfeaf7', '#ffffff']],
  },
  {
    id: 'ranunculus', name: 'Ranunculus', round: true, petals: 6, layers: 9, golden: true, len: 0.07, width: 0.075, pow: 1.9,
    cup: 1.0, roll: 0.05, curl: -0.35, closed: 0.03, open: 1.0, shrink: 0.075, tighten: 0.1, closes: false, ruffle: 0.1,
    center: '#5f7a2a', centerSize: 0.008, stem: [0.36, 0.55], pattern: 0, leaves: 2, leafScale: 0.8, note: 11,
    variants: [['Orange', '#d4541a', '#ffa66b'], ['Coral', '#d9475a', '#ff9b9b'], ['Blush', '#e8a0a8', '#fff0ee'], ['Butter', '#e0b430', '#fff2a8']],
  },
  {
    id: 'cosmos', name: 'Cosmos', petals: 8, layers: 1, golden: false, len: 0.11, width: 0.065, pow: 1.15,
    cup: 0.15, roll: 0, curl: -0.15, closed: 0.25, open: 1.38, shrink: 0, tighten: 0, closes: true, ruffle: 0.35,
    center: '#f2b51c', centerSize: 0.024, stem: [0.6, 0.95], pattern: 5, leaves: 2, leafScale: 0.55, note: 12,
    variants: [['Magenta', '#9c0f4a', '#e8287a'], ['Crimson', '#7a0618', '#d61a3c'], ['Pink', '#d86c9a', '#ffc2da'], ['White', '#e6dfe6', '#fffcff']],
  },
  {
    id: 'dahlia', name: 'Dahlia', petals: 10, layers: 6, golden: true, len: 0.085, width: 0.036, pow: 1.0,
    cup: 0.85, roll: 0, curl: 0.15, closed: 0.35, open: 1.4, shrink: 0.12, tighten: 0.1, closes: false, ruffle: 0,
    center: '#c79a2a', centerSize: 0.01, stem: [0.5, 0.8], pattern: 0, leaves: 3, leafScale: 1.0, note: 13,
    variants: [['Wine', '#4a0418', '#b01848'], ['Peach', '#e07a52', '#ffd0a6'], ['Lilac', '#7a4fa0', '#d9b8f2']],
  },
  {
    id: 'zinnia', name: 'Zinnia', petals: 13, layers: 3, golden: true, len: 0.07, width: 0.042, pow: 1.4,
    cup: 0.2, roll: 0, curl: 0.05, closed: 0.4, open: 1.42, shrink: 0.2, tighten: 0.18, closes: false, ruffle: 0.2,
    center: '#5a2a10', centerSize: 0.016, stem: [0.42, 0.66], pattern: 3, leaves: 2, leafScale: 0.9, note: 14,
    variants: [['Scarlet', '#9a0c10', '#ff3a2a'], ['Hot pink', '#a81462', '#ff5fa8'], ['Lime', '#7f9a20', '#d8f07a']],
  },
];

export const LEAF = { len: 0.16, width: 0.034, pow: 1.0, cup: 0.45, curl: 0.95, angle: 1.0, base: '#1c3519', tip: '#3f6330' };
