import "server-only";
import type { Memory } from "@/lib/types";
import { query } from "./db";

export const MEMORY_LIMIT = 2000;

const COLUMNS = `id, kind, source, content, created_at AS "createdAt", updated_at AS "updatedAt"`;
type Row = Omit<Memory, "createdAt" | "updatedAt"> & { createdAt: Date; updatedAt: Date };
const toMemory = (row: Row): Memory => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

export class DuplicateMemoryError extends Error {}

/** Si ya existe un recuerdo igual, lo devuelve sin crear otro. */
export async function createMemory(input: Pick<Memory, "content" | "kind" | "source">): Promise<Memory> {
  const content = input.content.trim();
  const [row] = await query<Row>(
    `INSERT INTO memories (kind, source, content, normalized) VALUES ($1, $2, $3, $4)
     ON CONFLICT (md5(normalized)) DO UPDATE SET updated_at = now() RETURNING ${COLUMNS}`,
    [input.kind, input.source, content, normalize(content)],
  );
  return toMemory(row!);
}

export async function listMemories(): Promise<Memory[]> {
  return (await query<Row>(`SELECT ${COLUMNS} FROM memories ORDER BY updated_at DESC, id`)).map(toMemory);
}

/** Basta con que coincida una palabra; primero lo que más coincide. */
export async function searchMemories(text: string, limit: number): Promise<Memory[]> {
  const rows = await query<Row>(
    `WITH words AS (SELECT replace(plainto_tsquery('spanish', $1)::text, ' & ', ' | ')::tsquery AS q)
     SELECT ${COLUMNS} FROM memories, words WHERE search @@ q ORDER BY ts_rank(search, q) DESC, updated_at DESC LIMIT $2`,
    [normalize(text), limit],
  );
  return rows.map(toMemory);
}

export async function updateMemory(id: string, value: string): Promise<Memory | null> {
  const content = value.trim();
  try {
    const [row] = await query<Row>(`UPDATE memories SET content = $2, normalized = $3, updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`, [id, content, normalize(content)]);
    return row ? toMemory(row) : null;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new DuplicateMemoryError();
    throw error;
  }
}

export async function deleteMemory(id: string): Promise<boolean> {
  return (await query("DELETE FROM memories WHERE id = $1 RETURNING id", [id])).length > 0;
}
