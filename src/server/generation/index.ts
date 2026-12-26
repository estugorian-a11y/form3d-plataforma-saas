import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/db/client";
import { env } from "@/lib/env";
import { AppError, notFound } from "@/lib/result";
import { assertCan, type Actor } from "../authz";
import { rateLimit } from "../rate-limit";
import { createModel } from "../services/library";
import { storage } from "../storage";
import { GLB_TYPE, validateGlb } from "../storage/validate";
import type { GenerationProvider } from "./types";

/** Providers by the value of GENERATION_PROVIDER. Loaded on demand so that unused ones cost nothing. */
const REGISTRY: Record<string, () => Promise<GenerationProvider>> = {
  test: async () => (await import("./test-provider")).testProvider,
};

export async function generationProvider(): Promise<GenerationProvider | null> {
  const load = REGISTRY[env().GENERATION_PROVIDER ?? ""];
  return load ? load() : null;
}

export async function generationStatus(): Promise<{ configured: boolean; name: string | null; test: boolean }> {
  const provider = await generationProvider();
  return { configured: Boolean(provider), name: provider?.name ?? null, test: provider?.test ?? false };
}

export const generateSchema = z.object({ prompt: z.string().trim().min(3, "Describe the product.").max(600, "Use up to 600 characters.") });

/** Starts a generation job. The result arrives through `checkGeneration`. */
export async function generate3DModel(actor: Actor, input: z.output<typeof generateSchema>): Promise<{ jobId: string }> {
  assertCan(actor, "library:write");
  const provider = await generationProvider();
  if (!provider) throw new AppError("UNAVAILABLE", "No 3D generation service is connected to this deployment.");
  await rateLimit(`generate:${actor.workspaceId}`, 20, 3600);
  const { jobId: providerJobId } = await provider.start(input.prompt);
  const job = await db.generationJob.create({
    data: { workspaceId: actor.workspaceId, provider: provider.id, providerJobId, prompt: input.prompt, status: "RUNNING", createdById: actor.userId },
  });
  return { jobId: job.id };
}

export async function checkGeneration(actor: Actor, jobId: string): Promise<{ status: "RUNNING" | "SUCCEEDED" | "FAILED" | "QUEUED"; modelId: string | null; error: string | null }> {
  const job = await db.generationJob.findFirst({ where: { id: jobId, workspaceId: actor.workspaceId } });
  if (!job) throw notFound("job");
  const provider = await generationProvider();
  if (job.status !== "RUNNING") return { status: job.status, modelId: job.modelId, error: job.error };
  if (!provider || provider.id !== job.provider || !job.providerJobId) throw new AppError("UNAVAILABLE", "The service that started this job is no longer connected.");
  const update = await provider.poll(job.providerJobId, job.prompt);
  if (update.status === "running") return { status: "RUNNING", modelId: null, error: null };
  if (update.status === "failed") {
    await db.generationJob.update({ where: { id: job.id }, data: { status: "FAILED", error: update.reason } });
    return { status: "FAILED", modelId: null, error: update.reason };
  }

  // Only one poll may turn the result into a model.
  const { count } = await db.generationJob.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { status: "QUEUED" } });
  if (!count) return { status: "RUNNING", modelId: null, error: null };
  try {
    const storageKey = `${actor.workspaceId}/${randomUUID()}`;
    const size = update.glb.byteLength;
    await storage().write(storageKey, update.glb, { mimeType: GLB_TYPE, maxBytes: size });
    await validateGlb(storage(), storageKey, size);
    const name = job.prompt.slice(0, 80);
    const asset = await db.asset.create({ data: { workspaceId: actor.workspaceId, uploadedById: actor.userId, kind: "MODEL", status: "READY", name: `${name}.glb`, mimeType: GLB_TYPE, size, storageKey } });
    const model = await createModel(actor, { name, assetId: asset.id, originalFormat: "glb", stats: update.stats }, "GENERATED");
    await db.generationJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", modelId: model.id } });
    return { status: "SUCCEEDED", modelId: model.id, error: null };
  } catch (error) {
    await db.generationJob.update({ where: { id: job.id }, data: { status: "FAILED", error: "The result could not be stored." } });
    throw error;
  }
}
