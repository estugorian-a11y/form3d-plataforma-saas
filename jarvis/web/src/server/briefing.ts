import "server-only";
import type { Briefing, Weather } from "@/lib/types";
import { localTime } from "./time";

const degrees = (value: number) => (Math.abs(value) === 1 ? `${value} grado` : `${value} grados`);

function weatherText(weather: Weather | null | "failed"): string {
  if (weather === "failed") return "No he podido consultar el clima.";
  if (!weather) return "No sé dónde estás, así que no puedo darte el clima. Activa la ubicación o escribe tu ciudad en Ajustes.";
  const place = weather.place ? `En ${weather.place}` : "Donde estás";
  const rain = weather.rainChance >= 10 ? `, con un ${weather.rainChance} % de probabilidad de lluvia` : "";
  return `${place} hay ${degrees(weather.temperature)} y ${weather.description}. Hoy la máxima será de ${weather.high} y la mínima de ${weather.low}${rain}.`;
}

/** El saludo no depende de la IA, para que salga aunque no haya cupo o conexión con ella. */
export function buildBriefing(input: { now: Date; timeZone: string; name: string; weather: Weather | null | "failed" }): Briefing {
  const { hour, minute } = localTime(input.now, input.timeZone);
  const part = hour >= 5 && hour < 12 ? "Buenos días" : hour >= 12 && hour < 20 ? "Buenas tardes" : "Buenas noches";
  const greeting = input.name ? `${part}, ${input.name}` : part;
  const clock = `${hour % 12 || 12}:${String(minute).padStart(2, "0")}`;
  const time = clock.startsWith("1:") ? `Es la ${clock}.` : `Son las ${clock}.`;
  const found = input.weather === "failed" ? null : input.weather;
  return { greeting, spoken: `${greeting}. ${time} ${weatherText(input.weather)}`, weather: found, missing: found ? [] : ["weather"] };
}
