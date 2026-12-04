import type { LiveWeatherData, WeatherCondition } from '../types/scene';

/**
 * Maps WMO Weather Interpretation Codes (Open-Meteo) to RidgeCraft atmospheric conditions.
 */
export function mapWmoCodeToWeather(code: number): {
  condition: WeatherCondition;
  description: string;
} {
  if (code === 0 || code === 1) {
    return { condition: 'clear', description: code === 0 ? 'Clear sky' : 'Mainly clear' };
  }
  if (code === 2 || code === 3) {
    return {
      condition: 'overcast',
      description: code === 2 ? 'Partly cloudy' : 'Overcast skies',
    };
  }
  if (code === 45 || code === 48) {
    return { condition: 'mist', description: 'Misty / Foggy' };
  }
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return { condition: 'rain', description: 'Rain showers' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', description: 'Snowfall' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'storm', description: 'Thunderstorm' };
  }
  return { condition: 'clear', description: 'Clear' };
}

export async function fetchWeatherByCoords(
  latitude: number,
  longitude: number,
  locationName = 'Local Weather',
): Promise<LiveWeatherData> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,weather_code`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Weather API error (${response.status})`);
  }

  const data = (await response.json()) as {
    current?: { temperature_2m?: number; weather_code?: number };
  };

  const wmoCode = data.current?.weather_code ?? 0;
  const temperatureC = Math.round(data.current?.temperature_2m ?? 18);
  const mapped = mapWmoCodeToWeather(wmoCode);

  return {
    locationName,
    temperatureC,
    condition: mapped.condition,
    description: mapped.description,
    updatedAt: Date.now(),
  };
}

export async function fetchWeatherByCity(cityQuery: string): Promise<LiveWeatherData> {
  const trimmed = cityQuery.trim();
  if (!trimmed) {
    throw new Error('Please enter a city name.');
  }

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en&format=json`;
  const geoRes = await fetch(geoUrl);
  if (!geoRes.ok) {
    throw new Error(`City lookup failed (${geoRes.status})`);
  }

  const geoData = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const hit = geoData.results?.[0];
  if (!hit) {
    throw new Error(`Could not find "${trimmed}". Try a nearby major city.`);
  }

  const label = hit.country ? `${hit.name}, ${hit.country}` : hit.name;
  return fetchWeatherByCoords(hit.latitude, hit.longitude, label);
}

export function getBrowserCoords(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported in this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => reject(new Error('Location permission denied. You can search by city instead.')),
      { timeout: 8000 },
    );
  });
}
