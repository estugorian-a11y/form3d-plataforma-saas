const HOP_SECONDS = 0.005;
const MIN_GAP = 0.15;
const MAX_GAP = 0.8;
/** Tiempo mínimo sin un tercer golpe antes de dar por buena la pareja. */
const CONFIRM = 0.45;
const COOLDOWN = 10;
/** Un aplauso ya ha caído mucho pasado este tiempo; una voz, no. */
const DECAY_CHECK = 0.09;
const DECAY_DB = 9;
const RISE_DB = 12;
const FLOOR_MARGIN_DB = 15;
/** Frecuencia media (RMS) mínima. Separa los aplausos de la voz y de los golpes graves. */
const MIN_FREQUENCY = 900;

const toDb = (energy: number) => 10 * Math.log10(energy + 1e-12);

/**
 * Reconoce exactamente dos aplausos en audio PCM. No guarda audio: solo niveles de los últimos milisegundos.
 *
 * Un golpe cuenta si sube de repente, supera el ruido ambiente, es agudo y cae enseguida. Los golpes se agrupan, y solo
 * un grupo de dos, con la separación justa y silencio después, activa el detector.
 */
export class ClapDetector {
  private readonly hop: number;
  private readonly minLevel: number;
  private buffer: Float32Array;
  private filled = 0;
  private previousSample = 0;
  private time = 0;
  private floor = -60;
  private recent: number[] = [];
  private candidate: { at: number; peak: number } | null = null;
  private group: number[] = [];
  private lastFired = -Infinity;

  /** `sensitivity` va de 0 (solo aplausos fuertes) a 1. */
  constructor(private readonly sampleRate: number, sensitivity = 0.5) {
    this.hop = Math.max(16, Math.round(sampleRate * HOP_SECONDS));
    this.buffer = new Float32Array(this.hop);
    this.minLevel = -18 - 20 * Math.min(1, Math.max(0, sensitivity));
  }

  /** Olvida golpes pendientes. Se llama al dejar de escuchar. Conserva la pausa entre activaciones. */
  reset() {
    this.filled = 0;
    this.recent = [];
    this.candidate = null;
    this.group = [];
  }

  /** Devuelve true en el bloque en que se confirma el doble aplauso. */
  process(samples: Float32Array): boolean {
    let fired = false;
    for (const sample of samples) {
      this.buffer[this.filled++] = sample;
      if (this.filled === this.hop) {
        this.filled = 0;
        fired = this.step() || fired;
      }
    }
    return fired;
  }

  private step(): boolean {
    let energy = 0;
    let difference = 0;
    let previous = this.previousSample;
    for (const sample of this.buffer) {
      energy += sample * sample;
      difference += (sample - previous) ** 2;
      previous = sample;
    }
    this.previousSample = previous;
    this.time += this.hop / this.sampleRate;

    const level = toDb(energy / this.hop);
    const frequency = energy > 0 ? (Math.sqrt(difference / energy) * this.sampleRate) / (2 * Math.PI) : 0;
    const before = this.recent.length ? Math.max(...this.recent) : level;
    this.trackCandidate(level, frequency, before);

    // El ruido ambiente baja rápido y sube despacio, para que un aplauso no lo altere.
    this.floor += (level - this.floor) * (level < this.floor ? 0.2 : 0.004);
    this.recent.push(level);
    if (this.recent.length > 8) this.recent.shift();
    return this.settle();
  }

  private trackCandidate(level: number, frequency: number, before: number) {
    if (this.candidate) {
      this.candidate.peak = Math.max(this.candidate.peak, level);
      if (this.time - this.candidate.at < DECAY_CHECK) return;
      if (level <= this.candidate.peak - DECAY_DB) this.group.push(this.candidate.at);
      this.candidate = null;
      return;
    }
    const loud = level > this.minLevel && level > this.floor + FLOOR_MARGIN_DB;
    if (loud && level > before + RISE_DB && frequency > MIN_FREQUENCY) this.candidate = { at: this.time, peak: level };
  }

  private settle(): boolean {
    if (!this.group.length || this.candidate) return false;
    const [first, second] = this.group;
    const gap = second === undefined ? 0 : second - first!;
    const quiet = this.time - this.group.at(-1)!;
    // Una pareja lenta espera un poco más que su propio ritmo, para distinguirla de un aplauso continuo.
    if (quiet < (this.group.length === 2 ? Math.max(CONFIRM, gap * 1.25) : MAX_GAP + 0.05)) return false;
    const valid = this.group.length === 2 && gap >= MIN_GAP && gap <= MAX_GAP;
    this.group = [];
    if (!valid || this.time - this.lastFired < COOLDOWN) return false;
    this.lastFired = this.time;
    return true;
  }
}
