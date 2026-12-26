import { describe, expect, it } from "vitest";
import { s3Storage } from "@/server/storage/s3";

const endpoint = process.env.TEST_S3_ENDPOINT;

/** Runs against any S3-compatible server, for example `moto_server`. Skipped when none is given. */
describe.skipIf(!endpoint)("S3 storage", () => {
  const driver = s3Storage({ endpoint: endpoint ?? "", region: "us-east-1", bucket: "form3d-test", accessKeyId: "test", secretAccessKey: "test" });
  const bytes = new TextEncoder().encode("hello storage");

  it("uploads directly with a signed URL, reads ranges, signs downloads and deletes", async () => {
    await fetch(`${endpoint}/form3d-test`, { method: "PUT" });
    const target = await driver.createUpload("w/a", { mimeType: "image/png", size: bytes.byteLength });
    expect(new URL(target!.url).searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    const uploaded = await fetch(target!.url, { method: "PUT", headers: target!.headers, body: bytes });
    expect(uploaded.status).toBe(200);
    expect(await driver.size("w/a")).toBe(bytes.byteLength);
    expect(new TextDecoder().decode(await driver.readRange("w/a", 6, 7))).toBe("storage");
    expect(await (await fetch((await driver.signedUrl("w/a"))!)).text()).toBe("hello storage");
    expect(await new Response(await driver.read("w/a")).text()).toBe("hello storage");
    expect(await driver.write("w/b", new Blob([bytes]).stream(), { mimeType: "image/png", maxBytes: 100 })).toBe(bytes.byteLength);
    await driver.remove("w/a");
    expect(await driver.size("w/a")).toBeNull();
  });
});
