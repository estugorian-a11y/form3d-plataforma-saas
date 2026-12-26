"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/utils/cn";
import { useWorkspace } from "../shell/app-shell";

const TABS = [
  { label: "Profile", path: "" },
  { label: "Workspace", path: "/workspace" },
  { label: "Members", path: "/members" },
  { label: "Security", path: "/security" },
  { label: "Notifications", path: "/notifications" },
  { label: "Integrations", path: "/integrations" },
  { label: "Billing", path: "/billing" },
  { label: "API", path: "/api" },
];

export function SettingsNav() {
  const { base } = useWorkspace();
  const pathname = usePathname();
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => current.current?.scrollIntoView({ inline: "center", block: "nearest" }), [pathname]);
  return (
    <nav aria-label="Settings" className="scroll-thin -mx-5 mb-9 overflow-x-auto border-b border-line px-5 sm:mx-0 sm:px-0">
      <ul className="flex gap-5">
        {TABS.map(({ label, path }) => {
          const href = `${base}/settings${path}`;
          const active = pathname === href;
          return (
            <li key={path}>
              <Link
                ref={active ? current : undefined}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("-mb-px block border-b-2 py-2.5 font-medium whitespace-nowrap transition-colors", active ? "border-accent text-ink" : "border-transparent text-ink-3 hover:text-ink")}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
