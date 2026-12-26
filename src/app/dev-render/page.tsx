"use client";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { createDocument, createTemplateObject } from "@/features/scene/document/create";
import { setParam } from "@/features/scene/document/operations";
const Viewport = dynamic(() => import("@/features/scene/render/viewport").then((m) => m.Viewport), { ssr: false });
function Inner() {
  const q = useSearchParams();
  const [ready, setReady] = useState(false);
  const doc = useMemo(() => {
    const o = createTemplateObject(q.get("t") ?? "sofa");
    const p = JSON.parse(q.get("p") ?? "{}") as Record<string, string>;
    for (const [k, v] of Object.entries(p)) setParam(o, k, v);
    const d = createDocument([o]);
    d.lighting.environment = (q.get("env") as "studio") ?? "studio";
    d.rendering.ambientOcclusion = q.get("ao") === "1";
    return d;
  }, [q]);
  return <div data-ready={ready} style={{ height: "100vh" }}><Viewport className="h-full" label="x" document={doc} onReady={() => setReady(true)} /></div>;
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
