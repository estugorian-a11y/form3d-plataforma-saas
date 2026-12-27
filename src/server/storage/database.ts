import "server-only";
import { db } from "@/db/client";
import { AppError } from "@/lib/result";
import type { StorageDriver } from "./types";

/** Uploads pass through our own route, and Vercel refuses request bodies over 4.5 MB. */
export const DATABASE_MAX_FILE = 4 * 1024 ** 2;

async function collect(body: ReadableStream<Uint8Array> | Uint8Array, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const tooLarge = () => new AppError("VALIDATION", "The file is larger than declared.");
  if (body instanceof Uint8Array) {
    if (body.byteLength > maxBytes) throw tooLarge();
    return new Uint8Array(body);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Files as rows in PostgreSQL. For trials and small installations that have no file storage service. */
export function databaseStorage(): StorageDriver {
  return {
    name: "Database",
    maxFileSize: DATABASE_MAX_FILE,
    createUpload: async () => null,
    async write(key, body, { maxBytes }) {
      const data = await collect(body, maxBytes);
      await db.storedFile.upsert({ where: { key }, create: { key, data }, update: { data } });
      return data.byteLength;
    },
    async read(key) {
      const { data } = await db.storedFile.findUniqueOrThrow({ where: { key } });
      return new Blob([data]).stream() as ReadableStream<Uint8Array>;
    },
    async readRange(key, start, length) {
      const [row] = await db.$queryRaw<{ part: Uint8Array }[]>`
        SELECT substring("data" FROM ${start + 1}::int FOR ${length}::int) AS part FROM "StoredFile" WHERE "key" = ${key}`;
      if (!row) throw new Error("Stored file not found");
      return row.part;
    },
    signedUrl: async () => null,
    async size(key) {
      const [row] = await db.$queryRaw<{ size: number }[]>`SELECT octet_length("data") AS size FROM "StoredFile" WHERE "key" = ${key}`;
      return row?.size ?? null;
    },
    async remove(key) {
      await db.storedFile.deleteMany({ where: { key } });
    },
  };
}
