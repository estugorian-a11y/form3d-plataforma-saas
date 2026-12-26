import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/ui/copy";
import { Notice } from "@/components/ui/feedback";
import { ApiKeys } from "@/features/settings/api-keys";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";
import { appUrl } from "@/lib/env";
import { can } from "@/lib/permissions";
import { listApiKeys } from "@/server/services/api-keys";

export const metadata: Metadata = { title: "API" };

export default async function ApiPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  const allowed = can(actor.role, "api-keys:manage");
  const { api } = actor.plan.limits;
  return (
    <>
      <SettingsSection title="API keys" description="Each key acts for the whole workspace, not for a person.">
        {!api && (
          <Notice tone="warning" className="mb-4">
            API access is part of the Business plan.
          </Notice>
        )}
        {allowed ? <ApiKeys keys={await listApiKeys(actor)} available={api} /> : <Notice>Only admins can see and create API keys.</Notice>}
      </SettingsSection>
      <SettingsSection
        title="First request"
        description={
          <Link href="/docs/api" className="text-accent underline-offset-2 hover:underline">
            API reference
          </Link>
        }
      >
        <CodeBlock label="Example request" code={`curl ${appUrl("/api/v1/projects")} \\\n  -H "Authorization: Bearer YOUR_API_KEY"`} />
      </SettingsSection>
    </>
  );
}
