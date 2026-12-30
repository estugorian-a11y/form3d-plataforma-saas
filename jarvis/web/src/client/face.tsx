"use client";

import { useEffect, useRef } from "react";
import type { JarvisController, Phase } from "./controller";

const BARS = 56;

/** Altura de cada barra, de 0 a 1, según lo que esté haciendo Jarvis. */
function height(phase: Phase, active: boolean, level: number, index: number, seconds: number): number {
  const wave = (speed: number, spread: number) => (Math.sin(seconds * speed + index * spread) + 1) / 2;
  if (phase === "listening") return 0.08 + level * (0.35 + 0.65 * wave(9, 0.9));
  if (phase === "speaking") return 0.12 + 0.55 * wave(7, 0.55) * wave(3.1, 1.7);
  if (phase === "greeting") return 0.1 + 0.9 * Math.pow(wave(4.9, 0), 6) * (0.5 + 0.5 * wave(2, 2.4));
  if (phase === "thinking") return 0.06 + 0.5 * Math.pow(wave(4, (Math.PI * 2) / BARS), 8);
  return active ? 0.06 + 0.05 * wave(1.4, 0.4) + level * 0.25 : 0.05;
}

/** Jarvis: un visor negro con dos ojos y un aro de barras que se mueven con la voz. */
export function Face({ controller, phase, active }: { controller: JarvisController; phase: Phase; active: boolean }) {
  const bars = useRef<SVGGElement>(null);

  useEffect(() => {
    const lines = [...(bars.current?.children ?? [])] as SVGLineElement[];
    const draw = (seconds: number) =>
      lines.forEach((line, index) => {
        const angle = (index / BARS) * Math.PI * 2 - Math.PI / 2;
        const outer = 132 + 62 * Math.min(1, height(phase, active, controller.level, index, seconds));
        line.setAttribute("x2", (200 + Math.cos(angle) * outer).toFixed(1));
        line.setAttribute("y2", (200 + Math.sin(angle) * outer).toFixed(1));
      });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(0);
      return;
    }
    let frame = requestAnimationFrame(function tick(now) {
      draw(now / 1000);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [controller, phase, active]);

  return (
    <svg className="face" viewBox="0 0 400 400" data-phase={active || phase !== "idle" ? phase : "off"} aria-hidden="true">
      <g ref={bars} className="face-bars">
        {Array.from({ length: BARS }, (_, index) => {
          const angle = (index / BARS) * Math.PI * 2 - Math.PI / 2;
          const point = (radius: number) => ({ x: (200 + Math.cos(angle) * radius).toFixed(1), y: (200 + Math.sin(angle) * radius).toFixed(1) });
          return <line key={index} x1={point(128).x} y1={point(128).y} x2={point(135).x} y2={point(135).y} />;
        })}
      </g>
      <circle className="face-head" cx="200" cy="200" r="112" />
      <rect className="face-visor" x="112" y="152" width="176" height="92" rx="46" />
      <g className="face-eyes">
        <rect className="face-eye" x="160" y="176" width="18" height="44" rx="9" />
        <rect className="face-eye" x="222" y="176" width="18" height="44" rx="9" />
      </g>
    </svg>
  );
}
