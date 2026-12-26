"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { cn } from "@/utils/cn";
import type { Viewport as ViewportType } from "../scene/render/viewport";

const Viewport = dynamic(() => import("../scene/render/viewport").then((m) => m.Viewport), { ssr: false });

/** Whether an element is on or near the screen. */
export function useNearby<T extends Element>(margin = "300px") {
  const ref = useRef<T>(null);
  const [state, setState] = useState({ near: false, visible: false });
  useEffect(() => {
    if (!ref.current) return;
    const near = new IntersectionObserver(([entry]) => setState((s) => ({ ...s, near: entry!.isIntersecting })), { rootMargin: margin });
    const visible = new IntersectionObserver(([entry]) => setState((s) => ({ ...s, visible: entry!.isIntersecting })));
    near.observe(ref.current);
    visible.observe(ref.current);
    return () => {
      near.disconnect();
      visible.disconnect();
    };
  }, [margin]);
  return [ref, state] as const;
}

type Props = Omit<ComponentProps<typeof ViewportType>, "className"> & { className?: string; poster?: string; moving?: boolean };

/** Loads the 3D view when it is about to be seen and releases it afterwards, so a long page never holds several WebGL contexts. */
export function LazyStage({ className, poster, moving = false, onReady, ...viewport }: Props) {
  const [ref, { near, visible }] = useNearby<HTMLDivElement>();
  const [ready, setReady] = useState(false);
  const [mounted, setMounted] = useState(near);
  if (mounted !== near) {
    setMounted(near);
    if (!near) setReady(false);
  }
  return (
    <div ref={ref} className={cn("relative", className)}>
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element -- replaced by the live view once it is ready
        <img src={poster} alt="" className={cn("pointer-events-none absolute inset-0 m-auto max-h-full w-full object-contain transition-opacity duration-500", ready && "opacity-0")} />
      )}
      {near && (
        <div className={cn("absolute inset-0 transition-opacity duration-500 [&_canvas]:touch-pan-y!", ready ? "opacity-100" : "opacity-0")}>
          <Viewport
            {...viewport}
            className="h-full"
            enableZoom={false}
            enablePan={false}
            maxDpr={1.75}
            frameloop={!visible ? "never" : moving ? "always" : "demand"}
            onReady={() => {
              setReady(true);
              onReady?.();
            }}
          />
        </div>
      )}
    </div>
  );
}
