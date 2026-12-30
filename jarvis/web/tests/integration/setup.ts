import { execFileSync } from "node:child_process";
import { beforeAll, beforeEach } from "vitest";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://jarvis:jarvis@localhost:5432/jarvis_test";
if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL debe nombrar una base de datos terminada en _test.");
Object.assign(process.env, { DATABASE_URL: url, AUTH_SECRET: "prueba-prueba-prueba-prueba-prueba", OWNER_EMAIL: "persona@example.com" });

beforeAll(() => {
  execFileSync("node", ["scripts/migrate.mjs"], { env: process.env, stdio: "pipe" });
});

beforeEach(async () => {
  const { query } = await import("@/server/db");
  await query("TRUNCATE memories, messages, settings");
});
