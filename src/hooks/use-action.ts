"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { Failure, Result } from "@/lib/result";

const OFFLINE: Failure = { code: "UNAVAILABLE", message: "Unable to reach the server. Check your connection and try again." };

/** Calls a server action and turns a dropped connection into an ordinary failure. */
export async function call<T>(promise: Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await promise;
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

/** Runs an action, reporting failure in a toast. Resolves to the data, or null. */
export async function runAction<T>(promise: Promise<Result<T>>, success?: string): Promise<{ data: T } | null> {
  const result = await call(promise);
  if (!result.ok) {
    toast.error(result.error.message);
    return null;
  }
  if (success) toast(success);
  return { data: result.data };
}

/** State for a form backed by a server action. */
export function useAction<I, T>(action: (input: I) => Promise<Result<T>>) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<Failure | null>(null);
  const run = useCallback(
    (input: I) =>
      new Promise<{ data: T } | null>((resolve) => {
        startTransition(async () => {
          setError(null);
          const result = await call(action(input));
          if (!result.ok) setError(result.error);
          resolve(result.ok ? { data: result.data } : null);
        });
      }),
    [action],
  );
  return { run, pending, error, reset: useCallback(() => setError(null), []) };
}
