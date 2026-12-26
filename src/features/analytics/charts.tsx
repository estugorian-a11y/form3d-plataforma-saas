"use client";

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatNumber } from "@/utils/format";

const WIDTH = 760;
const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 36 };

/** Rounds the top of the axis to a value people count in. */
function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * power).find((candidate) => candidate >= value)!;
}

const label = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** Daily views, with a crosshair that follows the pointer or the arrow keys, and the same data as a table. */
export function ViewsChart({ days }: { days: { date: string; views: number }[] }) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.map((day) => day.views)));
  const x = (i: number) => PAD.left + (i / Math.max(1, days.length - 1)) * (WIDTH - PAD.left - PAD.right);
  const y = (value: number) => HEIGHT - PAD.bottom - (value / max) * (HEIGHT - PAD.top - PAD.bottom);
  const line = days.map((day, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(day.views).toFixed(1)}`).join("");
  const ticks = [0, max / 2, max];
  const step = Math.ceil(days.length / 6);

  const follow = (event: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect();
    const position = ((event.clientX - box.left) / box.width) * WIDTH;
    const index = Math.round(((position - PAD.left) / (WIDTH - PAD.left - PAD.right)) * (days.length - 1));
    setActive(Math.min(days.length - 1, Math.max(0, index)));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!move) return;
    event.preventDefault();
    setActive((current) => Math.min(days.length - 1, Math.max(0, (current ?? days.length - 1) + move)));
  };
  const day = active === null ? null : days[active]!;

  return (
    <figure>
      <div className="relative">
        <svg
          ref={svg}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-labelledby={id}
          tabIndex={0}
          onPointerMove={follow}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive(days.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          className="w-full rounded-md"
        >
          <title id={id}>Model views per day</title>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--line)" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)">
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          {days.map((item, i) =>
            i % step === 0 ? (
              <text key={item.date} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} fontSize={11} fill="var(--ink-3)">
                {label(item.date)}
              </text>
            ) : null,
          )}
          <path d={`${line}L${x(days.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="var(--chart)" opacity={0.09} />
          <path d={line} fill="none" stroke="var(--chart)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {day && active !== null && (
            <>
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--ink-3)" />
              <circle cx={x(active)} cy={y(day.views)} r={5} fill="var(--chart)" stroke="var(--surface)" strokeWidth={2} />
            </>
          )}
        </svg>
        {day && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-md bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-surface shadow-pop"
            style={{ left: `${Math.min(92, Math.max(8, (x(active) / WIDTH) * 100))}%` }}
          >
            <span className="font-semibold">{formatNumber(day.views)}</span> {day.views === 1 ? "view" : "views"}
            <span className="ml-2 opacity-70">{label(day.date)}</span>
          </div>
        )}
      </div>
      <details className="mt-2 text-xs text-ink-3">
        <summary className="w-fit rounded hover:text-ink">Show as table</summary>
        <div className="scroll-thin mt-2 max-h-56 overflow-y-auto">
          <table className="w-60 text-left">
            <thead>
              <tr>
                <th className="py-1 font-normal">Day</th>
                <th className="py-1 text-right font-normal">Views</th>
              </tr>
            </thead>
            <tbody className="text-ink-2">
              {days.map((item) => (
                <tr key={item.date} className="border-t border-line">
                  <td className="py-1">{label(item.date)}</td>
                  <td className="py-1 text-right">{formatNumber(item.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Ranked counts. Every value is printed, so no tooltip is needed. */
export function RankedBars({ title, items, empty }: { title: string; items: { label: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <section>
      <h2 className="heading mb-3 text-base">{title}</h2>
      {items.length ? (
        <ol className="grid gap-3">
          {items.map((item) => (
            <li key={item.label}>
              <div className="flex justify-between gap-4">
                <span className="truncate">{item.label}</span>
                <span className="text-ink-2">{formatNumber(item.count)}</span>
              </div>
              <div className="mt-1 h-1.5">
                <div className="h-full rounded-r-sm bg-[var(--chart)]" style={{ width: `${Math.max(1, (item.count / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-ink-3">{empty}</p>
      )}
    </section>
  );
}
