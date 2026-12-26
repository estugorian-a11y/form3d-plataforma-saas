import { afterEach, describe, expect, it, vi } from "vitest";
import { createDocument, createTemplateObject } from "@/features/scene/document/create";
import { applyOperations } from "@/features/assistant/proposal";
import { anthropicAssistant } from "@/server/ai/anthropic";

vi.stubEnv("DATABASE_URL", "postgresql://unused");
vi.stubEnv("AUTH_SECRET", "x".repeat(40));
afterEach(() => void vi.unstubAllGlobals());

const document = createDocument([createTemplateObject("sofa")]);
const objectId = document.objects[0]!.id;
const request = { prompt: "oak legs", document, unit: "cm" as const, projectName: "Harbour" };

function respondWith(body: object, status = 200) {
  const fetch = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const message = (text: string, stop_reason = "end_turn") => ({ id: "msg_1", type: "message", role: "assistant", model: "m", content: [{ type: "text", text }], stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });

describe("connected AI model", () => {
  it("sends the scene and turns the answer into a proposal", async () => {
    const proposal = { message: "Oak legs.", description: null, variants: [{ name: "Oak", operations: [{ type: "set_material", objectId, slot: "legs", category: "wood", variant: "oak", color: "#c69f6c" }] }] };
    const fetch = respondWith(message(JSON.stringify(proposal)));
    const result = await anthropicAssistant("key").propose(request);
    expect(applyOperations(document, result.variants[0]!.operations).skipped).toBe(0);
    const sent = JSON.parse(String(fetch.mock.calls[0]![1]!.body)) as { output_config: { format: { type: string } }; messages: { content: string }[] };
    expect(sent.output_config.format.type).toBe("json_schema");
    expect(sent.messages[0]!.content).toContain("oak legs");
  });

  it("reports refusals, bad keys and outages in plain words, without leaking details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    respondWith(message("", "refusal"));
    await expect(anthropicAssistant("key").propose(request)).rejects.toMatchObject({ code: "UNAVAILABLE" });
    respondWith({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
    await expect(anthropicAssistant("key").propose(request)).rejects.toMatchObject({ code: "UNAVAILABLE", message: expect.not.stringContaining("x-api-key") });
  });
});
