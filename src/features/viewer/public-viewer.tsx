"use client";

import { useCallback, useEffect, useMemo } from "react";
import { brand } from "@/lib/brand";
import { ProductViewer, type ViewerEvent, type ViewerSummary, type ViewerVariant } from "./product-viewer";
import type { SceneDocument } from "../scene/document/schema";
import type { LengthUnit } from "../scene/units";

interface Props {
  token: string;
  name: string;
  document: SceneDocument;
  variants: ViewerVariant[];
  unit: LengthUnit;
  allowMaterials: boolean;
  allowOptions: boolean;
  embed?: boolean;
}

/** Connects the viewer to a share link: files, usage events and, when embedded, the page around it. */
export function PublicViewer({ token, embed = false, ...viewer }: Props) {
  const resolveAsset = useMemo(() => (id: string) => `/api/public/v/${token}/files/${id}`, [token]);
  const send = useCallback(
    (event: ViewerEvent | { type: "CONVERSION"; label?: string; value?: number }) => {
      const body = JSON.stringify({ token, ...event });
      // Losing an event must never disturb whoever is looking at the product.
      void fetch("/api/public/events", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => undefined);
    },
    [token],
  );
  const post = useCallback(
    (type: "ready" | "change", detail: object = {}) => {
      if (embed && window.parent !== window) window.parent.postMessage({ source: brand.embedPrefix, token, type, detail }, "*");
    },
    [embed, token],
  );

  useEffect(() => {
    if (!embed) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; label?: unknown; value?: unknown } | null;
      if (event.source !== window.parent || data?.source !== brand.embedPrefix || data.type !== "conversion") return;
      send({
        type: "CONVERSION",
        label: typeof data.label === "string" ? data.label.slice(0, 120) : undefined,
        value: typeof data.value === "number" && data.value >= 0 ? data.value : undefined,
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [embed, send]);

  const onEvent = useCallback(
    (event: ViewerEvent) => {
      send(event);
      if (event.type === "MODEL_VIEW") post("ready");
    },
    [send, post],
  );
  const onChange = useCallback((summary: ViewerSummary) => post("change", summary), [post]);

  return <ProductViewer {...viewer} bare={embed} resolveAsset={resolveAsset} onEvent={onEvent} onChange={onChange} />;
}
