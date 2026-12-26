"use client";

import { Toaster as Sonner } from "sonner";

export { toast } from "sonner";

export const Toaster = () => (
  <Sonner
    position="bottom-center"
    gap={8}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast: "flex w-90 items-center gap-3 rounded-lg bg-ink px-4 py-3 font-sans text-sm text-surface shadow-modal",
        title: "font-medium",
        description: "opacity-75",
        actionButton: "ml-auto shrink-0 rounded px-2 py-1 font-semibold underline-offset-2 hover:underline",
        icon: "shrink-0",
      },
    }}
  />
);
