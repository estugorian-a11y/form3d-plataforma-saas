import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // DIRECT_URL bypasses a connection pooler when running migrations.
  // `prisma generate` never connects, so a missing URL must not fail an install.
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || "" },
});
