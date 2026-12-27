import "server-only";
import { env } from "@/lib/env";
import { databaseStorage } from "./database";
import { localStorage } from "./local";
import { s3Storage } from "./s3";
import type { StorageDriver } from "./types";

let driver: StorageDriver | null = null;

export function storage(): StorageDriver {
  if (driver) return driver;
  const e = env();
  if (e.STORAGE_DRIVER === "s3") {
    const { S3_ENDPOINT: endpoint, S3_BUCKET: bucket, S3_ACCESS_KEY_ID: accessKeyId, S3_SECRET_ACCESS_KEY: secretAccessKey } = e;
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new Error("STORAGE_DRIVER is s3 but S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID or S3_SECRET_ACCESS_KEY is missing.");
    }
    driver = s3Storage({ endpoint, bucket, accessKeyId, secretAccessKey, region: e.S3_REGION });
  } else if (e.STORAGE_DRIVER === "database") {
    driver = databaseStorage();
  } else {
    if (process.env.VERCEL) throw new Error("Files on Vercel do not persist between requests. Set STORAGE_DRIVER to s3, with the S3_ variables, or to database.");
    driver = localStorage(e.STORAGE_LOCAL_DIR);
  }
  return driver;
}
