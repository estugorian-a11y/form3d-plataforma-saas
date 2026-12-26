import { db } from "@/db/client";
import { notFound } from "@/lib/result";
import { requireUser } from "@/server/auth/session";
import { authorize } from "@/server/authz";
import { route } from "@/server/http/route";
import { readThumbnail } from "@/server/http/thumbnail";
import { setModelThumbnail } from "@/server/services/library";

type Context = { params: Promise<{ id: string }> };

export const PUT = route<Context>(async (request, { params }) => {
  const { id } = await params;
  const user = await requireUser();
  const model = await db.model.findUnique({ where: { id }, select: { workspaceId: true } });
  if (!model) throw notFound("model");
  const actor = await authorize(user.id, model.workspaceId, "library:write");
  return Response.json({ assetId: await setModelThumbnail(actor, id, await readThumbnail(request)) });
});
