"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { IconButton } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/overlay";
import { can, type Permission, type Role } from "@/lib/permissions";
import type { PlanId } from "@/lib/plans";
import type { WorkspaceSummary } from "@/server/services/workspaces";
import { cn } from "@/utils/cn";
import { CreateProjectDialog } from "../projects/create-project-dialog";
import { CommandMenu } from "./command-menu";
import { Sidebar } from "./sidebar";

export interface WorkspaceContextValue {
  workspace: { id: string; name: string; slug: string };
  base: string;
  userId: string;
  role: Role;
  plan: PlanId;
  /** Hides what the server would refuse. The server decides either way. */
  can: (permission: Permission) => boolean;
  createProject: (templateId?: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const value = use(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside AppShell");
  return value;
}

interface AppShellProps {
  workspace: { id: string; name: string; slug: string };
  workspaces: WorkspaceSummary[];
  user: { id: string; name: string; email: string };
  role: Role;
  plan: PlanId;
  projects: { id: string; name: string }[];
  initialCollapsed: boolean;
  children: ReactNode;
}

export function AppShell({ workspace, workspaces, user, role, plan, projects, initialCollapsed, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [command, setCommand] = useState(false);
  const [creating, setCreating] = useState<{ templateId?: string } | null>(null);

  const context = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      base: `/w/${workspace.slug}`,
      userId: user.id,
      role,
      plan,
      can: (permission) => can(role, permission),
      createProject: (templateId) => setCreating({ templateId }),
    }),
    [workspace, user.id, role, plan],
  );

  useEffect(() => {
    // Remembered so the next sign-in opens the same workspace.
    document.cookie = `workspace=${workspace.slug}; path=/; max-age=31536000; samesite=lax`;
  }, [workspace.slug]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommand((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggle = () => {
    document.cookie = `sidebar=${collapsed ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
    setCollapsed(!collapsed);
  };
  const shared = { workspace, workspaces, user, onSearch: () => setCommand(true) };

  return (
    <TooltipProvider>
      <WorkspaceContext value={context}>
        <a href="#main" className="sr-only z-50 rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <div className="flex min-h-dvh">
          <aside className={cn("sticky top-0 hidden h-dvh shrink-0 border-r border-line transition-[width] duration-200 ease-out-soft md:block", collapsed ? "w-14" : "w-58")}>
            <Sidebar {...shared} collapsed={collapsed} onToggle={toggle} />
          </aside>
          <div className="flex min-w-0 flex-1 flex-col bg-surface">
            <header className="flex h-13 items-center gap-2 border-b border-line px-3 md:hidden">
              <Dialog.Root open={drawer} onOpenChange={setDrawer}>
                <Dialog.Trigger asChild>
                  <IconButton label="Open menu">
                    <MenuIcon />
                  </IconButton>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-40 bg-[rgb(12_18_20/0.42)] data-[state=open]:animate-fade-in" />
                  <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-72 bg-canvas shadow-modal data-[state=open]:animate-fade-in">
                    <Dialog.Title className="sr-only">Menu</Dialog.Title>
                    <Dialog.Close asChild>
                      <IconButton label="Close menu" className="absolute top-3 right-2 z-10">
                        <X />
                      </IconButton>
                    </Dialog.Close>
                    <Sidebar {...shared} collapsed={false} onNavigate={() => setDrawer(false)} />
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
              <Logo />
            </header>
            <main id="main" className="flex-1">
              {children}
            </main>
          </div>
        </div>
        <CommandMenu
          open={command}
          onOpenChange={setCommand}
          base={context.base}
          projects={projects}
          canCreate={context.can("project:create")}
          canInvite={context.can("members:manage")}
          onCreateProject={() => setCreating({})}
        />
        {creating && <CreateProjectDialog workspaceId={workspace.id} initialTemplate={creating.templateId} onClose={() => setCreating(null)} />}
      </WorkspaceContext>
    </TooltipProvider>
  );
}
