"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { JarvisController, State } from "./controller";
import { Panel } from "./panel";
import { Speaker } from "./speaker";

export function SettingsPanel({ controller, state, onClose, signOut }: { controller: JarvisController; state: State; onClose: () => void; signOut: () => Promise<void> }) {
  const { device, settings, active, clapTest } = state;
  const [form, setForm] = useState(settings);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  const [voices, setVoices] = useState<{ uri: string; name: string }[]>([]);

  useEffect(() => {
    if (!Speaker.supported()) return;
    // Los navegadores cargan las voces después de abrir la página.
    const read = () => setVoices(Speaker.voices().map((voice) => ({ uri: voice.voiceURI, name: `${voice.name} (${voice.lang})` })));
    read();
    speechSynthesis.addEventListener("voiceschanged", read);
    return () => speechSynthesis.removeEventListener("voiceschanged", read);
  }, []);
  useEffect(() => () => controller.stopClapTest(), [controller]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setStatus(null);
    try {
      await controller.saveSettings(form);
      setStatus({ error: false, text: "Guardado." });
    } catch (error) {
      setStatus({ error: true, text: error instanceof Error ? error.message : "No se ha podido guardar." });
    }
  };

  return (
    <Panel title="Ajustes" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <h3>Tú y tu canción</h3>
        <label htmlFor="name">Cómo te llama Jarvis</label>
        <input id="name" value={form.name} maxLength={40} autoComplete="off" onChange={(event) => setForm({ ...form, name: event.target.value })} />
        <label htmlFor="city">Tu ciudad, por si no hay ubicación</label>
        <input id="city" value={form.city} maxLength={80} autoComplete="off" onChange={(event) => setForm({ ...form, city: event.target.value })} />
        <label htmlFor="video">Canción de los aplausos (enlace de YouTube)</label>
        <input id="video" value={form.videoId} maxLength={300} autoComplete="off" onChange={(event) => setForm({ ...form, videoId: event.target.value })} />
        <button type="submit" className="button">
          Guardar
        </button>
        {status && <p className={status.error ? "error" : "hint"} role={status.error ? "alert" : "status"}>{status.text}</p>}
      </form>

      <section className="stack">
        <h3>Aplausos en este aparato</h3>
        <label className="check">
          <input type="checkbox" checked={device.claps} onChange={(event) => controller.setDevice({ claps: event.target.checked })} />
          Despertar con dos aplausos
        </label>
        <label htmlFor="sensitivity">Sensibilidad</label>
        <input id="sensitivity" type="range" min={0} max={1} step={0.05} value={device.sensitivity} onChange={(event) => controller.setDevice({ sensitivity: Number(event.target.value) })} />
        <p className="hint">Súbela si no te oye. Bájala si se despierta con otros ruidos.</p>
        {clapTest === null ? (
          <button type="button" className="button secondary" disabled={!active} onClick={() => controller.startClapTest()}>
            Probar aplausos
          </button>
        ) : (
          <button type="button" className="button secondary" onClick={() => controller.stopClapTest()}>
            Terminar prueba
          </button>
        )}
        <p className="hint" role="status">
          {!active ? "Activa a Jarvis para poder probar." : clapTest === null ? "" : clapTest === 0 ? "Da dos aplausos..." : `¡Te oigo! Dobles aplausos detectados: ${clapTest}.`}
        </p>
      </section>

      <section className="stack">
        <h3>Voz en este aparato</h3>
        {voices.length ? (
          <>
            <label htmlFor="voice">Voz</label>
            <select id="voice" value={device.voiceURI} onChange={(event) => controller.setDevice({ voiceURI: event.target.value })}>
              <option value="">Automática</option>
              {voices.map((voice) => (
                <option key={voice.uri} value={voice.uri}>
                  {voice.name}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className="hint">Este aparato no tiene ninguna voz en español. Se añaden en los ajustes del sistema, en Accesibilidad, Contenido hablado.</p>
        )}
        <label htmlFor="rate">Velocidad</label>
        <input id="rate" type="range" min={0.7} max={1.4} step={0.05} value={device.rate} onChange={(event) => controller.setDevice({ rate: Number(event.target.value) })} />
        <button type="button" className="button secondary" onClick={() => controller.testVoice()}>
          Escuchar la voz
        </button>
        <label className="check">
          <input type="checkbox" checked={device.bargeIn} onChange={(event) => controller.setDevice({ bargeIn: event.target.checked })} />
          Interrumpir a Jarvis hablando
        </label>
        <p className="hint">Mejor con auriculares: con altavoces podría oírse a sí mismo. Siempre puedes interrumpirlo con el botón Parar.</p>
      </section>

      <section className="stack">
        <h3>Cuenta</h3>
        <a className="link" href="/instalar">
          Instalar Jarvis como app
        </a>
        <form action={signOut}>
          <button type="submit" className="button secondary">
            Cerrar sesión
          </button>
        </form>
      </section>
    </Panel>
  );
}
