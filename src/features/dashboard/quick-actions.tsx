"use client";

import { LayoutTemplate, Plus, Upload, UserPlus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { useWorkspace } from "../shell/app-shell";

export function QuickActions() {
  const { base, can, createProject } = useWorkspace();
  if (!can("project:create")) return null;
  return (
    <>
      {can("members:manage") && (
        <Link href={`${base}/team?invite=1`} className={buttonClass({ variant: "ghost" }, "max-sm:hidden")}>
          <UserPlus />
          Invite
        </Link>
      )}
      <Link href={`${base}/models?upload=1`} className={buttonClass()}>
        <Upload />
        Upload model
      </Link>
      <button type="button" onClick={() => createProject()} className={buttonClass({ variant: "primary" })}>
        <Plus />
        New project
      </button>
    </>
  );
}

export function StartFromTemplate({ templates }: { templates: { id: string; name: string }[] }) {
  const { base, createProject, can } = useWorkspace();
  if (!can("project:create")) return <p className="text-ink-2">Projects created by your team will appear here.</p>;
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-3">
        {templates.map((template) => (
          <button key={template.id} type="button" onClick={() => createProject(template.id)} className="group rounded-lg text-left">
            <span className="block overflow-hidden rounded-lg bg-[#e4e7e8]">
              {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
              <img src={`/templates/${template.id}.webp`} alt="" className="aspect-4/3 w-full object-cover transition-transform duration-300 ease-out-soft group-hover:scale-[1.03]" />
            </span>
            <span className="mt-2.5 block font-semibold">{template.name}</span>
          </button>
        ))}
      </div>
      <Link href={`${base}/templates`} className={buttonClass({ variant: "ghost" }, "mt-5 -ml-3.5")}>
        <LayoutTemplate />
        All templates
      </Link>
    </div>
  );
}
