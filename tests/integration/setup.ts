import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, vi } from "vitest";
import { workerDatabase } from "./env";

const directory = mkdtempSync(path.join(tmpdir(), "form3d-test-"));
vi.stubEnv("DATABASE_URL", workerDatabase(process.env.VITEST_POOL_ID ?? 1).url);
vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret-test");
vi.stubEnv("APP_URL", "http://localhost:3000");
vi.stubEnv("STORAGE_DRIVER", "local");
vi.stubEnv("STORAGE_LOCAL_DIR", directory);
vi.stubEnv("GENERATION_PROVIDER", "test");
vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder");
vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_placeholder");
vi.stubEnv("STRIPE_PRICE_PRO", "price_pro");
vi.stubEnv("STRIPE_PRICE_BUSINESS", "price_business");
vi.stubEnv("ANTHROPIC_API_KEY", "");

const { db } = await import("@/db/client");

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "User", "Workspace", "VerificationToken", "RateLimit" CASCADE');
});

afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});
