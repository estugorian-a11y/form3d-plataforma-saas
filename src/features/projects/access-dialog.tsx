"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox, Segmented } from "@/components/ui/controls";
import { ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Modal } from "@/components/ui/overlay";
import { call, runAction } from "@/hooks/use-action";
import { can, ROLE_INFO } from "@/lib/permissions";
import { getProjectAccess, setProjectAccess } from "./actions";

type Access = Extract<Awaited<ReturnType<typeof getProjectAccess>>, { ok: true }>["data"];

export function AccessDialog({ project, onClose }: { project: { id: string; name: string }; onClose: () => void }) {
  const [access, setAccess] = useState<Access | "failed" | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    void call(getProjectAccess({ projectId: project.id })).then((result) => active && setAccess(result.ok ? result.data : "failed"));
    return () => {
      active = false;
    };
  }, [project.id]);

  const loaded = access && access !== "failed" ? access : null;
  const save = async () => {
    if (!loaded) return;
    setPending(true);
    const result = await runAction(setProjectAccess({ projectId: project.id, visibility: loaded.visibility, memberIds: loaded.memberIds }), "Access updated");
    setPending(false);
    if (result) onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Access to ${project.name}`}
      description="Who in your workspace can open this project."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" pending={pending} disabled={!loaded} onClick={save}>
            Save access
          </Button>
        </>
      }
    >
      {access === "failed" ? (
        <ErrorState title="Unable to load access." className="py-6" />
      ) : !loaded ? (
        <Skeleton className="h-32" />
      ) : (
        <div className="grid gap-4">
          <Segmented
            label="Who can open this project"
            value={loaded.visibility}
            onChange={(visibility) => setAccess({ ...loaded, visibility })}
            options={[
              { value: "WORKSPACE", label: "Everyone in the workspace" },
              { value: "RESTRICTED", label: "Chosen people" },
            ]}
          />
          {loaded.visibility === "RESTRICTED" && !loaded.restrictedAvailable && <Notice tone="warning">Restricted projects are part of the Business plan.</Notice>}
          {loaded.visibility === "RESTRICTED" && (
            <ul className="divide-y divide-line">
              {loaded.people.map((person) => {
                const always = can(person.role, "project:read-all") || person.userId === loaded.ownerId;
                const checked = always || loaded.memberIds.includes(person.userId);
                return (
                  <li key={person.userId}>
                    <label className="flex items-center gap-3 py-2.5">
                      <Avatar name={person.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{person.name}</span>
                        <span className="block text-xs text-ink-3">{person.userId === loaded.ownerId ? "Project owner" : ROLE_INFO[person.role].label}</span>
                      </span>
                      {always && <span className="text-xs text-ink-3">Always has access</span>}
                      <Checkbox
                        checked={checked}
                        disabled={always}
                        aria-label={`Give ${person.name} access`}
                        onCheckedChange={(next) =>
                          setAccess({ ...loaded, memberIds: next === true ? [...loaded.memberIds, person.userId] : loaded.memberIds.filter((id) => id !== person.userId) })
                        }
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
