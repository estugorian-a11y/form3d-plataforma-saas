import "server-only";
import { HTTP_STATUS } from "@/lib/result";
import { AppError } from "@/lib/result";
import { appUrl } from "@/lib/env";
import { toFailure } from "./action";

/** Wraps a route handler so that failures become JSON with the right status. */
export function route<Context>(handler: (request: Request, context: Context) => Promise<Response>) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      return await handler(request, context);
    } catch (error) {
      const failure = toFailure(error);
      return Response.json({ error: failure }, { status: HTTP_STATUS[failure.code] });
    }
  };
}

/** Cookie-authenticated writes must come from our own pages. Server actions already have this check built in. */
export function assertSameOrigin(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin") return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!site && origin && (new URL(origin).host === host || origin === new URL(appUrl()).origin)) return;
  throw new AppError("FORBIDDEN", "This request was blocked because it came from another site.");
}

export async function readJson(request: Request, maxBytes = 1024 * 1024): Promise<unknown> {
  const tooLarge = () => new AppError("VALIDATION", "This request is too large.");
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge();
  const text = await request.text();
  if (text.length > maxBytes) throw tooLarge();
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("VALIDATION", "The request body must be valid JSON.");
  }
}
