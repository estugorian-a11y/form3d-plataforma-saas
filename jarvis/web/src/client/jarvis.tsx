"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import type { Message, Settings } from "@/lib/types";
import { JarvisController, type Phase } from "./controller";
import { Face } from "./face";
import { MemoryPanel } from "./memory-panel";
import { confirmLabel } from "./panel";
import { SettingsPanel } from "./settings-panel";

const STATUS: Record<Phase, string> = {
  idle: "Da dos aplausos",
  greeting: "Preparando tu resumen",
  listening: "Te escucho",
  thinking: "Pensando",
  speaking: "Hablando",
};

export function Jarvis({ settings, messages, aiReady, signOut }: { settings: Settings; messages: Message[]; aiReady: boolean; signOut: () => Promise<void> }) {
  const [controller] = useState(() => new JarvisController(settings, messages));
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const [panel, setPanel] = useState<"memory" | "settings" | null>(null);
  const [draft, setDraft] = useState("");
  const [clearing, setClearing] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLOListElement>(null);

  useEffect(() => controller.mount(holder.current!), [controller]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [state.messages]);

  const { phase, active, music, briefing, notice } = state;
  const weather = briefing?.weather;
  const busy = phase !== "idle";

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || phase === "thinking") return;
    setDraft("");
    void controller.send(text);
  };
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };
  const clear = () => {
    if (!clearing) return setClearing(true);
    setClearing(false);
    void controller.clearConversation();
  };

  return (
    <div className="app">
      <header className="top">
        <h1 className="wordmark">Jarvis</h1>
        <nav aria-label="Principal">
          <button type="button" className="button quiet" onClick={() => setPanel("memory")}>
            Memoria
          </button>
          <button type="button" className="button quiet" onClick={() => setPanel("settings")}>
            Ajustes
          </button>
        </nav>
      </header>

      <main className="layout">
        <section className="stage" aria-label="Jarvis">
          <div className="stage-top">
            <p className="status" role="status" data-phase={phase}>
              {state.activating ? "Encendiendo" : busy ? STATUS[phase] : music === "playing" ? "Sonando tu canción" : !active ? "En reposo" : state.device.claps ? STATUS.idle : "Preparado"}
            </p>
            {weather && (
              <p className="weather">
                <strong>{weather.temperature}°</strong>
                <span>
                  {weather.place ?? "Donde estás"}
                  <br />
                  {weather.low}° a {weather.high}°
                </span>
              </p>
            )}
          </div>

          <div className="stage-center">
            <Face controller={controller} phase={phase} active={active} />
            <p className="caption">{state.caption || (active || busy ? "" : "Actívame y daré la bienvenida cuando aplaudas dos veces.")}</p>
          </div>

          <div className="stage-bottom">
            <div className="controls">
              {!active && (
                <button type="button" className="button big" disabled={state.activating} onClick={() => void controller.activate()}>
                  Activar
                </button>
              )}
              {active && !busy && (
                <button type="button" className="button big" onClick={() => controller.listen()}>
                  Hablar
                </button>
              )}
              {busy && (
                <button type="button" className="button big" onClick={() => controller.stop()}>
                  Parar
                </button>
              )}
              {!busy && music === "playing" && (
                <button type="button" className="button on-blue" onClick={() => controller.stop()}>
                  Parar la canción
                </button>
              )}
              {!busy && music !== "playing" && (
                <button type="button" className="button on-blue" onClick={() => void controller.wake()} disabled={state.activating}>
                  Dame el resumen
                </button>
              )}
              {active && !busy && (
                <button type="button" className="button on-blue" onClick={() => controller.deactivate()}>
                  Apagar micrófono
                </button>
              )}
            </div>
            <div className="player" data-music={music}>
              <div ref={holder} className="player-video" />
              {music === "blocked" && <p>Toca el vídeo para que suene. El navegador no ha dejado empezarlo solo.</p>}
              {music === "unavailable" && (
                <p>
                  El vídeo no se puede reproducir aquí.{" "}
                  <a href={`https://www.youtube.com/watch?v=${state.settings.videoId}`} target="_blank" rel="noreferrer">
                    Abrir en YouTube
                  </a>
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="talk" aria-label="Conversación">
          <header className="talk-header">
            <h2>Conversación</h2>
            {state.messages.length > 0 && (
              <button type="button" className="link" onClick={clear} onBlur={() => setClearing(false)}>
                {confirmLabel(clearing, "Borrar")}
              </button>
            )}
          </header>
          <ol ref={log} className="messages" aria-live="polite">
            {state.messages.map((message) => (
              <li key={message.id} className={message.role}>
                <span className="visually-hidden">{message.role === "user" ? "Tú:" : "Jarvis:"}</span>
                {message.content}
              </li>
            ))}
            {!state.messages.length && (
              <li className="empty">
                {aiReady ? "Pregúntame algo o dime «recuerda que...» y lo guardaré." : "Para conversar falta la clave gratuita de Groq en el servidor. El resumen, la canción y la memoria ya funcionan."}
              </li>
            )}
          </ol>
          {notice && (
            <p className={`notice ${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
              <span>{notice.text}</span>
              <button type="button" className="link" onClick={() => controller.dismissNotice()}>
                Cerrar
              </button>
            </p>
          )}
          <form className="composer" onSubmit={submit}>
            <textarea aria-label="Mensaje para Jarvis" placeholder="Escribe a Jarvis" rows={1} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={keys} />
            <button type="submit" className="button" disabled={!draft.trim() || phase === "thinking"}>
              Enviar
            </button>
          </form>
        </section>
      </main>

      {panel === "memory" && <MemoryPanel onClose={() => setPanel(null)} />}
      {panel === "settings" && <SettingsPanel controller={controller} state={state} onClose={() => setPanel(null)} signOut={signOut} />}
    </div>
  );
}
