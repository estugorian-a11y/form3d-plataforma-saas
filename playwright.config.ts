import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/** Runs against a production build with its own database. See README, Testing. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 75_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 3,
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: "off",
    launchOptions: {
      executablePath: process.env.E2E_CHROMIUM || undefined,
      // Software rendering, so that WebGL works on machines without a graphics card. The embed test loads a page from
      // a made-up public address that includes this local server, which browsers otherwise refuse.
      args: ["--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx prisma migrate deploy && npx next start -p ${port}`,
        url: `${baseURL}/api/health`,
        timeout: 60_000,
        env: {
          DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://form3d:form3d@localhost:5432/form3d_e2e",
          DIRECT_URL: "",
          AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
          APP_URL: baseURL,
          STORAGE_LOCAL_DIR: "./storage/e2e",
          DEFAULT_PLAN: "BUSINESS",
          GENERATION_PROVIDER: "test",
        },
      },
});
