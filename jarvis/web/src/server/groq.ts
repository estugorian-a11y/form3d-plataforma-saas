import "server-only";
import type { ErrorCode } from "@/lib/types";
import { env } from "./env";

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
export type ModelMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** Un fallo con un mensaje que se puede enseñar tal cual. */
export class AssistantError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

async function call(path: string, init: RequestInit): Promise<Response> {
  const { key, url } = env.groq();
  if (!key) throw new AssistantError("not_configured", "La IA aún no está conectada. Falta la clave gratuita de Groq.");
  let response: Response;
  try {
    response = await fetch(`${url}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(45_000), cache: "no-store" });
  } catch {
    throw new AssistantError("unavailable", "No he podido hablar con la IA. Revisa tu conexión y prueba de nuevo.");
  }
  if (response.ok) return response;

  console.error(`Groq respondió ${response.status} en ${path}`);
  await response.body?.cancel();
  if (response.status === 429) {
    const minutes = Math.ceil(Number(response.headers.get("retry-after")) / 60);
    const wait = !(minutes > 0) ? "más tarde" : minutes === 1 ? "en un minuto" : minutes < 90 ? `en unos ${minutes} minutos` : `en unas ${Math.ceil(minutes / 60)} horas`;
    throw new AssistantError("quota", `Se ha agotado el cupo gratuito de la IA. Prueba de nuevo ${wait}.`);
  }
  if (response.status === 401 || response.status === 403) throw new AssistantError("not_configured", "Groq ha rechazado la clave. Revísala en los ajustes del servidor.");
  throw new AssistantError("unavailable", "La IA no responde ahora mismo. Prueba de nuevo en un momento.");
}

interface Chunk {
  choices?: { delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
}

/** Una ronda con el modelo. Llama a `onText` con cada trozo y devuelve el texto y las herramientas pedidas. */
export async function streamCompletion(messages: ModelMessage[], tools: unknown[], onText: (delta: string) => void): Promise<{ text: string; toolCalls: ToolCall[] }> {
  const { chatModel } = env.groq();
  const response = await call("/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: chatModel,
      messages,
      tools,
      stream: true,
      max_completion_tokens: 1500,
      ...(chatModel.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
    }),
  });

  let text = "";
  let pending = "";
  const toolCalls: ToolCall[] = [];
  const read = (line: string) => {
    if (!line.startsWith("data:") || line.includes("[DONE]")) return;
    const delta = (JSON.parse(line.slice(5)) as Chunk).choices?.[0]?.delta;
    if (delta?.content) {
      text += delta.content;
      onText(delta.content);
    }
    for (const part of delta?.tool_calls ?? []) {
      const tool = (toolCalls[part.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
      tool.id += part.id ?? "";
      tool.function.name += part.function?.name ?? "";
      tool.function.arguments += part.function?.arguments ?? "";
    }
  };
  try {
    const decoder = new TextDecoder();
    for await (const bytes of response.body as unknown as AsyncIterable<Uint8Array>) {
      pending += decoder.decode(bytes, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop()!;
      lines.forEach(read);
    }
    read(pending);
  } catch {
    throw new AssistantError("unavailable", "Se ha cortado la respuesta de la IA. Prueba de nuevo.");
  }
  return { text, toolCalls: toolCalls.filter(Boolean) };
}

export async function transcribeAudio(audio: ArrayBuffer): Promise<string> {
  const form = new FormData();
  form.set("file", new Blob([audio], { type: "audio/wav" }), "voz.wav");
  form.set("model", env.groq().speechModel);
  form.set("language", "es");
  form.set("response_format", "json");
  const response = await call("/audio/transcriptions", { method: "POST", body: form });
  return ((await response.json()) as { text?: string }).text?.trim() ?? "";
}
