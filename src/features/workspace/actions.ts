"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorize } from "@/server/authz";
import { userAction } from "@/server/http/action";
import * as apiKeys from "@/server/services/api-keys";
import * as members from "@/server/services/members";
import * as workspaces from "@/server/services/workspaces";
import * as billing from "@/server/billing";

const inWorkspace = z.object({ workspaceId: z.string() });
const refresh = () => revalidatePath("/w/[slug]", "layout");

export const createWorkspace = userAction(workspaces.createWorkspaceSchema, async (input, user) => {
  const { slug } = await workspaces.createWorkspace(user, input);
  return { slug };
});

export const updateWorkspace = userAction(inWorkspace.extend(workspaces.updateWorkspaceSchema.shape), async ({ workspaceId, ...input }, user) => {
  await workspaces.updateWorkspace(await authorize(user.id, workspaceId, "workspace:update"), input);
  refresh();
});

export const deleteWorkspace = userAction(inWorkspace.extend({ confirmation: z.string() }), async ({ workspaceId, confirmation }, user) => {
  await workspaces.deleteWorkspace(await authorize(user.id, workspaceId, "workspace:delete"), confirmation);
  redirect("/start");
});

export const inviteMember = userAction(inWorkspace.extend(members.inviteSchema.shape), async ({ workspaceId, ...input }, user) => {
  const result = await members.inviteMember(await authorize(user.id, workspaceId, "members:manage"), input);
  refresh();
  return result;
});

export const revokeInvitation = userAction(inWorkspace.extend({ id: z.string() }), async ({ workspaceId, id }, user) => {
  await members.revokeInvitation(await authorize(user.id, workspaceId, "members:manage"), id);
  refresh();
});

export const acceptInvitation = userAction(z.object({ token: z.string().max(100) }), async ({ token }, user) => {
  const { slug } = await members.acceptInvitation(user, token);
  redirect(`/w/${slug}`);
});

export const changeRole = userAction(inWorkspace.extend(members.changeRoleSchema.shape), async ({ workspaceId, ...input }, user) => {
  await members.changeRole(await authorize(user.id, workspaceId, "members:manage"), input);
  refresh();
});

export const removeMember = userAction(inWorkspace.extend({ memberId: z.string() }), async ({ workspaceId, memberId }, user) => {
  await members.removeMember(await authorize(user.id, workspaceId, "members:manage"), memberId);
  refresh();
});

export const transferOwnership = userAction(inWorkspace.extend({ memberId: z.string() }), async ({ workspaceId, memberId }, user) => {
  await members.transferOwnership(await authorize(user.id, workspaceId, "workspace:delete"), memberId);
  refresh();
});

export const leaveWorkspace = userAction(inWorkspace, async ({ workspaceId }, user) => {
  await members.leaveWorkspace(await authorize(user.id, workspaceId, "project:read"));
  redirect("/start");
});

export const createApiKey = userAction(inWorkspace.extend(apiKeys.createApiKeySchema.shape), async ({ workspaceId, ...input }, user) => {
  const result = await apiKeys.createApiKey(await authorize(user.id, workspaceId, "api-keys:manage"), input);
  refresh();
  return result;
});

export const revokeApiKey = userAction(inWorkspace.extend({ id: z.string() }), async ({ workspaceId, id }, user) => {
  await apiKeys.revokeApiKey(await authorize(user.id, workspaceId, "api-keys:manage"), id);
  refresh();
});

export const startCheckout = userAction(inWorkspace.extend(billing.checkoutSchema.shape), async ({ workspaceId, plan }, user) =>
  billing.startCheckout(await authorize(user.id, workspaceId, "billing:manage"), plan, user.email),
);

export const openBillingPortal = userAction(inWorkspace, async ({ workspaceId }, user) =>
  billing.openPortal(await authorize(user.id, workspaceId, "billing:manage")),
);
