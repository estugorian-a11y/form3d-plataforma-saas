import { describe, expect, it } from "vitest";
import { deviceFromUserAgent } from "@/lib/device";
import { isOwner } from "@/server/owner";

describe("isOwner", () => {
  const owner = "Persona@Example.com";
  it("acepta solo al propietario verificado", () => {
    expect(isOwner("persona@example.com", true, owner)).toBe(true);
    expect(isOwner(" PERSONA@example.com ", true, owner)).toBe(true);
    expect(isOwner("persona@example.com", false, owner)).toBe(false);
    expect(isOwner("persona@example.com", undefined, owner)).toBe(false);
    expect(isOwner("otra@example.com", true, owner)).toBe(false);
  });
  it("no acepta a nadie si falta el propietario", () => {
    expect(isOwner("", true, "")).toBe(false);
    expect(isOwner(undefined, true, undefined)).toBe(false);
    expect(isOwner("persona@example.com", true, "")).toBe(false);
  });
});

describe("deviceFromUserAgent", () => {
  it.each([
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15", "mac"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "mac"],
    ["Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1", "ipad"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "other"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "other"],
    ["Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36", "other"],
    ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "other"],
    ["", "other"],
  ])("%s", (ua, device) => {
    expect(deviceFromUserAgent(ua)).toBe(device);
  });
});
