/** Señales generadas para probar el detector. No sustituyen a la prueba con aplausos reales. */
export const RATE = 48_000;

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return (state / 2 ** 32) * 2 - 1;
  };
}

export function silence(seconds: number, noise = 0.001, seed = 7): Float32Array {
  const next = random(seed);
  return Float32Array.from({ length: Math.round(seconds * RATE) }, () => next() * noise);
}

function add(target: Float32Array, at: number, seconds: number, sample: (t: number) => number) {
  const start = Math.round(at * RATE);
  for (let i = 0; i < seconds * RATE && start + i < target.length; i++) target[start + i]! += sample(i / RATE);
}

/** Ráfaga de banda ancha con ataque de 1 ms y caída rápida, más una cola de sala. */
export function clap(target: Float32Array, at: number, level = 0.6) {
  const next = random(Math.round(at * 1000) + 3);
  let smooth = 0;
  add(target, at, 0.3, (t) => {
    smooth = smooth * 0.6 + next() * 0.4;
    const body = Math.min(1, t / 0.001) * Math.exp(-t / 0.012);
    return smooth * 2 * level * (body + 0.06 * Math.exp(-t / 0.09));
  });
}

/** Golpe grave: puerta o mesa. */
export function thump(target: Float32Array, at: number, level = 0.7) {
  add(target, at, 0.3, (t) => level * Math.min(1, t / 0.002) * Math.exp(-t / 0.05) * Math.sin(2 * Math.PI * 85 * t));
}

/** Tecla: aguda y floja. */
export function key(target: Float32Array, at: number, level = 0.03) {
  const next = random(Math.round(at * 1000) + 11);
  add(target, at, 0.05, (t) => level * next() * Math.exp(-t / 0.008));
}

/** Sílaba sonora: armónicos de 140 Hz con envolvente lenta. */
export function syllable(target: Float32Array, at: number, seconds = 0.22, level = 0.25) {
  add(target, at, seconds, (t) => {
    let sum = 0;
    for (let h = 1; h <= 12; h++) sum += Math.sin(2 * Math.PI * 140 * h * t) / h;
    return level * Math.sin((Math.PI * t) / seconds) * sum;
  });
}
