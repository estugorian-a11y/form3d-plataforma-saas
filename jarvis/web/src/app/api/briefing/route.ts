import { z } from "zod";
import { buildBriefing } from "@/server/briefing";
import { ownerRoute } from "@/server/route";
import { getSettings } from "@/server/settings";
import { getWeather, type Coords } from "@/server/weather";

const coords = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
const body = z.object({ timeZone: z.string().max(60), coords: coords.nullish() });

/** Ubicación aproximada que añade Vercel. En local no existe. */
function fromIp(headers: Headers): (Coords & { city: string | null }) | undefined {
  const parsed = coords.safeParse({ latitude: Number(headers.get("x-vercel-ip-latitude") ?? NaN), longitude: Number(headers.get("x-vercel-ip-longitude") ?? NaN) });
  if (!parsed.success) return undefined;
  let city = headers.get("x-vercel-ip-city");
  try {
    city = city && decodeURIComponent(city);
  } catch {
    city = null;
  }
  return { ...parsed.data, city };
}

/** POST, y no GET, para que la ubicación no quede en los registros de direcciones. */
export const POST = ownerRoute(async (request) => {
  const input = body.parse(await request.json());
  const settings = await getSettings();
  const weather = await getWeather({ coords: input.coords ?? undefined, city: settings.city, ip: fromIp(request.headers) }).catch((error: unknown) => {
    console.error(error);
    return "failed" as const;
  });
  return Response.json({ briefing: buildBriefing({ now: new Date(), timeZone: input.timeZone, name: settings.name, weather }) });
});
