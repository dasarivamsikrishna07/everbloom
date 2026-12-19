// Weather presets + live weather from Open-Meteo (free, no API key).
export const WEATHER_PRESETS = {
  clear: { kind: 'clear', label: 'Clear', cloud: 0.08, rain: 0, snow: 0, fog: 0, wind: 0.25, storm: 0 },
  cloudy: { kind: 'cloudy', label: 'Cloudy', cloud: 0.7, rain: 0, snow: 0, fog: 0.05, wind: 0.4, storm: 0 },
  rain: { kind: 'rain', label: 'Rain', cloud: 0.85, rain: 0.7, snow: 0, fog: 0.15, wind: 0.5, storm: 0 },
  storm: { kind: 'storm', label: 'Storm', cloud: 1, rain: 1, snow: 0, fog: 0.2, wind: 0.95, storm: 1 },
  snow: { kind: 'snow', label: 'Snow', cloud: 0.8, rain: 0, snow: 0.8, fog: 0.2, wind: 0.3, storm: 0 },
  fog: { kind: 'fog', label: 'Fog', cloud: 0.5, rain: 0, snow: 0, fog: 0.9, wind: 0.1, storm: 0 },
};

export const WEATHER_ORDER = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'];

/** WMO weather code → our weather state. */
export function fromWmo(code, cloudPct, windKmh, temp) {
  let base = WEATHER_PRESETS.clear;
  let label = 'Clear';
  if (code >= 1 && code <= 3) { base = WEATHER_PRESETS.cloudy; label = code === 3 ? 'Overcast' : 'Partly cloudy'; }
  else if (code === 45 || code === 48) { base = WEATHER_PRESETS.fog; label = 'Fog'; }
  else if ((code >= 51 && code <= 57)) { base = { ...WEATHER_PRESETS.rain, rain: 0.35 }; label = 'Drizzle'; }
  else if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    const heavy = code === 65 || code === 67 || code === 82;
    base = { ...WEATHER_PRESETS.rain, rain: heavy ? 1 : 0.65 };
    label = heavy ? 'Heavy rain' : code <= 61 || code === 80 ? 'Light rain' : 'Rain';
  } else if ((code >= 71 && code <= 77) || code === 85 || code === 86) { base = WEATHER_PRESETS.snow; label = 'Snow'; }
  else if (code >= 95) { base = WEATHER_PRESETS.storm; label = 'Thunderstorm'; }
  return {
    ...base,
    cloud: Math.max(base.cloud * 0.6, (cloudPct ?? base.cloud * 100) / 100),
    wind: Math.min(1, 0.12 + (windKmh ?? 10) / 45),
    label,
    temp: typeof temp === 'number' ? Math.round(temp) : null,
  };
}

export async function fetchLiveWeather(lat, lon, signal) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}`
    + '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m';
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  const json = await res.json();
  const c = json.current;
  if (!c) throw new Error('Weather service sent no current conditions');
  return fromWmo(c.weather_code, c.cloud_cover, c.wind_speed_10m, c.temperature_2m);
}
