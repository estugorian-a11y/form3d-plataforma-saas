/** Base database for tests. Each worker gets its own copy, so test files can run at the same time. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://form3d:form3d@localhost:5432/form3d_test";
export const WORKERS = 4;

export function workerDatabase(worker: number | string): { url: string; name: string } {
  const url = new URL(TEST_DATABASE_URL);
  const name = `${url.pathname.slice(1)}_${worker}`;
  url.pathname = `/${name}`;
  return { url: url.toString(), name };
}
