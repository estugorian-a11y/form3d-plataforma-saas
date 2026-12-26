"use client";

import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { FolderClosed, LayoutTemplate, Plus, Search, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { NAV } from "./nav";

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  base: string;
  projects: { id: string; name: string }[];
  canCreate: boolean;
  canInvite: boolean;
  onCreateProject: () => void;
}

const groupClass = "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3";

export function CommandMenu({ open, onOpenChange, base, projects, canCreate, canInvite, onCreateProject }: CommandMenuProps) {
  const router = useRouter();
  const run = (task: () => void) => () => {
    onOpenChange(false);
    task();
  };
  const go = (path: string) => run(() => router.push(path));

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(12_18_20/0.42)] data-[state=open]:animate-fade-in" />
        <Dialog.Content aria-describedby={undefined} className="fixed top-[14vh] left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl bg-surface shadow-modal data-[state=open]:animate-fade-in">
          <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
          <Command loop>
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
              <Command.Input placeholder="Search projects or go to a page" className="h-12 w-full bg-transparent text-base outline-none placeholder:text-ink-3" />
            </div>
            <Command.List className="scroll-thin max-h-[min(24rem,55vh)] overflow-y-auto px-1.5 pb-2">
              <Command.Empty className="px-3 py-10 text-center text-sm text-ink-2">Nothing matches this search.</Command.Empty>
              {(canCreate || canInvite) && (
                <Command.Group heading="Actions" className={groupClass}>
                  {canCreate && (
                    <Item icon={<Plus />} onSelect={run(onCreateProject)}>
                      Create project
                    </Item>
                  )}
                  {canCreate && (
                    <Item icon={<LayoutTemplate />} onSelect={go(`${base}/templates`)}>
                      Browse templates
                    </Item>
                  )}
                  {canInvite && (
                    <Item icon={<UserPlus />} onSelect={go(`${base}/team?invite=1`)}>
                      Invite a member
                    </Item>
                  )}
                </Command.Group>
              )}
              {projects.length > 0 && (
                <Command.Group heading="Projects" className={groupClass}>
                  {projects.map((project) => (
                    <Item key={project.id} value={`${project.name} ${project.id}`} icon={<FolderClosed />} onSelect={go(`/editor/${project.id}`)}>
                      {project.name}
                    </Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Go to" className={groupClass}>
                {NAV.flatMap((group) => group.items).map(({ label, path, icon: Icon }) => (
                  <Item key={path} value={`go ${label}`} icon={<Icon />} onSelect={go(base + path)}>
                    {label}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const Item = ({ icon, children, onSelect, value }: { icon: ReactNode; children: ReactNode; onSelect: () => void; value?: string }) => (
  <Command.Item
    value={value}
    onSelect={onSelect}
    className="flex h-9 cursor-default items-center gap-2.5 rounded-md px-2.5 text-sm data-[selected=true]:bg-sunken [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-3"
  >
    {icon}
    <span className="truncate">{children}</span>
  </Command.Item>
);
