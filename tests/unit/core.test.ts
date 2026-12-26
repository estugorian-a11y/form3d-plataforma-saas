import { describe, expect, it } from "vitest";
import { formatLength, parseLength, UNITS, fromMm, toMm } from "@/features/scene/units";
import { MATERIAL_CATEGORIES, materialSpecSchema } from "@/features/scene/materials/spec";
import { PRESETS, VARIANTS } from "@/features/scene/materials/library";
import { assignableRoles, can, canManageRole } from "@/lib/permissions";
import { safeNextPath } from "@/utils/safe-path";
import { slugify } from "@/utils/slug";
import { formatBytes, formatRelative } from "@/utils/format";

describe("units", () => {
  it.each([
    ["120", "cm", 1200],
    ["1.2 m", "cm", 1200],
    ["1,2m", "cm", 1200],
    ["47 1/2 in", "cm", 1206.5],
    [`4' 2"`, "cm", 1270],
    ["10", "in", 254],
    ["-5", "mm", -5],
  ] as const)("reads %s with %s as default", (text, unit, mm) => expect(parseLength(text, unit)).toBeCloseTo(mm, 3));

  it.each(["", "abc", "12 parsecs", "1.2.3", "--4"])("refuses %j", (text) => expect(parseLength(text, "cm")).toBeNull());

  it("converts both ways and formats without noise", () => {
    for (const unit of UNITS) expect(toMm(fromMm(1234, unit), unit)).toBeCloseTo(1234, 6);
    expect(formatLength(1200, "cm")).toBe("120 cm");
    expect(formatLength(1000 / 3, "mm")).toBe("333 mm");
    expect(formatLength(304.8, "ft")).toBe("1 ft");
  });
});

describe("material library", () => {
  it("only contains valid materials", () => {
    for (const category of MATERIAL_CATEGORIES) {
      for (const variant of VARIANTS[category]) {
        for (const { color } of variant.colors) expect(materialSpecSchema.safeParse({ ...variant.spec, color }).success, `${category}/${variant.id}`).toBe(true);
      }
    }
    expect(PRESETS.map((p) => p.label)).toEqual(["Matte", "Glossy", "Metal", "Wood", "Glass", "Fabric"]);
  });
});

describe("permissions", () => {
  it("grow with the role", () => {
    expect(can("VIEWER", "project:read")).toBe(true);
    expect(can("VIEWER", "project:edit")).toBe(false);
    expect(can("EDITOR", "project:publish")).toBe(true);
    expect(can("EDITOR", "members:manage")).toBe(false);
    expect(can("ADMIN", "workspace:delete")).toBe(false);
    expect(can("OWNER", "workspace:delete")).toBe(true);
  });

  it("only allow managing people below", () => {
    expect(assignableRoles("OWNER")).toEqual(["ADMIN", "EDITOR", "VIEWER"]);
    expect(assignableRoles("ADMIN")).toEqual(["EDITOR", "VIEWER"]);
    expect(assignableRoles("EDITOR")).toEqual([]);
    expect(canManageRole("ADMIN", "OWNER")).toBe(false);
  });
});

describe("helpers", () => {
  it.each([
    ["/w/acme?tab=1#x", "/w/acme?tab=1#x"],
    ["//evil.example", null],
    ["https://evil.example", null],
    ["/\\evil.example", null],
    ["javascript:alert(1)", null],
    ["", null],
    [undefined, null],
  ])("sanitises the return path %j", (input, output) => expect(safeNextPath(input)).toBe(output));

  it("formats for people", () => {
    expect(slugify("  Möbel & Söhne GmbH ")).toBe("mobel-sohne-gmbh");
    expect(formatBytes(1536)).toBe("1.5 KB");
    const now = new Date("2026-06-10T12:00:00Z");
    expect(formatRelative("2026-06-10T11:59:30Z", now)).toBe("just now");
    expect(formatRelative("2026-06-10T09:00:00Z", now)).toBe("3 hours ago");
    expect(formatRelative("2026-06-09T12:00:00Z", now)).toBe("yesterday");
  });
});
