import { ClapDetector } from "@/lib/clap-detector";
import { isIPad } from "@/lib/device";
import { SentenceSplitter } from "@/lib/sentences";
import { SpeechSegmenter } from "@/lib/speech-segmenter";
import type { Briefing, Message, Settings } from "@/lib/types";
import { encodeWav } from "@/lib/wav";
import { api, ApiError } from "./api";
import { DEVICE_DEFAULTS, loadDeviceSettings, saveDeviceSettings, type DeviceSettings } from "./device-settings";
import { Microphone, MicrophoneError } from "./microphone";
import { Speaker } from "./speaker";
import { Music, type MusicState } from "./youtube";

export type Phase = "idle" | "greeting" | "listening" | "thinking" | "speaking";

export interface State {
  /** El micrófono está encendido y Jarvis atiende a los aplausos. */
  active: boolean;
  activating: boolean;
  phase: Phase;
  messages: Message[];
  /** Lo último que dice Jarvis, para leerlo en el escenario. */
  caption: string;
  /** Un aviso sobre algo que ha fallado o que se acaba de guardar. */
  notice: { kind: "error" | "info"; text: string } | null;
  music: MusicState;
  briefing: Briefing | null;
  settings: Settings;
  device: DeviceSettings;
  /** Prueba de aplausos en Ajustes: cuántos dobles aplausos ha oído. null si no está en marcha. */
  clapTest: number | null;
}

/** Cuánto suena la canción antes de que Jarvis hable. */
const INTRO_MS = 8000;
const FULL_VOLUME = 70;
const LOW_VOLUME = 12;
/** Audio anterior al momento en que se detecta la voz, para no perder la primera sílaba. */
const PREROLL_SECONDS = 0.4;

/** Coordina micrófono, canción, voz e IA. Vive fuera de React, que solo lee su estado. */
export class JarvisController {
  /** Volumen del micrófono de 0 a 1, para la animación. Cambia demasiado a menudo para ir en el estado. */
  level = 0;
  private state: State;
  private listeners = new Set<() => void>();
  private readonly speaker = new Speaker();
  private readonly music = new Music((music) => this.set({ music }));
  private readonly microphone = new Microphone(
    (samples, rate) => this.hear(samples, rate),
    () => this.set({ active: false, notice: { kind: "error", text: "El micrófono se ha desconectado. Pulsa Activar para volver a escuchar." } }),
  );
  private claps: ClapDetector | null = null;
  private speech: SpeechSegmenter | null = null;
  private recording: Float32Array[] = [];
  /** Cambia al interrumpir. Todo lo que estaba en marcha con otro valor se descarta. */
  private run = new AbortController();
  private coords: { latitude: number; longitude: number } | null = null;
  private holder: HTMLElement | null = null;
  private wakeLock: { release(): Promise<void> } | null = null;
  private localId = 0;
  private resumeMusic = false;

  constructor(settings: Settings, messages: Message[]) {
    this.state = { active: false, activating: false, phase: "idle", messages, caption: "", notice: null, music: "idle", briefing: null, settings, device: DEVICE_DEFAULTS, clapTest: null };
  }

  // ── Conexión con React ──

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  private set(change: Partial<State>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  /** Se llama al montar la página. Devuelve la limpieza. */
  mount(holder: HTMLElement): () => void {
    this.holder = holder;
    this.applyDevice(loadDeviceSettings());
    const visible = () => {
      if (document.visibilityState !== "visible" || !this.state.active) return;
      this.microphone.resume();
      void this.keepAwake();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      this.deactivate();
    };
  }

  private applyDevice(device: DeviceSettings) {
    this.speaker.voiceURI = device.voiceURI;
    this.speaker.rate = device.rate;
    this.claps = null;
    this.set({ device });
  }

  setDevice(change: Partial<DeviceSettings>) {
    const device = { ...this.state.device, ...change };
    saveDeviceSettings(device);
    this.applyDevice(device);
  }

  testVoice() {
    this.speaker.cancel();
    this.speaker.say("Hola, soy Jarvis. Así sueno ahora.");
  }

  async saveSettings(settings: Settings) {
    const saved = await api.saveSettings(settings);
    this.set({ settings: saved });
    if (this.state.active && this.holder) void this.music.load(this.holder, saved.videoId);
  }

  dismissNotice() {
    this.set({ notice: null });
  }

  // ── Encendido ──

  /** Desde un clic: así el navegador permite micrófono, voz y canción durante el resto de la visita. */
  async activate() {
    if (this.state.active || this.state.activating) return;
    this.set({ activating: true, notice: null });
    this.speaker.unlock();
    if (this.holder) void this.music.load(this.holder, this.state.settings.videoId);
    try {
      await this.microphone.start();
      this.set({ active: true, activating: false });
      void this.locate();
      void this.keepAwake();
    } catch (error) {
      this.set({ activating: false, notice: { kind: "error", text: error instanceof MicrophoneError ? error.message : "No he podido activarme. Prueba de nuevo." } });
    }
  }

  deactivate() {
    this.stop();
    this.microphone.stop();
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
    this.claps = null;
    this.level = 0;
    this.set({ active: false, clapTest: null });
  }

  /** Sin esto, el iPad apaga la pantalla y deja de escuchar. */
  private async keepAwake() {
    try {
      this.wakeLock = await navigator.wakeLock.request("screen");
    } catch {
      // No es imprescindible, y puede negarse con poca batería.
    }
  }

  private locate(): Promise<void> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve();
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          this.coords = { latitude: coords.latitude, longitude: coords.longitude };
          resolve();
        },
        () => resolve(),
        { timeout: 8000, maximumAge: 30 * 60_000 },
      );
    });
  }

  // ── Audio que entra ──

  private hear(samples: Float32Array, rate: number) {
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    const loudness = Math.min(1, Math.max(0, (10 * Math.log10(energy / samples.length + 1e-9) + 60) / 50));
    this.level += (loudness - this.level) * 0.35;

    if (this.state.phase === "listening" || (this.state.phase === "speaking" && this.state.device.bargeIn)) this.hearSpeech(samples, rate);
    else this.hearClaps(samples, rate);
  }

  private hearClaps(samples: Float32Array, rate: number) {
    const testing = this.state.clapTest !== null;
    // Con la canción o con Jarvis hablando, la batería o las consonantes parecen aplausos.
    if (!testing && (!this.state.device.claps || this.state.phase !== "idle" || this.state.music === "playing")) {
      this.claps?.reset();
      return;
    }
    this.claps ??= new ClapDetector(rate, this.state.device.sensitivity);
    if (!this.claps.process(samples)) return;
    if (testing) {
      this.claps = null;
      this.set({ clapTest: this.state.clapTest! + 1 });
    } else void this.wake();
  }

  startClapTest() {
    this.interrupt();
    this.claps = null;
    this.set({ clapTest: 0 });
  }

  stopClapTest() {
    this.claps = null;
    this.set({ clapTest: null });
  }

  private hearSpeech(samples: Float32Array, rate: number) {
    this.speech ??= new SpeechSegmenter(rate);
    this.recording.push(samples);
    const state = this.speech.process(samples);
    if (state === "waiting") {
      const keep = Math.ceil((PREROLL_SECONDS * rate) / samples.length);
      if (this.recording.length > keep) this.recording.splice(0, this.recording.length - keep);
      return;
    }
    if (this.state.phase === "speaking") {
      if (state === "silence") this.speech = null;
      // Le han interrumpido: se calla y sigue grabando lo que ya ha empezado a oír.
      else if (state === "speaking") {
        const speech = this.speech;
        this.renew();
        this.speech = speech;
        this.speaker.cancel();
        this.set({ phase: "listening" });
      }
      return;
    }
    if (state === "speaking") return;
    const audio = this.recording;
    this.speech = null;
    this.recording = [];
    if (state === "silence") this.rest();
    else void this.answerVoice(audio, rate);
  }

  // ── Acciones ──

  private renew(): AbortSignal {
    this.run.abort();
    this.run = new AbortController();
    this.speech = null;
    return this.run.signal;
  }

  /** Vuelve a la espera y, si venía sonando la canción, la sigue. */
  private rest() {
    this.set({ phase: "idle" });
    if (this.resumeMusic) this.music.resume(FULL_VOLUME);
    this.resumeMusic = false;
  }

  /** Botón Parar: corta lo que Jarvis esté haciendo y también la canción. */
  stop() {
    this.interrupt();
    this.music.stop();
  }

  private interrupt() {
    this.renew();
    this.recording = [];
    this.speaker.cancel();
    this.resumeMusic = false;
    this.set({ phase: "idle" });
  }

  /** Lo que pasa al dar dos aplausos: canción, resumen y a escuchar. */
  async wake() {
    const signal = this.renew();
    this.speaker.cancel();
    this.set({ phase: "greeting", caption: "", notice: null });
    const started = Date.now();
    const briefing = this.coords ? api.briefing(this.coords, signal) : this.locate().then(() => api.briefing(this.coords, signal));
    // Si falla mientras suena la canción, el error se trata más abajo.
    briefing.catch(() => undefined);

    const playing = await this.music.play(FULL_VOLUME, signal);
    if (signal.aborted) return;
    if (playing) await new Promise((resolve) => setTimeout(resolve, Math.max(0, INTRO_MS - (Date.now() - started))));
    if (signal.aborted) return;

    let text: string;
    try {
      const result = await briefing;
      this.set({ briefing: result });
      text = result.spoken;
    } catch (error) {
      if (signal.aborted) return;
      text = "Hola. No he podido preparar el resumen. Prueba de nuevo en un momento.";
      if (error instanceof ApiError) this.set({ notice: { kind: "error", text: error.message } });
    }
    if (signal.aborted) return;

    // iPadOS no deja que una web cambie el volumen, así que ahí se pausa.
    if (this.state.music === "playing") {
      this.resumeMusic = true;
      if (isIPad()) this.music.pause();
      else this.music.volume(LOW_VOLUME);
    }
    this.set({ phase: "speaking", caption: text });
    this.speaker.say(text);
    await this.speaker.finished();
    if (signal.aborted) return;
    if (this.state.active) this.listen();
    else this.rest();
  }

  /** Escucha una frase. La canción se pausa para poder oírte. */
  listen() {
    if (!this.state.active) return;
    this.renew();
    this.speaker.cancel();
    this.recording = [];
    this.resumeMusic ||= this.state.music === "playing";
    this.music.pause();
    this.set({ phase: "listening", notice: null, caption: "" });
  }

  private async answerVoice(audio: Float32Array[], rate: number) {
    const signal = this.renew();
    this.set({ phase: "thinking" });
    try {
      const text = await api.transcribe(encodeWav(audio, rate), signal);
      if (signal.aborted) return;
      if (text) await this.ask(text, true, signal);
      else this.rest();
    } catch (error) {
      if (!signal.aborted) this.failed(error, true);
    }
  }

  /** Mensaje escrito: la respuesta se lee en pantalla, sin voz. */
  async send(text: string) {
    const signal = this.renew();
    this.speaker.cancel();
    try {
      await this.ask(text, false, signal);
    } catch (error) {
      if (!signal.aborted) this.failed(error, false);
    }
  }

  private failed(error: unknown, aloud: boolean) {
    const text = error instanceof ApiError ? error.message : "Algo ha fallado. Prueba de nuevo.";
    this.set({ phase: "idle", notice: { kind: "error", text } });
    this.resumeMusic = false;
    if (aloud) this.speaker.say(text);
  }

  private async ask(text: string, aloud: boolean, signal: AbortSignal) {
    const user: Message = { id: `local-${++this.localId}`, role: "user", content: text };
    const reply: Message = { id: `local-${++this.localId}`, role: "assistant", content: "" };
    this.set({ phase: "thinking", caption: "", notice: null, messages: [...this.state.messages, user] });

    const splitter = new SentenceSplitter();
    const say = (sentences: string[]) => {
      if (!aloud || !sentences.length) return;
      if (this.state.phase === "thinking") this.set({ phase: "speaking" });
      sentences.forEach((sentence) => this.speaker.say(sentence));
    };
    let failure: ApiError | null = null;
    await api.chat(
      text,
      (event) => {
        if (signal.aborted) return;
        if (event.type === "text") {
          reply.content += event.delta;
          const others = this.state.messages.filter((message) => message.id !== reply.id);
          this.set({ messages: [...others, { ...reply }], caption: reply.content });
          say(splitter.push(event.delta));
        } else if (event.type === "memory") this.set({ notice: { kind: "info", text: `Guardado en memoria: ${event.memory.content}` } });
        else if (event.type === "error") failure = new ApiError(event.code, event.message);
      },
      signal,
    );
    if (signal.aborted) return;
    say(splitter.flush());
    if (failure) return this.failed(failure, aloud);
    if (!aloud) return this.set({ phase: "idle" });
    await this.speaker.finished();
    // Tras responder sigue escuchando, para poder conversar sin tocar nada.
    if (!signal.aborted) this.listen();
  }

  async clearConversation() {
    await api.clearMessages();
    this.set({ messages: [], caption: "" });
  }
}
