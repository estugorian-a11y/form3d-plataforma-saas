"use client";

import { ChevronsUpDown, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition } from "react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/button";
import { Kbd, Menu, MenuItem, MenuLabel, MenuSeparator, Tooltip } from "@/components/ui/overlay";
import type { WorkspaceSummary } from "@/server/services/workspaces";
import { cn } from "@/utils/cn";
import { signOutAction } from "../account/actions";
import { activePath, NAV } from "./nav";
import { useModKey } from "@/hooks/use-mod-key";

export interface SidebarProps {
  workspace: { name: string; slug: string };
  workspaces: WorkspaceSummary[];
  user: { name: string; email: string };
  collapsed: boolean;
  onToggle?: () => void;
  onSearch: () => void;
  onNavigate?: () => void;
}

export function Sidebar({ workspace, workspaces, user, collapsed, onToggle, onSearch, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const base = `/w/${workspace.slug}`;
  const active = activePath(pathname, base);
  const mod = useModKey();

  const wrap = (label: string, node: React.ReactNode) =>
    collapsed ? (
      <Tooltip label={label} side="right">
        {node}
      </Tooltip>
    ) : (
      node
    );

  return (
    <nav aria-label="Workspace" className="flex h-full flex-col">
      <div className={cn("flex h-14 items-center", collapsed ? "justify-center" : "justify-between pr-2 pl-4")}>
        {!collapsed && (
          <Link href={base} onClick={onNavigate} className="rounded-md">
            <Logo />
          </Link>
        )}
        {onToggle && (
          <Tooltip label={collapsed ? "Expand sidebar" : "Collapse sidebar"} side="right">
            <IconButton label={collapsed ? "Expand sidebar" : "Collapse sidebar"} size="icon-sm" onClick={onToggle}>
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </IconButton>
          </Tooltip>
        )}
      </div>

      <div className="px-2">
        <Menu
          align="start"
          className="w-60"
          trigger={
            <button
              type="button"
              aria-label={`Workspace ${workspace.name}. Switch workspace`}
              className={cn("flex h-9 w-full items-center gap-2 rounded-md text-left transition-colors hover:bg-sunken data-[state=open]:bg-sunken", collapsed ? "justify-center" : "px-2")}
            >
              <span aria-hidden className="grid size-5.5 shrink-0 place-items-center rounded bg-ink text-2xs font-bold text-surface">
                {workspace.name.charAt(0).toUpperCase()}
              </span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate font-semibold">{workspace.name}</span>
                  <ChevronsUpDown className="size-3.5 text-ink-3" />
                </>
              )}
            </button>
          }
        >
          <MenuLabel>Workspaces</MenuLabel>
          {workspaces.map((item) => (
            <MenuItem key={item.id} asChild checked={item.slug === workspace.slug}>
              <Link href={`/w/${item.slug}`} onClick={onNavigate}>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="text-xs text-ink-3">{item.plan}</span>
              </Link>
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem asChild>
            <Link href="/onboarding">
              <Plus />
              New workspace
            </Link>
          </MenuItem>
        </Menu>

        {wrap(
          "Search",
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search"
            className={cn("mt-1 flex h-8 w-full items-center gap-2.5 rounded-md text-ink-2 transition-colors hover:bg-sunken hover:text-ink", collapsed ? "justify-center" : "px-2.5")}
          >
            <Search className="size-4 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Search</span>
                <Kbd>{mod}K</Kbd>
              </>
            )}
          </button>,
        )}
      </div>

      <div className="scroll-thin mt-2 flex-1 overflow-y-auto px-2 pb-4">
        {NAV.map((group, i) => (
          <div key={group.label ?? i} className={cn(i > 0 && "mt-4")}>
            {group.label && (collapsed ? <hr className="mx-2 mb-3 border-line" /> : <p className="px-2.5 pb-1 text-xs text-ink-3">{group.label}</p>)}
            <ul className="grid gap-px">
              {group.items.map(({ label, path, icon: Icon }) => {
                const current = active === path;
                return (
                  <li key={path}>
                    {wrap(
                      label,
                      <Link
                        href={base + path}
                        onClick={onNavigate}
                        aria-current={current ? "page" : undefined}
                        aria-label={collapsed ? label : undefined}
                        className={cn(
                          "flex h-8 items-center gap-2.5 rounded-md font-medium transition-colors",
                          collapsed ? "justify-center" : "px-2.5",
                          current ? "bg-accent-soft text-accent-ink" : "text-ink-2 hover:bg-sunken hover:text-ink",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        {!collapsed && label}
                      </Link>,
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-line p-2">
        <Menu
          align="start"
          side="top"
          className="w-60"
          trigger={
            <button
              type="button"
              aria-label="Your account"
              className={cn("flex w-full items-center gap-2.5 rounded-md py-1.5 text-left transition-colors hover:bg-sunken data-[state=open]:bg-sunken", collapsed ? "justify-center" : "px-2")}
            >
              <Avatar name={user.name} />
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{user.name}</span>
                  <span className="block truncate text-xs text-ink-3">{user.email}</span>
                </span>
              )}
            </button>
          }
        >
          <MenuItem asChild>
            <Link href={`${base}/settings`} onClick={onNavigate}>
              <UserRound />
              Profile and preferences
            </Link>
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<LogOut />} onSelect={() => startTransition(() => signOutAction())}>
            Sign out
          </MenuItem>
        </Menu>
      </div>
    </nav>
  );
}
