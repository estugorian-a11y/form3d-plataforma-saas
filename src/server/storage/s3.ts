import "server-only";
import { AwsClient } from "aws4fetch";
import type { StorageDriver } from "./types";

export interface S3Options {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/** Any S3-compatible service: AWS S3, Cloudflare R2, MinIO. The bucket needs CORS rules for PUT and GET from the app origin. */
export function s3Storage(options: S3Options): StorageDriver {
  const client = new AwsClient({
    accessKeyId: options.accessKeyId,
    secretAccessKey: options.secretAccessKey,
    region: options.region,
    service: "s3",
  });
  const urlFor = (key: string) => `${options.endpoint.replace(/\/$/, "")}/${options.bucket}/${key}`;
  const presign = async (key: string, method: "GET" | "PUT", expires: number, headers: Record<string, string> = {}) => {
    const url = new URL(urlFor(key));
    url.searchParams.set("X-Amz-Expires", String(expires));
    const signed = await client.sign(url.toString(), { method, headers, aws: { signQuery: true, allHeaders: true } });
    return signed.url;
  };
  const request = async (key: string, init: RequestInit = {}) => {
    const response = await client.fetch(urlFor(key), init);
    if (!response.ok) throw new Error(`Storage responded ${response.status} to ${init.method ?? "GET"}`);
    return response;
  };

  return {
    name: "S3-compatible storage",
    async createUpload(key, { mimeType, size }) {
      // The signature covers type and length, so the browser cannot upload something else.
      const url = await presign(key, "PUT", 900, { "content-type": mimeType, "content-length": String(size) });
      return { url, headers: { "content-type": mimeType } };
    },
    async write(key, body, { mimeType }) {
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
      await request(key, { method: "PUT", body: bytes as BodyInit, headers: { "content-type": mimeType } });
      return bytes.byteLength;
    },
    read: async (key) => (await request(key)).body!,
    readRange: async (key, start, length) =>
      new Uint8Array(await (await request(key, { headers: { range: `bytes=${start}-${start + length - 1}` } })).arrayBuffer()),
    signedUrl: (key) => presign(key, "GET", 3600),
    async size(key) {
      const response = await client.fetch(urlFor(key), { method: "HEAD" });
      return response.ok ? Number(response.headers.get("content-length")) : null;
    },
    async remove(key) {
      await request(key, { method: "DELETE" });
    },
  };
}
