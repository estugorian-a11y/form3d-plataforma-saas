import { execFileSync } from "node:child_process";
import pg from "pg";
import { TEST_DATABASE_URL, workerDatabase, WORKERS } from "./env";

/** Applies the real migrations once, then copies the result for each worker. Refuses anything not named as a test database. */
export default async function setup() {
  const base = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!/^\w+_test$/.test(base)) throw new Error("TEST_DATABASE_URL must name a database ending in _test.");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL }, stdio: "pipe" });

  const admin = new URL(TEST_DATABASE_URL);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    for (let worker = 1; worker <= WORKERS; worker++) {
      const { name } = workerDatabase(worker);
      await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await client.query(`CREATE DATABASE "${name}" TEMPLATE "${base}"`);
    }
  } finally {
    await client.end();
  }
}
