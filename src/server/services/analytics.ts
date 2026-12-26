import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { env } from "@/lib/env";
import { assertCan, projectScope, type Actor } from "../authz";
import { sha256 } from "../crypto";
import type { ShareLink } from "@/db/client";

export const publicEventSchema = z.object({
  token: z.string().min(10).max(64),
  type: z.enum(["MODEL_VIEW", "CONFIGURATION_CHANGE", "MATERIAL_SELECT", "VARIANT_SELECT", "CONVERSION"]),
  label: z.string().trim().max(120).optional(),
  value: z.number().finite().nonnegative().max(1e9).optional(),
});

/** Recognises repeat visits within one day without storing an address or a cookie. */
export const visitorHash = (ip: string, userAgent: string, now = new Date()) =>
  sha256(`${env().AUTH_SECRET}:${now.toISOString().slice(0, 10)}:${ip}:${userAgent}`).slice(0, 24);

export async function recordEvent(link: Pick<ShareLink, "id" | "workspaceId" | "projectId">, input: z.output<typeof publicEventSchema>, visitor: string): Promise<void> {
  await db.analyticsEvent.create({
    data: {
      workspaceId: link.workspaceId,
      projectId: link.projectId,
      shareLinkId: link.id,
      type: input.type,
      label: input.label,
      metadata: input.value === undefined ? {} : { value: input.value },
      visitor,
    },
  });
}

export const RANGES = { "7": 7, "30": 30, "90": 90 } as const;
export type Range = keyof typeof RANGES;
export const parseRange = (value: unknown): Range => (typeof value === "string" && value in RANGES ? (value as Range) : "30");

export interface AnalyticsReport {
  days: { date: string; views: number }[];
  totals: { views: number; visitors: number; changes: number; shares: number; conversions: number };
  materials: { label: string; count: number }[];
  variants: { label: string; count: number }[];
  options: { label: string; count: number }[];
  projects: { id: string; name: string; views: number; changes: number; conversions: number }[];
}

/** Everything here is counted from recorded events. An empty workspace gets zeros, never samples. */
export async function getAnalytics(actor: Actor, range: Range, projectId?: string): Promise<AnalyticsReport> {
  assertCan(actor, "analytics:read");
  const projects = await db.project.findMany({ where: { AND: [projectScope(actor), projectId ? { id: projectId } : {}] }, select: { id: true, name: true } });
  const ids = projects.map((project) => project.id);
  const count = RANGES[range];
  const today = new Date(new Date().toISOString().slice(0, 10));
  const since = new Date(today.getTime() - (count - 1) * 86_400_000);
  // Columns hold UTC without a zone, so compare as text to stay independent of the database's own time zone.
  const sinceSql = since.toISOString().slice(0, 19);
  const where = { projectId: { in: ids }, createdAt: { gte: since } };

  const top = async (type: "MATERIAL_SELECT" | "VARIANT_SELECT" | "CONFIGURATION_CHANGE") => {
    const rows = await db.analyticsEvent.groupBy({ by: ["label"], where: { ...where, type, label: { not: null } }, _count: { _all: true }, orderBy: { _count: { label: "desc" } }, take: 8 });
    return rows.map((row) => ({ label: row.label!, count: row._count._all }));
  };

  const [byDay, byType, visitors, materials, variants, options, byProject] = await Promise.all([
    db.$queryRaw<{ date: string; views: number }[]>`
      SELECT to_char("createdAt", 'YYYY-MM-DD') AS date, count(*)::int AS views FROM "AnalyticsEvent"
      WHERE "projectId" = ANY(${ids}) AND "type" = 'MODEL_VIEW' AND "createdAt" >= ${sinceSql}::timestamp GROUP BY 1`,
    db.analyticsEvent.groupBy({ by: ["type"], where, _count: { _all: true } }),
    db.$queryRaw<{ count: number }[]>`
      SELECT count(DISTINCT "visitor")::int AS count FROM "AnalyticsEvent"
      WHERE "projectId" = ANY(${ids}) AND "type" = 'MODEL_VIEW' AND "createdAt" >= ${sinceSql}::timestamp`,
    top("MATERIAL_SELECT"),
    top("VARIANT_SELECT"),
    top("CONFIGURATION_CHANGE"),
    db.analyticsEvent.groupBy({ by: ["projectId", "type"], where, _count: { _all: true } }),
  ]);

  const views = new Map(byDay.map((row) => [row.date, row.views]));
  const total = (type: string) => byType.find((row) => row.type === type)?._count._all ?? 0;
  const changeTypes = ["CONFIGURATION_CHANGE", "MATERIAL_SELECT", "VARIANT_SELECT"];
  const perProject = (id: string, types: string[]) => byProject.filter((row) => row.projectId === id && types.includes(row.type)).reduce((sum, row) => sum + row._count._all, 0);

  return {
    days: Array.from({ length: count }, (_, i) => {
      const date = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      return { date, views: views.get(date) ?? 0 };
    }),
    totals: {
      views: total("MODEL_VIEW"),
      visitors: visitors[0]?.count ?? 0,
      changes: changeTypes.reduce((sum, type) => sum + total(type), 0),
      shares: total("SHARE"),
      conversions: total("CONVERSION"),
    },
    materials,
    variants,
    options,
    projects: projects
      .map(({ id, name }) => ({ id, name, views: perProject(id, ["MODEL_VIEW"]), changes: perProject(id, changeTypes), conversions: perProject(id, ["CONVERSION"]) }))
      .filter((row) => row.views + row.changes + row.conversions > 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, 20),
  };
}
