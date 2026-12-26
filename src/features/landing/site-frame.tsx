import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

const NAV = [
  { label: "Demo", href: "/#demo" },
  { label: "Use cases", href: "/#use-cases" },
  { label: "Pricing", href: "/#pricing" },
  { label: "API", href: "/docs/api" },
  { label: "Security", href: "/security" },
];

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <div className="mx-auto flex h-18 max-w-340 items-center gap-8 px-5 sm:px-8">
        <Link href="/" className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex gap-6">
            {NAV.map(({ label, href }) => (
              <li key={href}>
                <Link href={href} className="rounded font-medium text-ink-2 transition-colors hover:text-ink">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <ButtonLink href="/login" variant="ghost">
            Sign in
          </ButtonLink>
          <ButtonLink href="/signup" variant="inverse">
            Start free
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}

const FOOTER = [
  { title: "Product", links: [{ label: "Demo", href: "/#demo" }, { label: "Components", href: "/#components" }, { label: "Analytics", href: "/#analytics" }, { label: "Pricing", href: "/#pricing" }] },
  { title: "Developers", links: [{ label: "API reference", href: "/docs/api" }, { label: "Embedding", href: "/docs/api#embedding" }] },
  { title: "Trust", links: [{ label: "Security", href: "/security" }, { label: "Privacy", href: "/privacy" }] },
  { title: "Account", links: [{ label: "Sign in", href: "/login" }, { label: "Create an account", href: "/signup" }, { label: "Help", href: "/help" }] },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-340 gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-3 max-w-56 text-ink-3">3D configurators for companies that make physical products.</p>
        </div>
        {FOOTER.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2 className="mb-3 font-semibold">{title}</h2>
            <ul className="grid gap-2">
              {links.map(({ label, href }) => (
                <li key={label}>
                  <Link href={href} className="rounded text-ink-2 transition-colors hover:text-ink">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}

/** Plain pages: help, security, privacy and reference. */
export function ArticlePage({ title, intro, children, aside }: { title: string; intro?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="bg-surface">
        <div className="mx-auto max-w-340 px-5 pt-32 pb-24 sm:px-8">
          <h1 className="display max-w-2xl text-4xl sm:text-5xl">{title}</h1>
          {intro && <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">{intro}</p>}
          <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="max-w-3xl min-w-0">{children}</div>
            {aside && <div className="order-first lg:order-none">{aside}</div>}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

