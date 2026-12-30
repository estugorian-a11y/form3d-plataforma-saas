import "server-only";
import { z } from "zod";
import type { Settings } from "@/lib/types";
import { query } from "./db";

/** Vídeo oficial de "Back in Black". Se puede cambiar en Ajustes. */
export const DEFAULT_VIDEO = "pAgnJDJN4VA";

/** Acepta el identificador o cualquier enlace habitual de YouTube. */
function videoId(value: string): string | null {
  if (/^[\w-]{11}$/.test(value)) return value;
  return /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})(?![\w-])/.exec(value)?.[1] ?? null;
}

export const settingsSchema = z.object({
  name: z.string().trim().max(40).default(""),
  city: z.string().trim().max(80).default(""),
  videoId: z
    .string()
    .trim()
    .max(300)
    .default(DEFAULT_VIDEO)
    .transform((value, context) => {
      const id = value ? videoId(value) : DEFAULT_VIDEO;
      if (id) return id;
      context.addIssue({ code: "custom", message: "Pega un enlace de YouTube válido." });
      return z.NEVER;
    }),
});

export async function getSettings(): Promise<Settings> {
  const [row] = await query<{ data: unknown }>("SELECT data FROM settings");
  const parsed = settingsSchema.safeParse(row?.data ?? {});
  return parsed.success ? parsed.data : settingsSchema.parse({});
}

export async function saveSettings(settings: Settings): Promise<Settings> {
  await query("INSERT INTO settings (data) VALUES ($1) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data", [JSON.stringify(settings)]);
  return settings;
}
