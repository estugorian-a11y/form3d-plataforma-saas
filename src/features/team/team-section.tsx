import { mailConfigured } from "@/server/mail";
import type { Actor } from "@/server/authz";
import { listInvitations, listMembers } from "@/server/services/members";
import { TeamManager } from "./team-manager";

/** Shown under Team and under Settings, because people look for it in both places. */
export async function TeamSection({ actor, inviting = false }: { actor: Actor; inviting?: boolean }) {
  const [members, invitations] = await Promise.all([listMembers(actor), listInvitations(actor)]);
  return <TeamManager members={members} invitations={invitations} seats={actor.plan.limits.members} mailReady={mailConfigured()} inviting={inviting} />;
}
