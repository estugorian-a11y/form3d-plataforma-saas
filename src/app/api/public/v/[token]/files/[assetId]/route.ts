import { route } from "@/server/http/route";
import { currentVisitor } from "@/server/http/visitor";
import { serveAsset } from "@/server/services/assets";
import { openSharedAsset } from "@/server/services/share";

type Context = { params: Promise<{ token: string; assetId: string }> };

export const GET = route<Context>(async (_request, { params }) => {
  const { token, assetId } = await params;
  const asset = await openSharedAsset(token, assetId, await currentVisitor(token));
  // Short-lived, so that revoking a link takes effect soon.
  return serveAsset(asset, { cache: "private, max-age=600" });
});
