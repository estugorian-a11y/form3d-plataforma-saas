import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "@/lib/env";
import { PrismaClient } from "./generated/client";

const create = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: env().DATABASE_URL }) });

const globalStore = globalThis as { __db?: PrismaClient };

/** Created on first use, and kept across hot reloads in development. */
export const db = new Proxy({} as PrismaClient, {
  get(_, property) {
    const client = (globalStore.__db ??= create());
    const value: unknown = Reflect.get(client, property);
    return typeof value === "function" ? (value.bind(client) as unknown) : value;
  },
});

export * from "./generated/client";
