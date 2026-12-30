export const WAV_RATE = 16_000;

/** Une bloques PCM y los convierte a WAV mono de 16 bits y 16 kHz, el formato con el que trabaja la transcripción. */
export function encodeWav(chunks: Float32Array[], sampleRate: number): ArrayBuffer {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const input = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    input.set(chunk, offset);
    offset += chunk.length;
  }

  const ratio = Math.max(1, sampleRate / WAV_RATE);
  const length = Math.floor(total / ratio);
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  const rate = Math.round(sampleRate / ratio);
  text(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 2, true);

  for (let i = 0; i < length; i++) {
    // Promediar el tramo evita que los agudos se conviertan en ruido al bajar la frecuencia.
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.min(total, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j]!;
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 32_768 : sample * 32_767, true);
  }
  return buffer;
}
