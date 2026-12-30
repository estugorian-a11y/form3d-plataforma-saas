import "server-only";
import { z } from "zod";
import type { Weather } from "@/lib/types";
import { env } from "./env";

export interface Coords {
  latitude: number;
  longitude: number;
}

const DESCRIPTIONS: [number[], string][] = [
  [[0], "está despejado"],
  [[1], "está casi despejado"],
  [[2], "hay algunas nubes"],
  [[3], "está nublado"],
  [[45, 48], "hay niebla"],
  [[51, 53, 55, 56, 57], "llovizna"],
  [[61, 63, 66, 80, 81], "llueve"],
  [[65, 67, 82], "llueve con fuerza"],
  [[71, 73, 75, 77, 85, 86], "nieva"],
  [[95, 96, 99], "hay tormenta"],
];

const forecast = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number() }),
  daily: z.object({
    temperature_2m_max: z.array(z.number()).min(1),
    temperature_2m_min: z.array(z.number()).min(1),
    precipitation_probability_max: z.array(z.number().nullable()).min(1),
  }),
});
const places = z.object({ results: z.array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() })).default([]) });

async function get(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!response.ok) throw new Error(`Clima: respuesta ${response.status}`);
  return response.json();
}

async function findCity(name: string) {
  const { results } = places.parse(await get(`${env.geocodingUrl()}?name=${encodeURIComponent(name)}&count=1&language=es`));
  return results[0] ?? null;
}

/** Orden: ubicación del dispositivo, ciudad elegida, ubicación aproximada por IP. Devuelve null si no hay ninguna. */
export async function getWeather(where: { coords?: Coords; city?: string; ip?: Coords & { city: string | null } }): Promise<Weather | null> {
  let target: (Coords & { place: string | null }) | null = null;
  if (where.coords) target = { ...where.coords, place: null };
  else {
    const city = where.city ? await findCity(where.city).catch(() => null) : null;
    if (city) target = { ...city, place: city.name };
    else if (where.ip) target = { ...where.ip, place: where.ip.city };
  }
  if (!target) return null;

  // Dos decimales son más o menos un kilómetro: basta para el clima y no revela la dirección.
  const query = `latitude=${target.latitude.toFixed(2)}&longitude=${target.longitude.toFixed(2)}`;
  const data = forecast.parse(
    await get(`${env.weatherUrl()}?${query}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto`),
  );
  const code = data.current.weather_code;
  return {
    place: target.place,
    temperature: Math.round(data.current.temperature_2m),
    description: DESCRIPTIONS.find(([codes]) => codes.includes(code))?.[1] ?? "el tiempo está variable",
    high: Math.round(data.daily.temperature_2m_max[0]!),
    low: Math.round(data.daily.temperature_2m_min[0]!),
    rainChance: data.daily.precipitation_probability_max[0] ?? 0,
  };
}
