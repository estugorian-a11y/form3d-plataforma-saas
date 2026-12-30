import { z } from "zod";
import { runChat } from "@/server/chat";
import { ownerRoute } from "@/server/route";

export const maxDuration = 60;

const body = z.object({
  text: z.string().trim().min(1, "Escribe algo.").max(4000, "Es demasiado largo: el máximo son 4000 caracteres."),
  timeZone: z.string().max(60),
});

export const POST = ownerRoute(async (request) => {
  const input = body.parse(await request.json());
  const encoder = new TextEncoder();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Si se cierra la pestaña, la respuesta termina igualmente y queda en la conversación.
      await runChat(input, (event) => open && controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)));
      if (open) controller.close();
    },
    cancel() {
      open = false;
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
});
