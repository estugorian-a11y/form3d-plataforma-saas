import "server-only";
import pg from "pg";
import { env } from "./env";

const store = globalThis as unknown as { jarvisPool?: pg.Pool };

function pool(): pg.Pool {
  if (!store.jarvisPool) {
    store.jarvisPool = new pg.Pool({ connectionString: env.databaseUrl(), max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    // Neon cierra las conexiones inactivas. Sin esto, ese cierre tumbaría el proceso.
    store.jarvisPool.on("error", (error) => console.error("Conexión inactiva cerrada:", error.message));
  }
  return store.jarvisPool;
}

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await pool().query<T>(text, values)).rows;
}
