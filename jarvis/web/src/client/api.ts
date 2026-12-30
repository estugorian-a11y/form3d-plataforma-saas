import type { Briefing, ChatEvent, ErrorCode, Memory, Message, Settings } from "@/lib/types";

export class ApiError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if ((error as DOMException).name === "AbortError") throw error;
    throw new ApiError("unavailable", "No hay conexión con Jarvis. Revisa internet y prueba de nuevo.");
  }
  if (response.ok) return response;
  // Recarga completa a propósito: apaga el micrófono y vacía lo que hubiera en pantalla.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (response.status === 401) location.assign("/entrar");
  const body = (await response.json().catch(() => null)) as { error?: { code: ErrorCode; message: string } } | null;
  throw new ApiError(body?.error?.code ?? "unavailable", body?.error?.message ?? "Algo ha fallado. Prueba de nuevo.");
}

const send = (path: string, method: string, body: unknown, signal?: AbortSignal) =>
  request(path, { method, body: JSON.stringify(body), headers: { "content-type": "application/json" }, signal });

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const api = {
  async briefing(coords: { latitude: number; longitude: number } | null, signal?: AbortSignal) {
    return ((await (await send("/api/briefing", "POST", { timeZone: timeZone(), coords }, signal)).json()) as { briefing: Briefing }).briefing;
  },
  async transcribe(audio: ArrayBuffer, signal?: AbortSignal) {
    return ((await (await request("/api/transcribe", { method: "POST", body: audio, headers: { "content-type": "audio/wav" }, signal })).json()) as { text: string }).text;
  },
  async chat(text: string, onEvent: (event: ChatEvent) => void, signal?: AbortSignal) {
    const response = await send("/api/chat", "POST", { text, timeZone: timeZone() }, signal);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop()!;
      for (const line of lines) if (line) onEvent(JSON.parse(line) as ChatEvent);
    }
  },
  async memories() {
    return ((await (await request("/api/memories")).json()) as { memories: Memory[] }).memories;
  },
  async addMemory(content: string) {
    return ((await (await send("/api/memories", "POST", { content })).json()) as { memory: Memory }).memory;
  },
  async editMemory(id: string, content: string) {
    return ((await (await send(`/api/memories/${id}`, "PATCH", { content })).json()) as { memory: Memory }).memory;
  },
  async deleteMemory(id: string) {
    await request(`/api/memories/${id}`, { method: "DELETE" });
  },
  async messages() {
    return ((await (await request("/api/messages")).json()) as { messages: Message[] }).messages;
  },
  async clearMessages() {
    await request("/api/messages", { method: "DELETE" });
  },
  async saveSettings(settings: Settings) {
    return ((await (await send("/api/settings", "PUT", settings)).json()) as { settings: Settings }).settings;
  },
};
