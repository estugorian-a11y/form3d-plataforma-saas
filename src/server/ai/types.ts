import type { AssistantRequest } from "@/features/assistant/rules";
import type { Proposal } from "@/features/assistant/proposal";

/** Anything that can turn a request into a proposal. Proposals are validated and applied by the editor, never here. */
export interface AssistantProvider {
  id: string;
  name: string;
  /** False for the built-in word matcher, which must not be presented as AI. */
  usesModel: boolean;
  propose(request: AssistantRequest): Promise<Proposal>;
}
