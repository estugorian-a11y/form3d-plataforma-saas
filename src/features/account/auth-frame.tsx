import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

/** Form on the left, a product rendered by the app itself on the right. */
export function AuthFrame({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(26rem,5fr)_7fr]">
      <main className="flex flex-col px-6 py-7 sm:px-10">
        <Link href="/" className="self-start rounded-md">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-88 flex-1 flex-col justify-center py-12">
          <h1 className="heading text-[1.75rem] leading-tight">{title}</h1>
          {description && <p className="mt-2 text-base text-ink-2">{description}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-ink-2">{footer}</div>}
        </div>
      </main>
      <aside aria-hidden className="relative hidden overflow-hidden bg-[#e4e7e8] lg:block">
        <Image src="/templates/lamp-wide.webp" alt="" fill priority sizes="60vw" className="object-cover" />
      </aside>
    </div>
  );
}
