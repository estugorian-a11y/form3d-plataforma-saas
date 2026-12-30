import { encodeWav } from "../../src/lib/wav";
import { clap, RATE, silence, syllable } from "../unit/signals";

export const FAKE_PORT = Number(process.env.E2E_FAKE_PORT ?? 4599);
export const OWNER = "persona@example.com";
export const SECRET = "e2e-e2e-e2e-e2e-e2e-e2e-e2e-e2e-e2e";
export const VOICE_AT = 16;

/** Lo que oye el micrófono simulado: dos aplausos a los 3 s y una frase a los 16 s. */
export function voiceTrack(): Buffer {
  const track = silence(30);
  clap(track, 3);
  clap(track, 3.4);
  for (let t = VOICE_AT; t < VOICE_AT + 2; t += 0.3) syllable(track, t);
  // 48 kHz sin convertir: se declara la frecuencia de salida para conservar los agudos de los aplausos.
  const wav = Buffer.from(encodeWav([track], 16_000));
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  return wav;
}
