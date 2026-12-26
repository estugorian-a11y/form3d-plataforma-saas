"use client";

import { Kbd, Modal } from "@/components/ui/overlay";
import { useModKey } from "@/hooks/use-mod-key";
import { SHORTCUTS } from "./shortcuts";

export function ShortcutList() {
  const mod = useModKey().trim();
  const symbol = (key: string) => (key === "mod" ? mod : key === "shift" ? (mod === "⌘" ? "⇧" : "Shift") : key);
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {SHORTCUTS.map(({ group, items }) => (
        <section key={group}>
          <h3 className="mb-2 font-semibold">{group}</h3>
          <dl className="grid gap-1.5">
            {items.map(({ keys, label }) => (
              <div key={label} className="flex items-center justify-between gap-4">
                <dt className="text-ink-2">{label}</dt>
                <dd className="flex shrink-0 gap-1">
                  {(keys === "Shift click" ? [keys] : keys.split(" ")).map((key) => (
                    <Kbd key={key}>{symbol(key)}</Kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

export const ShortcutsDialog = ({ onClose }: { onClose: () => void }) => (
  <Modal open onOpenChange={(open) => !open && onClose()} title="Keyboard shortcuts" className="sm:w-[min(40rem,calc(100vw-2rem))]">
    <ShortcutList />
  </Modal>
);
