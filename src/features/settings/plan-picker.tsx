"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { runAction } from "@/hooks/use-action";
import { brand, supportHref } from "@/lib/brand";
import { PLAN_IDS, PLANS, type PlanId } from "@/lib/plans";
import type { Result } from "@/lib/result";
import { cn } from "@/utils/cn";
import { useWorkspace } from "../shell/app-shell";
import { openBillingPortal, startCheckout } from "../workspace/actions";

export function PlanPicker({ current, configured, subscribed }: { current: PlanId; configured: boolean; subscribed: boolean }) {
  const { workspace, can } = useWorkspace();
  const [pending, setPending] = useState<string | null>(null);
  const manage = can("billing:manage") && configured;
  const go = async (key: string, request: Promise<Result<{ url: string }>>) => {
    setPending(key);
    const result = await runAction(request);
    if (result) window.location.assign(result.data.url);
    else setPending(null);
  };

  return (
    <div>
      <div className="grid border-y border-line max-sm:divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {PLAN_IDS.map((id) => {
          const plan = PLANS[id];
          const active = id === current;
          return (
            <section key={id} className={cn("flex flex-col px-4 py-5", active && "bg-accent-soft")}>
              <h3 className="flex items-center justify-between font-semibold">
                {plan.name}
                {active && <span className="text-xs font-medium text-accent-ink">Current</span>}
              </h3>
              <p className="heading mt-2 text-2xl">
                {plan.price === null ? "Custom" : `$${plan.price}`}
                {plan.price !== null && plan.price > 0 && <span className="text-xs font-normal text-ink-3"> per month</span>}
              </p>
              <ul className="mt-4 mb-6 grid gap-1.5 text-ink-2">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto">
                {id === "ENTERPRISE" && !active && (
                  <a href={supportHref(`${brand.name} Enterprise for ${workspace.name}`)} className={buttonClass({}, "w-full")}>
                    Contact us
                  </a>
                )}
                {(id === "PRO" || id === "BUSINESS") && !active && (
                  <Button className="w-full" variant="primary" disabled={!manage || pending !== null} pending={pending === id} onClick={() => void go(id, startCheckout({ workspaceId: workspace.id, plan: id }))}>
                    {subscribed ? "Change plan" : `Choose ${plan.name}`}
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {subscribed && manage && (
        <Button className="mt-5" pending={pending === "portal"} onClick={() => void go("portal", openBillingPortal({ workspaceId: workspace.id }))}>
          Manage payment and invoices
        </Button>
      )}
    </div>
  );
}
