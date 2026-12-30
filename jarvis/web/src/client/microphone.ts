export class MicrophoneError extends Error {}

/** Una sola captura para todo: aplausos, voz y animación. */
export class Microphone {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;

  constructor(private readonly onBlock: (samples: Float32Array, sampleRate: number) => void, private readonly onLost: () => void) {}

  /** Debe llamarse desde un toque o clic: iPadOS lo exige para el audio. */
  async start(): Promise<void> {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new MicrophoneError("Este navegador no permite usar el micrófono.");
    const context = new AudioContext();
    try {
      // La supresión de ruido borraría los aplausos. La cancelación de eco evita que Jarvis se oiga a sí mismo.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      await context.audioWorklet.addModule("/capture-worklet.js");
      const node = new AudioWorkletNode(context, "capture", { numberOfOutputs: 0 });
      node.port.onmessage = (event: MessageEvent<Float32Array>) => this.onBlock(event.data, context.sampleRate);
      context.createMediaStreamSource(this.stream).connect(node);
      await context.resume();
      this.context = context;
      this.stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        this.stop();
        this.onLost();
      });
    } catch (error) {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.stream = null;
      void context.close();
      const name = (error as DOMException).name;
      if (name === "NotAllowedError") throw new MicrophoneError("No tengo permiso para usar el micrófono. Actívalo en los ajustes del navegador para esta web.");
      if (name === "NotFoundError") throw new MicrophoneError("No encuentro ningún micrófono.");
      throw new MicrophoneError("No he podido encender el micrófono. Cierra otras apps que lo usen y prueba de nuevo.");
    }
  }

  /** iPadOS pausa el audio al cambiar de app. */
  resume() {
    if (this.context && this.context.state !== "running") void this.context.resume().catch(() => undefined);
  }

  stop() {
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.context?.close();
    this.stream = null;
    this.context = null;
  }
}
