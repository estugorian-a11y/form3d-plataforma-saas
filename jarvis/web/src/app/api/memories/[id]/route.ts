import { z } from "zod";
import { deleteMemory, DuplicateMemoryError, updateMemory } from "@/server/memories";
import { fail, memoryContent, ownerRoute, uuid } from "@/server/route";

const body = z.object({ content: memoryContent });
const missing = () => fail(404, "invalid", "Ese recuerdo ya no existe.");

export const PATCH = ownerRoute<{ id: string }>(async (request, { id }) => {
  const { content } = body.parse(await request.json());
  try {
    const memory = await updateMemory(uuid.parse(id), content);
    return memory ? Response.json({ memory }) : missing();
  } catch (error) {
    if (error instanceof DuplicateMemoryError) return fail(409, "invalid", "Ya tienes otro recuerdo igual.");
    throw error;
  }
});

export const DELETE = ownerRoute<{ id: string }>(async (_request, { id }) => ((await deleteMemory(uuid.parse(id))) ? new Response(null, { status: 204 }) : missing()));
