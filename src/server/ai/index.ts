import "server-only";
import { z } from "zod";
import { proposeFromRules } from "@/features/assistant/rules";
import { parseDocument } from "@/features/scene/document/schema";
import { env } from "@/lib/env";
import { assertCan, type Actor } from "../authz";
import { rateLimit } from "../rate-limit";
import { getProject } from "../services/projects";
import { anthropicAssistant } from "./anthropic";
import type { AssistantProvider } from "./types";

const rules: AssistantProvider = {
  id: "rules",
  name: "Built-in matching",
  usesModel: false,
  propose: async (request) => proposeFromRules(request),
};

export function assistant(): AssistantProvider {
  const key = env().ANTHROPIC_API_KEY;
  return key ? anthropicAssistant(key) : rules;
}

export const askSchema = z.object({
  prompt: z.string().trim().min(2, "Write a request.").max(1000, "Use up to 1,000 characters."),
  /** The unsaved state on screen. It is only read. */
  document: z.unknown(),
  objectId: z.string().max(64).optional(),
  unit: z.enum(["mm", "cm", "m", "in", "ft"]),
});

export async function askAssistant(actor: Actor, projectId: string, input: z.output<typeof askSchema>) {
  assertCan(actor, "assistant:use");
  await rateLimit(`assistant:${actor.workspaceId}:${actor.userId}`, 30, 600);
  const project = await getProject(actor, projectId);
  const provider = assistant();
  const proposal = await provider.propose({ ...input, document: parseDocument(input.document), projectName: project.name });
  return { proposal, provider: { name: provider.name, usesModel: provider.usesModel } };
}
