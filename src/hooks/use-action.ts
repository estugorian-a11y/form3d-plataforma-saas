"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { toast } from "@/components/ui/toast";
import type { Failure, Result } from "@/lib/result";

const OFFLINE: Failure = { code: "UNAVAILABLE", message: "Unable to reach the server. Check your connection and try again." };

/** Next.js rejects the call when an action redirects. The navigation is already under way, so it is not a failure. */
const isRedirect = (error: unknown) => typeof error === "object" && error !== null && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT");

async function settle<T>(promise: Promise<Result<T>>): Promise<Result<T> | null> {
  try {
    return await promise;
  } catch (error) {
    return isRedirect(error) ? null : { ok: false, error: OFFLINE };
  }
}

/** Calls a server action and turns a dropped connection into an ordinary failure. */
export const call = async <T>(promise: Promise<Result<T>>): Promise<Result<T>> => (await settle(promise)) ?? { ok: false, error: OFFLINE };

/** Runs an action, reporting failure in a toast. Resolves to the data, or null. */
export async function runAction<T>(promise: Promise<Result<T>>, success?: string): Promise<{ data: T } | null> {
  const result = await settle(promise);
  if (!result) return null;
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
          const result = await settle(action(input));
          if (result && !result.ok) setError(result.error);
          resolve(result?.ok ? { data: result.data } : null);
        });
      }),
    [action],
  );
  return { run, pending, error, reset: useCallback(() => setError(null), []) };
}

/** Reads a form on submit. Unlike the `action` prop, this keeps what people typed when the server finds a mistake. */
export const onSubmit = (handler: (form: FormData) => unknown) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  void handler(new FormData(event.currentTarget));
};
