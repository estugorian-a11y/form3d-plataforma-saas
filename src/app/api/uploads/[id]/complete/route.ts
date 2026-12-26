import { assertSameOrigin, route } from "@/server/http/route";
import { authorizeUpload } from "@/server/http/upload";
import { completeUpload } from "@/server/services/assets";

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>(async (request, { params }) => {
  assertSameOrigin(request);
  const { id } = await params;
  const asset = await completeUpload(await authorizeUpload(id), id);
  return Response.json({ id: asset.id, name: asset.name });
});
