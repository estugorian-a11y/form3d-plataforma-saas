interface Player {
  playVideo(): void;
  pauseVideo(): void;
  setVolume(volume: number): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
}
interface YouTubeApi {
  Player: new (element: HTMLElement, options: unknown) => Player;
}
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** idle: sin cargar. blocked: el navegador exige un toque. unavailable: no se puede reproducir aquí. */
export type MusicState = "idle" | "ready" | "playing" | "paused" | "blocked" | "unavailable";

let api: Promise<YouTubeApi> | null = null;

function loadApi(): Promise<YouTubeApi> {
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => reject(new Error("YouTube no responde."));
    document.head.append(script);
    setTimeout(() => reject(new Error("YouTube tarda demasiado.")), 12_000);
  }).catch((error: unknown) => {
    api = null;
    throw error;
  });
  return api;
}

/** Reproductor oficial y visible de YouTube. No descarga ni extrae el audio. */
export class Music {
  state: MusicState = "idle";
  private player: Player | null = null;
  private videoId = "";
  private loading: Promise<void> | null = null;
  /** Hasta cuándo rechazar un arranque pedido antes de parar. YouTube tarda en empezar y avisa después. */
  private stoppedUntil = 0;

  constructor(private readonly onChange: (state: MusicState) => void) {}

  private set(state: MusicState) {
    if (this.state === state) return;
    this.state = state;
    this.onChange(state);
  }

  /** Prepara el vídeo dentro de `holder`. Si ya estaba listo, no hace nada. */
  load(holder: HTMLElement, videoId: string): Promise<void> {
    if (this.videoId === videoId && this.loading && this.state !== "unavailable") return this.loading;
    this.player?.destroy();
    this.player = null;
    this.videoId = videoId;
    this.set("idle");
    this.loading = this.create(holder, videoId).catch(() => this.set("unavailable"));
    return this.loading;
  }

  private async create(holder: HTMLElement, videoId: string) {
    const { Player } = await loadApi();
    if (this.videoId !== videoId) return;
    // YouTube sustituye el elemento que recibe, así que no puede ser uno de React.
    const target = document.createElement("div");
    holder.replaceChildren(target);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("El vídeo tarda demasiado.")), 12_000);
      const player: Player = new Player(target, {
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        videoId,
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            clearTimeout(timer);
            this.player = player;
            this.set("ready");
            resolve();
          },
          onStateChange: ({ data }: { data: number }) => {
            if (data === 1 && Date.now() < this.stoppedUntil) this.player?.pauseVideo();
            else if (data === 1) this.set("playing");
            else if (data === 2 || data === 0) this.set("paused");
          },
          onError: () => {
            clearTimeout(timer);
            this.set("unavailable");
            resolve();
          },
        },
      });
    });
  }

  /** Empieza desde el principio. Devuelve si de verdad ha sonado. */
  async play(volume: number, signal: AbortSignal): Promise<boolean> {
    await this.loading;
    if (signal.aborted) return false;
    if (!this.player || this.state === "unavailable") return false;
    this.stoppedUntil = 0;
    this.player.setVolume(volume);
    this.player.seekTo(0, true);
    this.player.playVideo();
    for (let waited = 0; waited < 3000; waited += 100) {
      if (this.is("playing")) return true;
      if (this.is("unavailable")) return false;
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (signal.aborted) return false;
    }
    this.set("blocked");
    return false;
  }

  /** Separado para que TypeScript no dé por fijo un estado que cambia desde los avisos de YouTube. */
  private is(state: MusicState): boolean {
    return this.state === state;
  }

  resume(volume: number) {
    this.stoppedUntil = 0;
    this.player?.setVolume(volume);
    this.player?.playVideo();
  }

  pause() {
    if (this.state === "playing") this.player?.pauseVideo();
  }

  /** Como `pause`, pero también anula un arranque que aún no ha llegado a sonar. */
  stop() {
    this.stoppedUntil = Date.now() + 3000;
    if (this.state !== "unavailable") this.player?.pauseVideo();
  }

  volume(value: number) {
    this.player?.setVolume(value);
  }
}
