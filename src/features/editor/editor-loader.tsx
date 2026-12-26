"use client";

import dynamic from "next/dynamic";
import { Mark } from "@/components/brand/logo";

/** The editor and Three.js are only downloaded here, after the page itself is visible. */
export const EditorLoader = dynamic(() => import("./editor").then((m) => m.Editor), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid h-dvh place-items-center bg-[#e4e7e8]">
      <div className="flex animate-shimmer flex-col items-center gap-3 text-[#485254]">
        <Mark className="size-8 text-[#0d5661]" />
        Opening the editor…
      </div>
    </div>
  ),
});
