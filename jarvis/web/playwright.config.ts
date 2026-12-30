import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";
import { FAKE_PORT, OWNER, SECRET, voiceTrack } from "./tests/e2e/shared";

const port = Number(process.env.E2E_PORT ?? 3200);
const microphone = path.resolve("test-results/microfono.wav");
mkdirSync(path.dirname(microphone), { recursive: true });
if (!process.env.TEST_WORKER_INDEX) writeFileSync(microphone, voiceTrack());

/** Prueba la compilación de producción con su propia base de datos. Ejecuta antes `npm run build`. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/output",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Comparten la base de datos y los servicios simulados.
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1440, height: 900 },
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    launchOptions: {
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${microphone}%noloop`],
    },
  },
  webServer: {
    command: `node scripts/migrate.mjs && npx next start -p ${port}`,
    url: `http://localhost:${port}/api/health`,
    timeout: 60_000,
    env: {
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://jarvis:jarvis@localhost:5432/jarvis_e2e",
      DATABASE_URL_UNPOOLED: "",
      AUTH_SECRET: SECRET,
      AUTH_URL: `http://localhost:${port}`,
      OWNER_EMAIL: OWNER,
      AUTH_GOOGLE_ID: "prueba",
      AUTH_GOOGLE_SECRET: "prueba",
      GROQ_API_KEY: "prueba",
      GROQ_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/ai`,
      WEATHER_URL: `http://127.0.0.1:${FAKE_PORT}/weather`,
      GEOCODING_URL: `http://127.0.0.1:${FAKE_PORT}/geocoding`,
    },
  },
});
