import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="heading mt-10 text-2xl">Nothing here</h1>
      <p className="mt-2 max-w-sm text-base text-ink-2">This does not exist, or you do not have access to it. If someone sent you here, ask them to check your role.</p>
      <ButtonLink href="/start" variant="primary" className="mt-6">
        Go to your workspace
      </ButtonLink>
    </main>
  );
}
