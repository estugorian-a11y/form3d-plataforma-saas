import { describe, expect, it } from "vitest";
import { ClapDetector } from "@/lib/clap-detector";
import { clap, key, RATE, silence, syllable, thump } from "./signals";

function hits(signal: Float32Array, chunk = 512, detector = new ClapDetector(RATE)): number[] {
  const times: number[] = [];
  for (let i = 0; i < signal.length; i += chunk) {
    if (detector.process(signal.subarray(i, i + chunk))) times.push((i + chunk) / RATE);
  }
  return times;
}

describe("ClapDetector", () => {
  it.each([0.2, 0.4, 0.75])("se activa con dos aplausos separados %s s", (gap) => {
    const signal = silence(4);
    clap(signal, 1);
    clap(signal, 1 + gap);
    expect(hits(signal)).toHaveLength(1);
  });

  it("se activa con ruido de fondo y aplausos más flojos", () => {
    const signal = silence(4, 0.02);
    clap(signal, 1.5, 0.3);
    clap(signal, 1.9, 0.25);
    expect(hits(signal)).toHaveLength(1);
  });

  it("da lo mismo con cualquier tamaño de bloque", () => {
    const signal = silence(4);
    clap(signal, 1);
    clap(signal, 1.4);
    for (const chunk of [128, 333, 1024, 4096]) expect(hits(signal, chunk)).toHaveLength(1);
  });

  it("ignora un solo aplauso", () => {
    const signal = silence(4);
    clap(signal, 1);
    expect(hits(signal)).toEqual([]);
  });

  it.each([0.1, 1.0])("ignora dos aplausos separados %s s", (gap) => {
    const signal = silence(4);
    clap(signal, 1);
    clap(signal, 1 + gap);
    expect(hits(signal)).toEqual([]);
  });

  it.each([0.18, 0.3, 0.5, 0.7])("ignora un aplauso continuo cada %s s", (gap) => {
    const signal = silence(8);
    for (let t = 1; t < 6; t += gap) clap(signal, t);
    expect(hits(signal)).toEqual([]);
  });

  it("ignora la voz", () => {
    const signal = silence(6);
    for (let t = 0.5; t < 5; t += 0.35) syllable(signal, t);
    expect(hits(signal)).toEqual([]);
  });

  it("ignora dos teclas y dos golpes graves", () => {
    const keys = silence(3);
    key(keys, 1);
    key(keys, 1.3);
    expect(hits(keys)).toEqual([]);
    const door = silence(3);
    thump(door, 1);
    thump(door, 1.4);
    expect(hits(door)).toEqual([]);
  });

  it("espera 10 s entre activaciones", () => {
    const signal = silence(16);
    for (const t of [1, 6, 13]) {
      clap(signal, t);
      clap(signal, t + 0.4);
    }
    const times = hits(signal);
    expect(times).toHaveLength(2);
    expect(times[1]).toBeGreaterThan(13);
  });

  it("con menos sensibilidad exige aplausos más fuertes", () => {
    const signal = silence(4);
    clap(signal, 1, 0.12);
    clap(signal, 1.4, 0.12);
    expect(hits(signal, 512, new ClapDetector(RATE, 0))).toEqual([]);
    expect(hits(signal, 512, new ClapDetector(RATE, 1))).toHaveLength(1);
  });

  it("olvida el primer aplauso al reiniciarse", () => {
    const detector = new ClapDetector(RATE);
    const first = silence(1.2);
    clap(first, 1);
    detector.process(first);
    detector.reset();
    const second = silence(2);
    clap(second, 0.2);
    expect(hits(second, 512, detector)).toEqual([]);
  });
});
