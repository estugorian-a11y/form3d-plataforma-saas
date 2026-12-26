import type { ModelStats } from "@/server/services/library";
import { ModelFileError } from "./read-model-error";
import type { OptimizeOptions, OptimizeReply } from "./optimize.worker";

export type { OptimizeOptions };

/**
 * Shrinks a GLB on this device. The work runs in a worker for two reasons: it can take seconds, and one of the libraries
 * compiles code at run time, which the page's content security policy rightly forbids. A worker has no access to the page.
 */
export function optimizeGlb(input: Uint8Array, options: OptimizeOptions): Promise<{ glb: Uint8Array; triangles: number }> {
  const worker = new Worker(new URL("./optimize.worker.ts", import.meta.url), { type: "module" });
  return new Promise<{ glb: Uint8Array; triangles: number }>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<OptimizeReply>) => (data.ok ? resolve(data) : reject(data.unsupported ? new ModelFileError("This model is already compressed in a way that cannot be optimised further.") : new Error(data.message)));
    worker.onerror = (event) => reject(new Error(event.message || "The worker could not start."));
    worker.postMessage({ input, options });
  }).finally(() => worker.terminate());
}

export const statsAfter = (stats: ModelStats, triangles: number): ModelStats => ({ ...stats, triangles });
