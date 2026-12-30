import { z } from "zod";
import { createMemory, listMemories } from "@/server/memories";
import { memoryContent, ownerRoute } from "@/server/route";

const body = z.object({ content: memoryContent });

export const GET = ownerRoute(async () => Response.json({ memories: await listMemories() }));

export const POST = ownerRoute(async (request) => {
  const { content } = body.parse(await request.json());
  return Response.json({ memory: await createMemory({ content, kind: "note", source: "user" }) }, { status: 201 });
});
