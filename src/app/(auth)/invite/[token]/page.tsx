import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { AuthFrame } from "@/features/account/auth-frame";
import { signOutAction } from "@/features/account/actions";
import { AcceptInvitation } from "@/features/workspace/accept-invitation";
import { Button } from "@/components/ui/button";
import { ROLE_INFO } from "@/lib/permissions";
import { getSessionUser } from "@/server/auth/session";
import { findInvitation } from "@/server/services/members";

export const metadata: Metadata = { title: "Invitation", referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invitation, user] = await Promise.all([findInvitation(token), getSessionUser()]);
  if (!invitation) {
    return (
      <AuthFrame title="This invitation is no longer valid" description="It expired, was withdrawn or was already accepted. Ask a workspace admin for a new one.">
        <ButtonLink href="/start">Go to your workspaces</ButtonLink>
      </AuthFrame>
    );
  }
  const inviter = invitation.invitedBy?.name ?? invitation.invitedBy?.email;
  const role = ROLE_INFO[invitation.role];
  const next = encodeURIComponent(`/invite/${token}`);
  const email = encodeURIComponent(invitation.email);
  return (
    <AuthFrame title={`Join ${invitation.workspace.name}`} description={`${inviter ? `${inviter} invited you` : "You were invited"} as ${role.label.toLowerCase()}. ${role.description}`}>
      {!user ? (
        <div className="grid gap-2.5">
          <p className="mb-2 text-sm text-ink-2">
            Continue with <span className="font-medium text-ink">{invitation.email}</span> to accept.
          </p>
          <ButtonLink href={`/signup?next=${next}&email=${email}`} variant="primary" size="lg" className="text-sm">
            Create an account
          </ButtonLink>
          <ButtonLink href={`/login?next=${next}&email=${email}`} size="lg" className="text-sm">
            I already have one
          </ButtonLink>
        </div>
      ) : user.email === invitation.email ? (
        <AcceptInvitation token={token} />
      ) : (
        <div className="grid justify-items-start gap-4">
          <p className="text-base text-ink-2">
            You are signed in as {user.email}, but this invitation was sent to {invitation.email}.
          </p>
          <form action={signOutAction}>
            <Button type="submit">Sign out to switch accounts</Button>
          </form>
        </div>
      )}
    </AuthFrame>
  );
}
