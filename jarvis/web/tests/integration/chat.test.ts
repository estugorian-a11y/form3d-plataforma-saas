import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ChatEvent } from "@/lib/types";
import { runChat, transcribe } from "@/server/chat";
import { createMemory, listMemories } from "@/server/memories";
import { listMessages } from "@/server/messages";
import { startFakeServices, type FakeServices } from "../fake-services";

let fake: FakeServices;
beforeAll(async () => {
  fake = await startFakeServices();
  process.env.GROQ_BASE_URL = `${fake.url}/ai`;
});
afterAll(() => fake.close());
beforeEach(() => {
  process.env.GROQ_API_KEY = "clave-de-prueba";
  fake.turns = [];
  fake.requests.length = 0;
});

async function chat(text: string) {
  const events: ChatEvent[] = [];
  await runChat({ text, timeZone: "Europe/Madrid" }, (event) => events.push(event));
  return events;
}
const sent = (index: number) => JSON.parse(Buffer.from(fake.requests[index]!.body, "latin1").toString("utf8")) as { messages: { role: string; content: string }[]; tools: { function: { name: string } }[] };

describe("conversación", () => {
  it("entrega la respuesta a trozos y guarda ambos mensajes", async () => {
    fake.turns = [{ text: ["Hola, ", "¿qué tal?"] }];
    expect(await chat("Hola")).toEqual([{ type: "text", delta: "Hola, " }, { type: "text", delta: "¿qué tal?" }, { type: "done" }]);
    expect((await listMessages(10)).map(({ role, content }) => [role, content])).toEqual([["user", "Hola"], ["assistant", "Hola, ¿qué tal?"]]);
  });

  it("guarda la respuesta antes de avisar de que ha terminado", async () => {
    let saved: Promise<unknown[]> | undefined;
    await runChat({ text: "Hola", timeZone: "UTC" }, (event) => {
      if (event.type === "done") saved = listMessages(10);
    });
    expect(await saved).toHaveLength(2);
  });

  it("aporta los recuerdos relacionados y la conversación anterior", async () => {
    await createMemory({ content: "Marta es alérgica a las nueces", kind: "fact", source: "user" });
    await chat("Hola");
    await chat("¿Qué le cocino a Marta?");
    const { messages } = sent(1);
    expect(messages[0]!.role).toBe("system");
    expect(messages[0]!.content).toContain("Marta es alérgica a las nueces");
    expect(messages.slice(1).map((m) => m.content)).toEqual(["Hola", "De acuerdo. Hecho.", "¿Qué le cocino a Marta?"]);
  });

  it("guarda un recuerdo cuando la IA lo pide, y lo muestra", async () => {
    fake.turns = [{ tools: [{ name: "remember", args: { content: "El coche se revisa en mayo", kind: "note" } }] }, { text: ["Guardado."] }];
    const events = await chat("Recuerda que el coche se revisa en mayo");
    expect(events.map((event) => event.type)).toEqual(["memory", "text", "done"]);
    expect(await listMemories()).toMatchObject([{ content: "El coche se revisa en mayo", source: "assistant" }]);
  });

  it("no ofrece a la IA ninguna forma de borrar", async () => {
    await chat("Hola");
    expect(sent(0).tools.map((tool) => tool.function.name)).toEqual(["remember", "search_memory"]);
  });

  it("aguanta argumentos inválidos y herramientas inventadas", async () => {
    fake.turns = [{ tools: [{ name: "remember", args: { content: "" } }, { name: "delete_all", args: {} }] }, { text: ["Vale."] }];
    expect((await chat("Hola")).map((event) => event.type)).toEqual(["text", "done"]);
    expect(await listMemories()).toEqual([]);
  });

  it("no entra en un bucle de herramientas", async () => {
    fake.turns = Array.from({ length: 20 }, () => ({ tools: [{ name: "search_memory", args: { query: "x" } }] }));
    const events = await chat("Hola");
    expect(events.at(-1)).toMatchObject({ type: "error", code: "unavailable" });
    expect(fake.requests.length).toBeLessThanOrEqual(5);
  });

  it("explica el cupo agotado sin filtrar detalles", async () => {
    fake.turns = [{ status: 429, headers: { "retry-after": "125" } }];
    const [event] = await chat("Hola");
    expect(event).toEqual({ type: "error", code: "quota", message: "Se ha agotado el cupo gratuito de la IA. Prueba de nuevo en unos 3 minutos." });
  });

  it("explica que falta la clave", async () => {
    delete process.env.GROQ_API_KEY;
    expect((await chat("Hola")).at(-1)).toMatchObject({ type: "error", code: "not_configured" });
    expect(fake.requests).toEqual([]);
  });

  it("transcribe audio en español", async () => {
    expect(await transcribe(new Uint8Array([1, 2, 3]).buffer)).toBe("¿Qué tiempo hace?");
    expect(fake.requests[0]!.body).toMatch(/name="language"\r\n\r\nes/);
  });
});
