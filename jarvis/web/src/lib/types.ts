export interface Memory {
  id: string;
  kind: "note" | "fact";
  source: "user" | "assistant";
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export interface Weather {
  /** null cuando se usa la ubicación exacta del dispositivo. */
  place: string | null;
  temperature: number;
  description: string;
  high: number;
  low: number;
  rainChance: number;
}

export interface Briefing {
  greeting: string;
  /** Texto completo para leer en voz alta. */
  spoken: string;
  weather: Weather | null;
  missing: "weather"[];
}

export interface Settings {
  name: string;
  city: string;
  videoId: string;
}

export type ErrorCode = "not_configured" | "quota" | "unavailable" | "unauthenticated" | "invalid";

/** Una línea de la respuesta de /api/chat. */
export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "memory"; memory: Memory }
  | { type: "error"; code: ErrorCode; message: string }
  | { type: "done" };
