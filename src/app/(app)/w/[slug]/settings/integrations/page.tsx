import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";
import { env } from "@/lib/env";
import { can } from "@/lib/permissions";
import { assistant } from "@/server/ai";
import { billingConfigured } from "@/server/billing";
import { generationStatus } from "@/server/generation";
import { mailConfigured } from "@/server/mail";
import { storage } from "@/server/storage";

export const metadata: Metadata = { title: "Integrations" };

/** Reports what this deployment is really connected to. Names of variables are only shown to admins; values never are. */
export default async function IntegrationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  const generation = await generationStatus();
  const admin = can(actor.role, "workspace:update");
  const services = [
    { name: "File storage", purpose: "Models, textures and thumbnails.", on: true, detail: storage().name, variables: "STORAGE_DRIVER, S3_*" },
    { name: "AI model", purpose: "Understands free-form requests in the assistant. Without one, built-in rules are used.", on: assistant().usesModel, detail: assistant().usesModel ? `${assistant().name}, ${env().ASSISTANT_MODEL}` : "", variables: "ANTHROPIC_API_KEY" },
    { name: "3D generation", purpose: "Creates models from a text description.", on: generation.configured && !generation.test, detail: generation.name ?? "", test: generation.test, variables: "GENERATION_PROVIDER" },
    { name: "Email", purpose: "Invitations, password resets and notifications.", on: mailConfigured(), detail: "Resend", variables: "RESEND_API_KEY, MAIL_FROM" },
    { name: "Payments", purpose: "Plan changes and invoices.", on: billingConfigured(), detail: "Stripe", variables: "STRIPE_*" },
  ];
  return (
    <SettingsSection title="Connected services" description="Set up by whoever runs this deployment.">
      <ul className="divide-y divide-line border-y border-line">
        {services.map((service) => (
          <li key={service.name} className="flex items-start justify-between gap-6 py-3.5">
            <div>
              <p className="font-medium">{service.name}</p>
              <p className="text-ink-3">{service.purpose}</p>
              {admin && !service.on && (
                <p className="mt-1 text-xs text-ink-3">
                  Needs <code className="rounded bg-sunken px-1 py-0.5">{service.variables}</code>
                </p>
              )}
            </div>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <Badge tone={service.on ? "success" : service.test ? "warning" : "neutral"}>{service.on ? "Connected" : service.test ? "Test mode" : "Not configured"}</Badge>
              {(service.on || service.test) && service.detail && <span className="text-xs text-ink-3">{service.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
