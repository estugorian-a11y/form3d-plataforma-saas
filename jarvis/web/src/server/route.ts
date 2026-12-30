import "server-only";
import { z, ZodError } from "zod";
import type { ErrorCode } from "@/lib/types";
import { getOwner } from "./auth";

export function fail(status: number, code: ErrorCode, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** Rechaza peticiones que otra web haga con la cookie del propietario. */
function crossSite(request: Request): boolean {
  if (request.method === "GET") return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !URL.canParse(origin) || new URL(origin).host !== host;
}

/** Envuelve todas las rutas privadas: propietario, mismo origen y errores sin detalles internos. */
export function ownerRoute<P = Record<string, never>>(handler: (request: Request, params: P) => Promise<Response>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      if (!(await getOwner())) return fail(401, "unauthenticated", "Tu sesión ha terminado. Vuelve a entrar.");
      if (crossSite(request)) return fail(403, "invalid", "Petición no permitida.");
      return await handler(request, await context.params);
    } catch (error) {
      if (error instanceof ZodError) return fail(400, "invalid", error.issues[0]?.message ?? "Datos no válidos.");
      if (error instanceof SyntaxError) return fail(400, "invalid", "Datos no válidos.");
      console.error(error);
      return fail(500, "unavailable", "Algo ha fallado por mi parte. Prueba de nuevo.");
    }
  };
}

export const memoryContent = z.string("Escribe algo.").trim().min(1, "Escribe algo.").max(2000, "Es demasiado largo: el máximo son 2000 caracteres.");
export const uuid = z.uuid("Ese recuerdo no existe.");
