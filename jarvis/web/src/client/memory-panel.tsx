"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Memory } from "@/lib/types";
import { api } from "./api";
import { confirmLabel, Panel } from "./panel";

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const message = (error: unknown) => (error instanceof Error ? error.message : "Algo ha fallado. Prueba de nuevo.");

function Item({ memory, onChange, onDelete }: { memory: Memory; onChange: (memory: Memory) => void; onDelete: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    void act(async () => {
      onChange(await api.editMemory(memory.id, draft ?? ""));
      setDraft(null);
      setBusy(false);
    });
  };
  const remove = () => {
    if (!armed) return setArmed(true);
    void act(async () => {
      await api.deleteMemory(memory.id);
      onDelete();
    });
  };

  return (
    <li className="memory">
      {draft === null ? (
        <>
          <p>{memory.content}</p>
          <div className="memory-actions">
            <span>
              {memory.source === "user" ? "Lo escribiste tú" : "Lo guardó Jarvis"} · {new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(new Date(memory.createdAt))}
            </span>
            <button type="button" className="link" onClick={() => setDraft(memory.content)}>
              Corregir
            </button>
            <button type="button" className="link danger" disabled={busy} onClick={remove} onBlur={() => setArmed(false)}>
              {confirmLabel(armed, "Borrar")}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <textarea aria-label="Corregir recuerdo" value={draft} maxLength={2000} rows={3} onChange={(event) => setDraft(event.target.value)} />
          <div className="memory-actions">
            <button type="submit" className="button small" disabled={busy || !draft.trim()}>
              Guardar
            </button>
            <button type="button" className="link" onClick={() => setDraft(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </li>
  );
}

export function MemoryPanel({ onClose }: { onClose: () => void }) {
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [filter, setFilter] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.memories().then(setMemories, (reason: unknown) => setError(message(reason)));
  }, []);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const memory = await api.addMemory(draft);
      setMemories((list) => [memory, ...(list ?? []).filter((item) => item.id !== memory.id)]);
      setDraft("");
    } catch (reason) {
      setError(message(reason));
    }
    setBusy(false);
  };

  const shown = memories?.filter((memory) => fold(memory.content).includes(fold(filter.trim())));
  return (
    <Panel title="Memoria" onClose={onClose}>
      <p className="hint">Todo lo que Jarvis recuerda está aquí. Puedes corregirlo o borrarlo cuando quieras.</p>
      <form className="stack" onSubmit={add}>
        <label htmlFor="new-memory">Añadir un recuerdo</label>
        <textarea id="new-memory" value={draft} maxLength={2000} rows={3} placeholder="El cumpleaños de mamá es el 4 de marzo" onChange={(event) => setDraft(event.target.value)} />
        <button type="submit" className="button" disabled={busy || !draft.trim()}>
          Guardar recuerdo
        </button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {memories && memories.length > 0 && (
        <div className="stack">
          <label htmlFor="memory-filter">Buscar</label>
          <input id="memory-filter" type="search" value={filter} onChange={(event) => setFilter(event.target.value)} />
        </div>
      )}
      {!memories && !error && <p className="hint">Cargando recuerdos...</p>}
      {memories?.length === 0 && <p className="hint">Aún no hay recuerdos. Escribe uno arriba o dile a Jarvis «recuerda que...».</p>}
      {memories && memories.length > 0 && !shown?.length && <p className="hint">Ningún recuerdo coincide con la búsqueda.</p>}
      <ul className="memories">
        {shown?.map((memory) => (
          <Item
            key={memory.id}
            memory={memory}
            onChange={(next) => setMemories((list) => list!.map((item) => (item.id === next.id ? next : item)))}
            onDelete={() => setMemories((list) => list!.filter((item) => item.id !== memory.id))}
          />
        ))}
      </ul>
      {memories && memories.length > 0 && (
        <a className="link" href="/api/memories/export" download>
          Descargar toda la memoria
        </a>
      )}
    </Panel>
  );
}
