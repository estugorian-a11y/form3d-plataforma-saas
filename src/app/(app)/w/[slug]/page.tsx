import type { Metadata } from "next";
import Link from "next/link";
import { Meter } from "@/components/ui/feedback";
import { VerifyEmailNotice } from "@/features/account/verify-email-notice";
import { ActivityFeed } from "@/features/dashboard/activity-feed";
import { Greeting } from "@/features/dashboard/greeting";
import { QuickActions, StartFromTemplate } from "@/features/dashboard/quick-actions";
import { ProjectCard } from "@/features/projects/project-card";
import { TEMPLATE_CARDS } from "@/features/projects/template-cards";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { FOCUS_TEMPLATE, type FocusArea } from "@/lib/focus";
import { mailConfigured } from "@/server/mail";
import { listActivity } from "@/server/services/activity";
import { storageUsed } from "@/server/services/assets";
import { listMembers } from "@/server/services/members";
import { listProjects, projectCount } from "@/server/services/projects";
import { formatBytes, formatNumber } from "@/utils/format";

export const metadata: Metadata = { title: "Home" };

const allowance = (limit: number, format: (value: number) => string = formatNumber) => (limit === Infinity ? "" : ` of ${format(limit)}`);

export default async function HomePage({ params }: { params: Promise<{ slug: string }> }) {
  const { user, actor, workspace } = await loadWorkspace((await params).slug);
  const [projects, activity, storage, members, total] = await Promise.all([
    listProjects(actor, { take: 6 }),
    listActivity(actor, { take: 40 }),
    storageUsed(actor.workspaceId),
    listMembers(actor),
    projectCount(actor.workspaceId),
  ]);
  const { limits, name: planName } = actor.plan;
  const preferred = workspace.focus.map((area) => FOCUS_TEMPLATE[area as FocusArea]).filter(Boolean);
  const suggestions = [...new Set([...preferred, "sofa", "speaker", "watch"])].slice(0, 3).flatMap((id) => TEMPLATE_CARDS.filter((t) => t.id === id));

  return (
    <Page title={<Greeting name={user.name.split(" ")[0]!} />} actions={<QuickActions />}>
      {!user.emailVerified && mailConfigured() && <VerifyEmailNotice email={user.email} />}
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-labelledby="recent">
          {projects.length ? (
            <>
              <div className="mb-4 flex items-baseline justify-between">
                <h2 id="recent" className="heading text-base">
                  Recent projects
                </h2>
                {total > projects.length && (
                  <Link href={`/w/${workspace.slug}/projects`} className="text-ink-2 underline-offset-2 hover:text-ink hover:underline">
                    View all
                  </Link>
                )}
              </div>
              <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                {projects.map((project, i) => (
                  <ProjectCard key={project.id} project={project} eager={i < 3} />
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 id="recent" className="heading text-lg">
                Create your first project
              </h2>
              <p className="mt-1 mb-5 max-w-lg text-ink-2">Start from a configurable product and make it yours, or upload a model you already have.</p>
              <StartFromTemplate templates={suggestions} />
            </>
          )}
        </section>
        <div className="grid content-start gap-10">
          <ActivityFeed items={activity} userId={user.id} />
          <section aria-labelledby="usage">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="usage" className="heading text-base">
                Usage
              </h2>
              <Link href={`/w/${workspace.slug}/settings/billing`} className="text-xs text-ink-3 underline-offset-2 hover:text-ink hover:underline">
                {planName} plan
              </Link>
            </div>
            <div className="grid gap-4">
              <Meter label="Projects" value={total} max={limits.projects} display={`${formatNumber(total)}${allowance(limits.projects)}`} />
              <Meter label="Storage" value={storage} max={limits.storage} display={`${formatBytes(storage)}${allowance(limits.storage, formatBytes)}`} />
              <Meter label="Members" value={members.length} max={limits.members} display={`${members.length}${allowance(limits.members)}`} />
            </div>
          </section>
        </div>
      </div>
    </Page>
  );
}
