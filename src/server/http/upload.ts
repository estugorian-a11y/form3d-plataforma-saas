import "server-only";
import { db } from "@/db/client";
import { AppError } from "@/lib/result";
import { requireUser } from "../auth/session";
import { authorize, type Actor } from "../authz";

/** Resolves the workspace of an upload and checks that the caller may write to it. */
export async function authorizeUpload(assetId: string): Promise<Actor> {
  const user = await requireUser();
  const asset = await db.asset.findUnique({ where: { id: assetId }, select: { workspaceId: true } });
  if (!asset) throw new AppError("NOT_FOUND", "This upload has expired. Start it again.");
  return authorize(user.id, asset.workspaceId, "library:write");
}
