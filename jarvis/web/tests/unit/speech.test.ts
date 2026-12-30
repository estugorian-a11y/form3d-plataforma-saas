import { describe, expect, it } from "vitest";
import { SpeechSegmenter } from "@/lib/speech-segmenter";
import { encodeWav } from "@/lib/wav";
import { SentenceSplitter, speakable } from "@/lib/sentences";
import { RATE, silence, syllable } from "./signals";

function run(signal: Float32Array) {
  const segmenter = new SpeechSegmenter(RATE);
  const states: { state: string; at: number }[] = [];
  for (let i = 0; i < signal.length; i += 512) {
    const state = segmenter.process(signal.subarray(i, i + 512));
    if (states.at(-1)?.state !== state) states.push({ state, at: i / RATE });
    if (state === "ended" || state === "silence") break;
  }
  return states;
}

describe("SpeechSegmenter", () => {
  it("detecta el principio y el final de una frase con pausas cortas", () => {
    const signal = silence(8, 0.004);
    for (const t of [1, 1.3, 1.6, 2.3, 2.6]) syllable(signal, t);
    const states = run(signal);
    expect(states.map((s) => s.state)).toEqual(["waiting", "speaking", "ended"]);
    expect(states[2]!.at).toBeGreaterThan(3.5);
    expect(states[2]!.at).toBeLessThan(4.6);
  });

  it("se rinde si nadie habla", () => {
    const states = run(silence(9, 0.01));
    expect(states.map((s) => s.state)).toEqual(["waiting", "silence"]);
  });

  it("corta a los 30 s", () => {
    const signal = silence(34);
    for (let t = 0.5; t < 33; t += 0.25) syllable(signal, t);
    const last = run(signal).at(-1)!;
    expect(last.state).toBe("ended");
    expect(last.at).toBeLessThan(31.5);
  });
});

describe("encodeWav", () => {
  it("produce WAV mono de 16 bits a 16 kHz", () => {
    const buffer = encodeWav([new Float32Array(RATE / 2).fill(0.5), new Float32Array(RATE / 2).fill(-2)], RATE);
    const view = new DataView(buffer);
    const text = (at: number) => String.fromCharCode(...new Uint8Array(buffer, at, 4));
    expect([text(0), text(8), text(36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(40, true)).toBe(32_000);
    expect(buffer.byteLength).toBe(44 + 32_000);
    expect(view.getInt16(44 + 200, true)).toBeCloseTo(16_383, -1);
    expect(view.getInt16(44 + 31_000, true)).toBe(-32_768);
  });
});

describe("frases para la voz", () => {
  it("entrega frases completas según llegan", () => {
    const splitter = new SentenceSplitter();
    expect(splitter.push("Hola. Hoy hay 21,5")).toEqual(["Hola."]);
    expect(splitter.push(" grados. ¿Sal")).toEqual(["Hoy hay 21,5 grados."]);
    expect(splitter.push("imos?")).toEqual([]);
    expect(splitter.flush()).toEqual(["¿Salimos?"]);
    expect(splitter.flush()).toEqual([]);
  });

  it("no lee en voz alta el formato ni las direcciones", () => {
    expect(speakable("**Hola**, mira [la web](https://x.com/a) y `esto`:\n- uno\n# Dos")).toBe("Hola, mira la web y esto: uno Dos");
    expect(speakable("Ve a https://example.com/largo ahora")).toBe("Ve a un enlace ahora");
  });
});
