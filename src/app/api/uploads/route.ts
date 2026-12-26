import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { authorize } from "@/server/authz";
import { assertSameOrigin, readJson, route } from "@/server/http/route";
import { beginUpload, beginUploadSchema } from "@/server/services/assets";

const schema = z.object({ workspaceId: z.string(), file: beginUploadSchema });

export const POST = route(async (request) => {
  assertSameOrigin(request);
  const user = await requireUser();
  const { workspaceId, file } = schema.parse(await readJson(request));
  const actor = await authorize(user.id, workspaceId, "library:write");
  return Response.json(await beginUpload(actor, file), { status: 201 });
});
