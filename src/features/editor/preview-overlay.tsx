"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { ProductViewer } from "../viewer/product-viewer";
import { useEditorContext } from "./context";

/** The product as a customer will see it. Nothing changed here is kept. */
export function PreviewOverlay({ onClose }: { onClose: () => void }) {
  const { store, project, configurations, unit } = useEditorContext();
  const { document } = store.getState();
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-50 flex animate-fade-in flex-col bg-surface">
          <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-line pr-2 pl-4">
            <Dialog.Title className="truncate">
              <span className="font-semibold">Preview</span>
              <span className="ml-2 hidden text-ink-3 sm:inline">This is what customers see. Changes made here are not saved.</span>
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button>
                <X />
                Back to editing
              </Button>
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1">
            <ProductViewer name={project.name} document={document} variants={configurations} unit={unit} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
