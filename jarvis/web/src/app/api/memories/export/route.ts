import { listMemories } from "@/server/memories";
import { ownerRoute } from "@/server/route";

export const GET = ownerRoute(async () =>
  Response.json({ exportedAt: new Date().toISOString(), memories: await listMemories() }, { headers: { "content-disposition": 'attachment; filename="jarvis-memoria.json"', "cache-control": "no-store" } }),
);
