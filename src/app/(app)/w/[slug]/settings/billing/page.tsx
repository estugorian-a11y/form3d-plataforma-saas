import type { Metadata } from "next";
import { Meter, Notice } from "@/components/ui/feedback";
import { PlanPicker } from "@/features/settings/plan-picker";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";
import { can } from "@/lib/permissions";
import { billingConfigured } from "@/server/billing";
import { storageUsed } from "@/server/services/assets";
import { listMembers } from "@/server/services/members";
import { projectCount } from "@/server/services/projects";
import { formatBytes, formatDate, formatNumber } from "@/utils/format";

export const metadata: Metadata = { title: "Billing" };

const limit = (value: number, format: (value: number) => string = formatNumber) => (value === Infinity ? "unlimited" : format(value));

export default async function BillingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ checkout?: string }> }) {
  const { actor, workspace } = await loadWorkspace((await params).slug);
  const [projects, storage, members] = await Promise.all([projectCount(actor.workspaceId), storageUsed(actor.workspaceId), listMembers(actor)]);
  const { limits, name } = actor.plan;
  const subscription = workspace.subscription;
  const configured = billingConfigured();
  return (
    <>
      <div className="mb-8 grid gap-3">
        {(await searchParams).checkout === "success" && <Notice tone="success">Payment received. Your plan updates here within a minute.</Notice>}
        {subscription?.status === "past_due" && (
          <Notice tone="danger" title="The last payment failed">
            Update your payment method to keep your plan.
          </Notice>
        )}
        {!configured && (
          <Notice title="Payments are not connected">Plans can be compared here, but not changed until this deployment is connected to Stripe.</Notice>
        )}
        {configured && !can(actor.role, "billing:manage") && <Notice>Only admins can change the plan.</Notice>}
      </div>
      <SettingsSection
        title={`${name} plan`}
        description={
          subscription?.currentPeriodEnd
            ? `${subscription.cancelAtPeriodEnd ? "Ends" : "Renews"} on ${formatDate(subscription.currentPeriodEnd)}.`
            : "What this workspace uses today."
        }
      >
        <div className="grid max-w-md gap-4">
          <Meter label="Active projects" value={projects} max={limits.projects} display={`${formatNumber(projects)} of ${limit(limits.projects)}`} />
          <Meter label="Storage" value={storage} max={limits.storage} display={`${formatBytes(storage)} of ${limit(limits.storage, formatBytes)}`} />
          <Meter label="Members" value={members.length} max={limits.members} display={`${members.length} of ${limit(limits.members)}`} />
        </div>
      </SettingsSection>
      <section className="pt-8">
        <h2 className="mb-4 font-semibold">Plans</h2>
        <PlanPicker current={actor.plan.id} configured={configured} subscribed={Boolean(subscription?.stripeSubscriptionId)} />
      </section>
    </>
  );
}
