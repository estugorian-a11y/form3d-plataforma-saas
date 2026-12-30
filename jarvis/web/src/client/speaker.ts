import { speakable } from "@/lib/sentences";

/** Voz del sistema. Encola frases y avisa cuando ha terminado con todas. */
export class Speaker {
  voiceURI = "";
  rate = 1;
  private pending = new Set<SpeechSynthesisUtterance>();
  private waiting: (() => void)[] = [];

  static supported(): boolean {
    return typeof speechSynthesis !== "undefined";
  }

  static voices(): SpeechSynthesisVoice[] {
    if (!Speaker.supported()) return [];
    return speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("es"));
  }

  /** iPadOS solo deja hablar después de que un toque haya iniciado una locución. */
  unlock() {
    if (!Speaker.supported()) return;
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    speechSynthesis.speak(silent);
  }

  say(text: string) {
    const clean = speakable(text);
    if (!clean || !Speaker.supported()) return;
    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = Speaker.voices();
    const voice = voices.find((item) => item.voiceURI === this.voiceURI) ?? voices.find((item) => item.localService) ?? voices[0];
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "es-ES";
    utterance.rate = this.rate;

    // Algunos navegadores no avisan del final. El límite evita que Jarvis se quede mudo para siempre.
    const finish = () => {
      clearTimeout(timer);
      if (this.pending.delete(utterance) && !this.pending.size) this.waiting.splice(0).forEach((resolve) => resolve());
    };
    const queued = [...this.pending].reduce((sum, item) => sum + item.text.length, 0);
    const timer = setTimeout(finish, 6000 + ((queued + clean.length) * 130) / this.rate);
    utterance.onend = finish;
    utterance.onerror = finish;
    this.pending.add(utterance);
    speechSynthesis.speak(utterance);
  }

  /** Se cumple cuando no queda nada por decir. */
  finished(): Promise<void> {
    return this.pending.size ? new Promise((resolve) => this.waiting.push(resolve)) : Promise.resolve();
  }

  cancel() {
    this.pending.clear();
    this.waiting.splice(0).forEach((resolve) => resolve());
    if (Speaker.supported()) speechSynthesis.cancel();
  }
}
