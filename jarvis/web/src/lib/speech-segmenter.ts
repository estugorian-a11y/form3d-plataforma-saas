export type SpeechState = "waiting" | "speaking" | "ended" | "silence";

const HOP_SECONDS = 0.02;
const START_SECONDS = 0.1;
const END_SECONDS = 1.1;
const GIVE_UP_SECONDS = 7;
const MAX_SECONDS = 30;
const MARGIN_DB = 10;
const MIN_LEVEL_DB = -50;

/** Decide cuándo empieza y termina de hablar una persona, según el volumen sobre el ruido ambiente. */
export class SpeechSegmenter {
  state: SpeechState = "waiting";
  private readonly hop: number;
  private filled = 0;
  private energy = 0;
  private time = 0;
  private floor = -45;
  private voiced = 0;
  private quiet = 0;

  constructor(private readonly sampleRate: number) {
    this.hop = Math.round(sampleRate * HOP_SECONDS);
  }

  process(samples: Float32Array): SpeechState {
    for (const sample of samples) {
      this.energy += sample * sample;
      if (++this.filled < this.hop) continue;
      this.step(10 * Math.log10(this.energy / this.hop + 1e-12));
      this.filled = 0;
      this.energy = 0;
    }
    return this.state;
  }

  private step(level: number) {
    if (this.state === "ended" || this.state === "silence") return;
    const seconds = this.hop / this.sampleRate;
    this.time += seconds;
    const active = level > Math.max(this.floor + MARGIN_DB, MIN_LEVEL_DB);
    this.floor = level < this.floor ? this.floor + (level - this.floor) * 0.3 : this.floor + 3 * seconds;
    this.voiced = active ? this.voiced + seconds : Math.max(0, this.voiced - seconds / 2);
    this.quiet = active ? 0 : this.quiet + seconds;

    if (this.state === "waiting") {
      if (this.voiced >= START_SECONDS) this.state = "speaking";
      else if (this.time >= GIVE_UP_SECONDS) this.state = "silence";
    } else if (this.quiet >= END_SECONDS || this.time >= MAX_SECONDS) {
      this.state = "ended";
    }
  }
}
