"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/feedback";

export default function WorkspaceError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <ErrorState title="Unable to load this page." onRetry={retry} className="py-32">
      Your data is safe. Try again, or contact support if this continues.
    </ErrorState>
  );
}
