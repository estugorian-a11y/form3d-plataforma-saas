import "server-only";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { AppError } from "@/lib/result";
import type { StorageDriver } from "./types";

/** Files on disk. For development and single-server deployments. */
export function localStorage(root: string): StorageDriver {
  const base = path.resolve(/* turbopackIgnore: true */ root, "files");
  const resolve = (key: string) => {
    const target = path.resolve(base, key);
    if (!target.startsWith(base + path.sep)) throw new Error("Invalid storage key");
    return target;
  };

  return {
    name: "Local disk",
    createUpload: async () => null,
    async write(key, body, { maxBytes }) {
      const target = resolve(key);
      await mkdir(path.dirname(target), { recursive: true });
      const partial = `${target}.${process.pid}.partial`;
      let size = 0;
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          size += chunk.length;
          if (size > maxBytes) done(new AppError("VALIDATION", "The file is larger than declared."));
          else done(null, chunk);
        },
      });
      try {
        const source = body instanceof Uint8Array ? Readable.from([Buffer.from(body)]) : Readable.fromWeb(body as NodeReadableStream<Uint8Array>);
        await pipeline(source, limit, createWriteStream(partial));
        await rename(partial, target);
        return size;
      } catch (error) {
        await rm(partial, { force: true });
        throw error;
      }
    },
    read: async (key) => Readable.toWeb(createReadStream(resolve(key))) as ReadableStream<Uint8Array>,
    async readRange(key, start, length) {
      const handle = await open(resolve(key), "r");
      try {
        const buffer = Buffer.alloc(length);
        const { bytesRead } = await handle.read(buffer, 0, length, start);
        return buffer.subarray(0, bytesRead);
      } finally {
        await handle.close();
      }
    },
    signedUrl: async () => null,
    size: async (key) => (await stat(resolve(key)).catch(() => null))?.size ?? null,
    remove: (key) => rm(resolve(key), { force: true }),
  };
}
