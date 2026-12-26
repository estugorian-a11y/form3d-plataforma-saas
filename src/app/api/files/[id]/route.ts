import { db } from "@/db/client";
import { notFound } from "@/lib/result";
import { requireUser } from "@/server/auth/session";
import { authorize } from "@/server/authz";
import { route } from "@/server/http/route";
import { serveAsset } from "@/server/services/assets";

type Context = { params: Promise<{ id: string }> };

/** Files are immutable, so browsers may keep them. They are private to the workspace, so shared caches may not. */
export const GET = route<Context>(async (request, { params }) => {
  const { id } = await params;
  const user = await requireUser();
  const asset = await db.asset.findFirst({ where: { id, status: "READY" } });
  if (!asset) throw notFound("file");
  await authorize(user.id, asset.workspaceId, "project:read").catch(() => {
    throw notFound("file");
  });
  return serveAsset(asset, { download: new URL(request.url).searchParams.has("download"), cache: "private, max-age=31536000, immutable" });
});
