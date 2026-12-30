import { ownerRoute } from "@/server/route";
import { getSettings, saveSettings, settingsSchema } from "@/server/settings";

export const GET = ownerRoute(async () => Response.json({ settings: await getSettings() }));

export const PUT = ownerRoute(async (request) => Response.json({ settings: await saveSettings(settingsSchema.parse(await request.json())) }));
