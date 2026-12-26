import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { currentVisitor } from "@/server/http/visitor";
import { openShareLink, publicVariants } from "@/server/services/share";
import { PasswordGate } from "./gate";
import { PublicViewer } from "./public-viewer";

/** Sends the browser only what it draws: no owner, workspace, description or history. */
export async function SharePage({ token, embed = false }: { token: string; embed?: boolean }) {
  const result = await openShareLink(token, await currentVisitor(token));
  if (result.state === "open") {
    const { link, name, document, unit } = result;
    if (embed && !link.allowEmbed) return <Message title="This product cannot be embedded">Its owner has not enabled embedding for this link.</Message>;
    const variants = await publicVariants(link.projectId);
    return (
      <div className="h-dvh">
        <PublicViewer token={token} embed={embed} name={name} document={document} variants={variants} unit={unit} allowMaterials={link.allowMaterials} allowOptions={link.allowOptions} />
      </div>
    );
  }
  if (result.state === "password" && !embed) {
    return (
      <Message title="This link is protected">
        Enter the password you were given.
        <PasswordGate token={token} />
      </Message>
    );
  }
  if (result.state === "sign-in" && !embed) {
    return (
      <Message title="Sign in to open this link" action={<ButtonLink href={`/login?next=${encodeURIComponent(`/v/${token}`)}`} variant="primary">Sign in</ButtonLink>}>
        It is only available to members of the workspace it belongs to.
      </Message>
    );
  }
  if (result.state === "unpublished") return <Message title="Not published yet">This product will appear here once its owner publishes it.</Message>;
  return <Message title="This link is not available">It may have expired or been withdrawn. Ask whoever sent it for a new one.</Message>;
}

const Message = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <main className="flex min-h-dvh flex-col items-center justify-center bg-surface px-6 py-12 text-center">
    <Logo />
    <h1 className="heading mt-9 text-xl">{title}</h1>
    <div className="mt-2 flex max-w-sm flex-col items-center text-base text-ink-2">{children}</div>
    {action && <div className="mt-6">{action}</div>}
  </main>
);
