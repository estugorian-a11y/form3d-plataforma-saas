import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required."),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must have at least 32 characters."),
  APP_URL: optional,
  VERCEL_PROJECT_PRODUCTION_URL: optional,

  AUTH_GOOGLE_ID: optional,
  AUTH_GOOGLE_SECRET: optional,
  AUTH_APPLE_ID: optional,
  AUTH_APPLE_TEAM_ID: optional,
  AUTH_APPLE_KEY_ID: optional,
  AUTH_APPLE_PRIVATE_KEY: optional,
  AUTH_MICROSOFT_ENTRA_ID_ID: optional,
  AUTH_MICROSOFT_ENTRA_ID_SECRET: optional,
  AUTH_MICROSOFT_ENTRA_ID_ISSUER: optional,
  AUTH_HIDE_UNCONFIGURED: optional,

  STORAGE_DRIVER: z.enum(["local", "s3", "database"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./storage"),
  S3_ENDPOINT: optional,
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,

  RESEND_API_KEY: optional,
  MAIL_FROM: optional,

  ANTHROPIC_API_KEY: optional,
  ASSISTANT_MODEL: z.string().default("claude-opus-5-6"),

  GENERATION_PROVIDER: optional,

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  STRIPE_PRICE_PRO: optional,
  STRIPE_PRICE_BUSINESS: optional,
  DEFAULT_PLAN: z.enum(["FREE", "PRO", "BUSINESS", "ENTERPRISE"]).default("FREE"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Read lazily so that building the app does not require runtime secrets. */
export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`).join("\n");
      throw new Error(`Invalid environment configuration:\n${details}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export function appUrl(path = ""): string {
  const { APP_URL, VERCEL_PROJECT_PRODUCTION_URL } = env();
  const base = APP_URL ?? (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  return `${base.replace(/\/$/, "")}${path}`;
}
