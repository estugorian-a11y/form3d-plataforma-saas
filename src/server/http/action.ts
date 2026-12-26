import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AppError, type Failure, type Result } from "@/lib/result";
import { requireUser, type SessionUser } from "../auth/session";

export function toFailure(error: unknown): Failure {
  if (error instanceof AppError) return { code: error.code, message: error.message, fields: error.fields };
  if (error instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
    return { code: "VALIDATION", message: error.issues[0]?.message ?? "Check the highlighted fields.", fields };
  }
  console.error(error);
  return { code: "INTERNAL", message: "The request could not be completed. Try again in a moment." };
}

/** A server action open to anyone. Validates input and never lets an exception reach the browser. */
export function publicAction<S extends z.ZodType, T>(schema: S, handler: (input: z.output<S>) => Promise<T>) {
  return async (input: z.input<S>): Promise<Result<T>> => {
    try {
      return { ok: true, data: await handler(await schema.parseAsync(input)) };
    } catch (error) {
      unstable_rethrow(error);
      return { ok: false, error: toFailure(error) };
    }
  };
}

/** A server action for signed-in users. */
export const userAction = <S extends z.ZodType, T>(schema: S, handler: (input: z.output<S>, user: SessionUser) => Promise<T>) =>
  publicAction(schema, async (input) => handler(input, await requireUser()));
