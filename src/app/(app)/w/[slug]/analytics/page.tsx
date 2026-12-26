import type { Metadata } from "next";
import { ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { RankedBars, ViewsChart } from "@/features/analytics/charts";
import { AnalyticsFilters } from "@/features/analytics/filters";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { getAnalytics, parseRange } from "@/server/services/analytics";
import { listProjects } from "@/server/services/projects";
import { formatNumber } from "@/utils/format";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ days?: string; project?: string }> }) {
  const { actor, workspace } = await loadWorkspace((await params).slug);
  const query = await searchParams;
  const range = parseRange(query.days);
  const projects = await listProjects(actor);
  const project = projects.some((item) => item.id === query.project) ? query.project : undefined;
  const report = await getAnalytics(actor, range, project);
  const { totals } = report;
  const empty = Object.values(totals).every((value) => value === 0);

  const figures = [
    { label: "Model views", value: totals.views, note: `${formatNumber(totals.visitors)} daily visitors` },
    { label: "Configuration changes", value: totals.changes },
    { label: "Conversions", value: totals.conversions, note: totals.views ? `${((totals.conversions / totals.views) * 100).toFixed(1)}% of views` : undefined },
    { label: "Links created", value: totals.shares },
  ];

  return (
    <Page title="Analytics" actions={<AnalyticsFilters range={range} project={project ?? ""} projects={projects.map(({ id, name }) => ({ id, name }))} />}>
      {empty ? (
        <EmptyState
          icon={<ChartNoAxesColumn />}
          title="No activity in this period"
          action={<ButtonLink href={`/w/${workspace.slug}/projects`}>Go to projects</ButtonLink>}
        >
          Publish a project and share its link. Views, the materials people choose and conversions will be counted here. Visits by your own team are left out.
        </EmptyState>
      ) : (
        <div className="grid gap-12">
          <dl className="grid grid-cols-2 gap-x-8 gap-y-6 border-b border-line pb-8 lg:grid-cols-4">
            {figures.map(({ label, value, note }) => (
              <div key={label}>
                <dt className="text-ink-2">{label}</dt>
                <dd className="heading mt-1 text-3xl leading-none">{formatNumber(value)}</dd>
                {note && <dd className="mt-1.5 text-xs text-ink-3">{note}</dd>}
              </div>
            ))}
          </dl>
          <section>
            <h2 className="heading mb-3 text-base">Views by day</h2>
            <ViewsChart days={report.days} />
          </section>
          <div className="grid gap-x-12 gap-y-10 md:grid-cols-3">
            <RankedBars title="Most selected materials" items={report.materials} empty="No material was changed in this period." />
            <RankedBars title="Most popular variants" items={report.variants} empty="No variant was opened in this period." />
            <RankedBars title="Most changed options" items={report.options} empty="No option was changed in this period." />
          </div>
          {!project && report.projects.length > 0 && (
            <section>
              <h2 className="heading mb-2 text-base">Projects</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-120 text-left">
                  <thead className="text-xs text-ink-3">
                    <tr className="border-b border-line [&_th]:py-2 [&_th]:font-normal">
                      <th>Project</th>
                      <th className="text-right">Views</th>
                      <th className="text-right">Changes</th>
                      <th className="text-right">Conversions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.projects.map((row) => (
                      <tr key={row.id} className="border-b border-line [&_td]:py-2.5">
                        <td>
                          <Link href={`/w/${workspace.slug}/analytics?days=${range}&project=${row.id}`} className="font-medium underline-offset-2 hover:underline">
                            {row.name}
                          </Link>
                        </td>
                        <td className="tnum text-right">{formatNumber(row.views)}</td>
                        <td className="tnum text-right">{formatNumber(row.changes)}</td>
                        <td className="tnum text-right">{formatNumber(row.conversions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}
