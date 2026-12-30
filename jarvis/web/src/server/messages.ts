import "server-only";
import type { Message } from "@/lib/types";
import { query } from "./db";

export async function addMessage(role: Message["role"], content: string): Promise<void> {
  await query("INSERT INTO messages (role, content) VALUES ($1, $2)", [role, content]);
}

/** Los últimos mensajes, del más antiguo al más reciente. */
export async function listMessages(limit: number): Promise<Message[]> {
  const rows = await query<Message>("SELECT id::text, role, content FROM messages ORDER BY messages.id DESC LIMIT $1", [limit]);
  return rows.reverse();
}

export async function clearMessages(): Promise<void> {
  await query("DELETE FROM messages");
}
