// Sun position from date + location (the low-precision NOAA / Astronomical Almanac formula,
// good to about a degree, which is far more than a sky needs).
const RAD = Math.PI / 180;

export function sunPosition(date, latDeg, lonDeg) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0; // days since J2000
  const g = (357.529 + 0.98560028 * d) * RAD; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude (deg)
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * RAD; // obliquity
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24; // hours
  const lst = gmst * 15 + lonDeg; // deg
  const H = (lst * RAD - ra);
  const lat = latDeg * RAD;
  const elev = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
  return { elevDeg: elev / RAD, azDeg: ((az / RAD) % 360 + 360) % 360 };
}

/** Scene axes: +x east, +y up, -z north. Azimuth is clockwise from north. */
export function directionFrom(elevDeg, azDeg, out) {
  const el = elevDeg * RAD;
  const az = azDeg * RAD;
  out.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
  return out;
}

/** Moon phase 0..1 (0 new, 0.5 full) from a reference new moon. */
export function moonPhase(date) {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const synodic = 29.530588853;
  const days = (date.getTime() - ref) / 86400000;
  return ((days / synodic) % 1 + 1) % 1;
}

/**
 * Where the moon is, approximately: it sits `phase * 360°` east of the sun, which is where the
 * sun stood `phase * 24 h` earlier. Ignores the moon's own declination; looks right in a sky.
 */
export function moonPosition(date, lat, lon) {
  const phase = moonPhase(date);
  const earlier = new Date(date.getTime() - phase * 24 * 3600 * 1000 * 1.035);
  return { ...sunPosition(earlier, lat, lon), phase };
}

/** Without a location: longitude from the time-zone offset, a mid-northern latitude. */
export function guessLocation() {
  const lon = -new Date().getTimezoneOffset() / 4;
  return { lat: 22, lon: Math.max(-180, Math.min(180, lon)) };
}

export function formatClock(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
