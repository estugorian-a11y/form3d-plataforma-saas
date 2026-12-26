import "server-only";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "@/db/client";
import { appUrl, env } from "@/lib/env";
import type { PlanId } from "@/lib/plans";
import { AppError } from "@/lib/result";
import { assertCan, type Actor } from "../authz";

type PaidPlan = Extract<PlanId, "PRO" | "BUSINESS">;
let client: Stripe | null = null;

export const billingConfigured = () => Boolean(env().STRIPE_SECRET_KEY && env().STRIPE_WEBHOOK_SECRET && env().STRIPE_PRICE_PRO && env().STRIPE_PRICE_BUSINESS);

function stripe(): Stripe {
  if (!billingConfigured()) throw new AppError("UNAVAILABLE", "Payments are not connected to this deployment.");
  return (client ??= new Stripe(env().STRIPE_SECRET_KEY!));
}

const priceFor = (plan: PaidPlan) => (plan === "PRO" ? env().STRIPE_PRICE_PRO! : env().STRIPE_PRICE_BUSINESS!);
export const planForPrice = (price: string | undefined): PaidPlan | null =>
  price && price === env().STRIPE_PRICE_PRO ? "PRO" : price && price === env().STRIPE_PRICE_BUSINESS ? "BUSINESS" : null;

export const checkoutSchema = z.object({ plan: z.enum(["PRO", "BUSINESS"]) });

const billingUrl = async (workspaceId: string) => {
  const { slug } = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { slug: true } });
  return appUrl(`/w/${slug}/settings/billing`);
};

/** Sends the workspace to Stripe Checkout, or to the portal when it already has a subscription to change. */
export async function startCheckout(actor: Actor, plan: PaidPlan, email: string): Promise<{ url: string }> {
  assertCan(actor, "billing:manage");
  const subscription = await db.subscription.findUnique({ where: { workspaceId: actor.workspaceId } });
  if (subscription?.stripeSubscriptionId && subscription.status !== "canceled") return openPortal(actor);
  const url = await billingUrl(actor.workspaceId);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: priceFor(plan), quantity: 1 }],
    success_url: `${url}?checkout=success`,
    cancel_url: url,
    client_reference_id: actor.workspaceId,
    subscription_data: { metadata: { workspaceId: actor.workspaceId } },
    ...(subscription?.stripeCustomerId ? { customer: subscription.stripeCustomerId } : { customer_email: email }),
  });
  if (!session.url) throw new AppError("UNAVAILABLE", "The payment page could not be opened. Try again in a moment.");
  return { url: session.url };
}

export async function openPortal(actor: Actor): Promise<{ url: string }> {
  assertCan(actor, "billing:manage");
  const subscription = await db.subscription.findUnique({ where: { workspaceId: actor.workspaceId } });
  if (!subscription?.stripeCustomerId) throw new AppError("NOT_FOUND", "This workspace has no payment details yet.");
  const session = await stripe().billingPortal.sessions.create({ customer: subscription.stripeCustomerId, return_url: await billingUrl(actor.workspaceId) });
  return { url: session.url };
}

export function readWebhook(payload: string, signature: string | null): Stripe.Event {
  try {
    return stripe().webhooks.constructEvent(payload, signature ?? "", env().STRIPE_WEBHOOK_SECRET!);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("VALIDATION", "The webhook signature is not valid.");
  }
}

/** Stripe is the source of truth: a plan only changes here, never from the browser. Safe to receive twice. */
export async function applyWebhook(event: Stripe.Event): Promise<void> {
  if (!["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) return;
  const received = event.data.object as Stripe.Subscription;
  // Events can arrive out of order, so read the current state instead of trusting this one.
  const subscription = event.type === "customer.subscription.deleted" ? received : await stripe().subscriptions.retrieve(received.id);
  await storeSubscription(subscription);
}

export async function storeSubscription(subscription: Stripe.Subscription): Promise<void> {
  const workspaceId = subscription.metadata.workspaceId;
  if (!workspaceId || !(await db.workspace.count({ where: { id: workspaceId } }))) return;
  const item = subscription.items.data[0];
  const plan = planForPrice(item?.price.id);
  if (!plan) {
    console.error(`Stripe subscription ${subscription.id} uses a price that is not mapped to a plan`);
    return;
  }
  const ended = subscription.status === "canceled" || subscription.status === "incomplete_expired";
  const data = {
    plan: ended ? ("FREE" as const) : plan,
    status: ended ? "active" : subscription.status,
    stripeCustomerId: typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id,
    stripeSubscriptionId: ended ? null : subscription.id,
    currentPeriodEnd: item && !ended ? new Date(item.current_period_end * 1000) : null,
    cancelAtPeriodEnd: ended ? false : subscription.cancel_at_period_end,
  };
  await db.subscription.upsert({ where: { workspaceId }, create: { workspaceId, ...data }, update: data });
}
