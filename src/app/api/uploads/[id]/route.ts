import { AppError } from "@/lib/result";
import { assertSameOrigin, route } from "@/server/http/route";
import { authorizeUpload } from "@/server/http/upload";
import { receiveUpload } from "@/server/services/assets";

type Context = { params: Promise<{ id: string }> };

/** Receives file bytes when storage has no direct upload of its own. */
export const PUT = route<Context>(async (request, { params }) => {
  assertSameOrigin(request);
  const { id } = await params;
  const actor = await authorizeUpload(id);
  if (!request.body) throw new AppError("VALIDATION", "The file is empty.");
  await receiveUpload(actor, id, request.body);
  return new Response(null, { status: 204 });
});
