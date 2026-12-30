import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildBriefing } from "@/server/briefing";
import { getWeather } from "@/server/weather";
import { startFakeServices, type FakeServices } from "../fake-services";

let fake: FakeServices;
beforeAll(async () => {
  fake = await startFakeServices();
  process.env.WEATHER_URL = `${fake.url}/weather`;
  process.env.GEOCODING_URL = `${fake.url}/geocoding`;
});
afterAll(() => fake.close());
beforeEach(() => {
  fake.weatherStatus = 200;
  fake.requests.length = 0;
});

const ip = { latitude: 40.4168, longitude: -3.7038, city: "Madrid" };

describe("clima", () => {
  it("prefiere la ubicación del dispositivo y la redondea antes de enviarla", async () => {
    const weather = await getWeather({ coords: { latitude: 41.387412, longitude: 2.168654 }, city: "Quito", ip });
    expect(weather).toEqual({ place: null, temperature: 21, description: "está despejado", high: 25, low: 14, rainChance: 40 });
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]!.path).toContain("latitude=41.39&longitude=2.17");
  });
  it("usa la ciudad elegida y, si no hay, la aproximada por IP", async () => {
    expect((await getWeather({ city: "Quito", ip }))?.place).toBe("Quito");
    expect((await getWeather({ ip }))?.place).toBe("Madrid");
    expect((await getWeather({ city: "Nohayciudad", ip }))?.place).toBe("Madrid");
  });
  it("sin lugar devuelve null y si el servicio falla lanza un error", async () => {
    expect(await getWeather({})).toBeNull();
    fake.weatherStatus = 500;
    await expect(getWeather({ ip })).rejects.toThrow();
  });
});

describe("resumen", () => {
  const weather = { place: "Madrid", temperature: 21, description: "está despejado", high: 25, low: 14, rainChance: 40 };
  const at = (iso: string, extra = {}) => buildBriefing({ now: new Date(iso), timeZone: "Europe/Madrid", name: "", weather, ...extra });

  it("saluda según la hora local", () => {
    expect(at("2026-12-30T07:05:00Z").greeting).toBe("Buenos días");
    expect(at("2026-12-30T15:00:00Z", { name: "Ana" }).greeting).toBe("Buenas tardes, Ana");
    expect(at("2026-12-30T21:00:00Z").greeting).toBe("Buenas noches");
    expect(at("2026-12-30T07:05:00Z", { timeZone: "No/Existe" }).greeting).toBe("Buenos días");
  });
  it("cuenta el clima con frases naturales", () => {
    const { spoken, missing } = at("2026-12-30T07:05:00Z");
    expect(spoken).toBe("Buenos días. Son las 8:05. En Madrid hay 21 grados y está despejado. Hoy la máxima será de 25 y la mínima de 14, con un 40 % de probabilidad de lluvia.");
    expect(missing).toEqual([]);
    expect(at("2026-12-30T12:00:00Z").spoken).toContain("Es la 1:00.");
  });
  it("usa el singular con un grado", () => {
    expect(at("2026-12-30T07:05:00Z", { weather: { ...weather, temperature: 1 } }).spoken).toContain("hay 1 grado y");
  });
  it("dice qué ha faltado", () => {
    expect(at("2026-12-30T07:05:00Z", { weather: "failed" })).toMatchObject({ missing: ["weather"], spoken: expect.stringContaining("No he podido consultar el clima.") });
    expect(at("2026-12-30T07:05:00Z", { weather: null }).spoken).toContain("No sé dónde estás");
  });
});
