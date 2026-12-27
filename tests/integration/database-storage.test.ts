import { afterEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { DATABASE_MAX_FILE, databaseStorage } from "@/server/storage/database";

const driver = databaseStorage();
const bytes = new TextEncoder().encode("hello storage");
const png = { mimeType: "image/png", maxBytes: 100 };
const stream = () => new Blob([bytes]).stream() as ReadableStream<Uint8Array>;

describe("Database storage", () => {
  afterEach(() => db.storedFile.deleteMany());

  it("writes, reads whole files and ranges, and deletes", async () => {
    expect(await driver.write("w/a", stream(), png)).toBe(bytes.byteLength);
    expect(await driver.size("w/a")).toBe(bytes.byteLength);
    expect(new TextDecoder().decode(await driver.readRange("w/a", 6, 7))).toBe("storage");
    expect(await new Response(await driver.read("w/a")).text()).toBe("hello storage");
    await driver.remove("w/a");
    expect(await driver.size("w/a")).toBeNull();
    await expect(driver.read("w/a")).rejects.toThrow();
    await driver.remove("w/a");
  });

  it("keeps binary data intact and replaces a file on a second write", async () => {
    const binary = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 31) % 256);
    await driver.write("w/b", bytes, png);
    await driver.write("w/b", binary, { mimeType: "image/png", maxBytes: binary.byteLength });
    expect(new Uint8Array(await new Response(await driver.read("w/b")).arrayBuffer())).toEqual(binary);
    expect(new Uint8Array(await driver.readRange("w/b", 65_000, 10_000))).toEqual(binary.slice(65_000));
  });

  it("refuses more bytes than declared and stores nothing", async () => {
    await expect(driver.write("w/c", stream(), { mimeType: "image/png", maxBytes: 5 })).rejects.toThrow("larger than declared");
    expect(await driver.size("w/c")).toBeNull();
  });

  it("sends uploads through the app and declares a size limit below what Vercel accepts", async () => {
    expect(await driver.createUpload("w/d", { mimeType: "image/png", size: 1 })).toBeNull();
    expect(await driver.signedUrl("w/d")).toBeNull();
    expect(driver.maxFileSize).toBe(DATABASE_MAX_FILE);
    expect(DATABASE_MAX_FILE).toBeLessThan(4_500_000);
  });
});
