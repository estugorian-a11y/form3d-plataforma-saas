import { AssistantError } from "@/server/groq";
import { transcribe } from "@/server/chat";
import { fail, ownerRoute } from "@/server/route";

export const maxDuration = 60;

/** 30 s de WAV a 16 kHz ocupan menos de 1 MB. */
const MAX_BYTES = 1_500_000;

export const POST = ownerRoute(async (request) => {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return fail(413, "invalid", "El audio es demasiado largo.");
  const audio = await request.arrayBuffer();
  if (audio.byteLength > MAX_BYTES) return fail(413, "invalid", "El audio es demasiado largo.");
  if (audio.byteLength <= 44) return fail(400, "invalid", "No se ha grabado nada.");
  try {
    return Response.json({ text: await transcribe(audio) });
  } catch (error) {
    if (error instanceof AssistantError) return fail(503, error.code, error.message);
    throw error;
  }
});
