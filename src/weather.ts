import type { WeatherKind, WeatherState } from "./types";

export const WEATHER_OPTIONS: {
  kind: WeatherKind;
  label: string;
  shortDesc: string;
}[] = [
  {
    kind: "rain",
    label: "Rain",
    shortDesc: "wet cobblestones & puddle ripples",
  },
  {
    kind: "sunny",
    label: "Sunny",
    shortDesc: "warm afternoon light & drifting pollen",
  },
  {
    kind: "clear",
    label: "Dusk",
    shortDesc: "warm twilight & drifting fireflies",
  },
  {
    kind: "overcast",
    label: "Fog",
    shortDesc: "silver mist & quiet grey-hour",
  },
  {
    kind: "snow",
    label: "Snow",
    shortDesc: "soft midnight flurries",
  },
  {
    kind: "storm",
    label: "Storm",
    shortDesc: "heavy rain & distant flashes",
  },
];

export function randomWeather(): WeatherKind {
  const hour = new Date().getHours();
  const daylight = hour >= 7 && hour < 19;
  // Lean toward daylight while the real sun is up, and toward dusk after dark.
  const pool: WeatherKind[] = daylight
    ? ["sunny", "sunny", "clear", "overcast", "rain", "storm", "snow"]
    : ["clear", "clear", "overcast", "rain", "storm", "snow", "sunny"];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function mapWmoCodeToWeather(
  code: number,
  isDay = true
): WeatherKind {
  if (code === 0 || code === 1) {
    return isDay ? "sunny" : "clear";
  }
  if (code === 2) {
    return isDay ? "sunny" : "overcast";
  }
  if (code === 3 || code === 45 || code === 48) {
    return "overcast";
  }
  if (
    code === 71 ||
    code === 73 ||
    code === 75 ||
    code === 77 ||
    code === 85 ||
    code === 86
  ) {
    return "snow";
  }
  if (code === 95 || code === 96 || code === 99) {
    return "storm";
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return "rain";
  }
  return "rain";
}

interface OpenMeteoResponse {
  current?: {
    weather_code?: unknown;
    temperature_2m?: unknown;
    is_day?: unknown;
  };
}

function getWeatherLabel(kind: WeatherKind): string {
  const match = WEATHER_OPTIONS.find((opt) => opt.kind === kind);
  return match ? match.label : kind;
}

function requestCurrentPosition(): Promise<
  { ok: true; lat: number; lon: number } | { ok: false; error: string }
> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({
      ok: false,
      error: "Geolocation is not supported in this browser.",
    });
  }

  return new Promise((resolve) => {
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            ok: true,
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            resolve({
              ok: false,
              error: "Location permission was denied.",
            });
          } else if (err.code === err.TIMEOUT) {
            resolve({
              ok: false,
              error: "Location request timed out.",
            });
          } else {
            resolve({
              ok: false,
              error: "Could not determine your location.",
            });
          }
        },
        { timeout: 8000, maximumAge: 600000 }
      );
    } catch {
      resolve({
        ok: false,
        error: "Unable to access geolocation.",
      });
    }
  });
}

export async function fetchLocalWeather(): Promise<
  { ok: true; weather: WeatherState } | { ok: false; error: string }
> {
  const pos = await requestCurrentPosition();
  if (!pos.ok) {
    return pos;
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    pos.lat.toFixed(4)
  )}&longitude=${encodeURIComponent(
    pos.lon.toFixed(4)
  )}&current=weather_code,temperature_2m,is_day`;

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer =
    controller !== null
      ? setTimeout(() => controller.abort(), 8000)
      : null;

  try {
    const response = await fetch(url, {
      signal: controller ? controller.signal : undefined,
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Weather service unavailable (${response.status}).`,
      };
    }

    const data = (await response.json()) as OpenMeteoResponse;
    const rawCode = data?.current?.weather_code;
    const rawTemp = data?.current?.temperature_2m;
    const rawIsDay = data?.current?.is_day;

    if (typeof rawCode !== "number" || !Number.isFinite(rawCode)) {
      return {
        ok: false,
        error: "Received unexpected weather data.",
      };
    }

    const isDay = typeof rawIsDay === "number" ? rawIsDay === 1 : true;
    const kind = mapWmoCodeToWeather(rawCode, isDay);
    const tempC =
      typeof rawTemp === "number" && Number.isFinite(rawTemp)
        ? Math.round(rawTemp)
        : undefined;
    const label = getWeatherLabel(kind);

    return {
      ok: true,
      weather: {
        kind,
        source: "geo",
        tempC,
        label,
      },
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        error: "Weather request timed out.",
      };
    }
    return {
      ok: false,
      error: "Could not reach the weather service.",
    };
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

export function applyWeatherTheme(kind: WeatherKind): void {
  if (typeof document === "undefined" || !document.documentElement) {
    return;
  }
  document.documentElement.dataset.weather = kind;
}
