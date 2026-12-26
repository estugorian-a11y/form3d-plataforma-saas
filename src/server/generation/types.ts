export type GenerationUpdate =
  | { status: "running" }
  | { status: "succeeded"; glb: Uint8Array; stats: { size: [number, number, number]; triangles: number; parts: number } }
  | { status: "failed"; reason: string };

/**
 * A text-to-3D service such as Meshy, Tripo or Rodin. To connect one, implement this interface,
 * add it to the registry in index.ts, and read its key from the environment. Jobs, limits, storage
 * and the interface already work against it.
 */
export interface GenerationProvider {
  id: string;
  name: string;
  /** True for providers that return stand-in content. The interface labels their results. */
  test: boolean;
  start(prompt: string): Promise<{ jobId: string }>;
  poll(jobId: string, prompt: string): Promise<GenerationUpdate>;
}
