// Packs a garden into a URL-safe string. Per flower: 1 byte species + 2 bytes x + 2 bytes z.
// Layout: [version][msgLen][msg bytes…][count lo][count hi][flowers…]
const RANGE = 60;
const MAX_PLANTS = 1500;
const MAX_MSG = 60;

const quant = (v) => Math.round(((Math.max(-RANGE, Math.min(RANGE, v)) + RANGE) / (2 * RANGE)) * 65535);
const unquant = (q) => (q / 65535) * 2 * RANGE - RANGE;

function toB64Url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function encodeGarden(plants, message) {
  // Trim whole characters until the message fits, so a multi-byte letter or emoji is never cut in half.
  const enc = new TextEncoder();
  let chars = Array.from(message || '');
  let msg = enc.encode(chars.join(''));
  while (msg.length > MAX_MSG) { chars = chars.slice(0, -1); msg = enc.encode(chars.join('')); }
  const list = plants.slice(0, MAX_PLANTS);
  const buf = new Uint8Array(2 + msg.length + 2 + list.length * 5);
  let o = 0;
  buf[o++] = 1;
  buf[o++] = msg.length;
  buf.set(msg, o);
  o += msg.length;
  buf[o++] = list.length & 255;
  buf[o++] = list.length >> 8;
  for (const p of list) {
    const qx = quant(p.x);
    const qz = quant(p.z);
    buf[o++] = (p.s & 15) | ((p.v ?? 0) << 4);
    buf[o++] = qx & 255;
    buf[o++] = qx >> 8;
    buf[o++] = qz & 255;
    buf[o++] = qz >> 8;
  }
  return toB64Url(buf);
}

/** Returns { plants, message } or null when the string isn't a garden. */
export function decodeGarden(str, speciesCount) {
  try {
    const b = fromB64Url(str);
    let o = 0;
    if (b[o++] !== 1) return null;
    const ml = b[o++];
    const message = new TextDecoder().decode(b.slice(o, o + ml)).replace(/\uFFFD+$/, '');
    o += ml;
    const n = b[o] | (b[o + 1] << 8);
    o += 2;
    if (n > MAX_PLANTS || o + n * 5 > b.length) return null;
    const plants = [];
    for (let i = 0; i < n; i++) {
      const sv = b[o++];
      const s = sv & 15;
      const v = sv >> 4;
      const qx = b[o] | (b[o + 1] << 8);
      o += 2;
      const qz = b[o] | (b[o + 1] << 8);
      o += 2;
      if (s >= speciesCount) continue;
      plants.push({ s, v, x: unquant(qx), z: unquant(qz), t: 0 });
    }
    return { plants, message };
  } catch {
    return null;
  }
}

export function gardenLink(plants, message) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#g=${encodeGarden(plants, message)}`;
}
