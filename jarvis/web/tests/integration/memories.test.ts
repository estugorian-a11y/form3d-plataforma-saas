import { describe, expect, it } from "vitest";
import { createMemory, deleteMemory, listMemories, searchMemories, updateMemory } from "@/server/memories";

const note = (content: string) => createMemory({ content, kind: "note", source: "user" });
const found = async (query: string) => (await searchMemories(query, 10)).map((memory) => memory.content);

describe("memoria", () => {
  it("encuentra sin tildes, por raíz y dentro de una pregunta", async () => {
    await note("El cumpleaños de mamá es el 4 de marzo");
    await note("La contraseña del wifi está en el cajón");
    expect(await found("cumpleanos mama")).toEqual(["El cumpleaños de mamá es el 4 de marzo"]);
    expect(await found("¿Cuándo es el cumpleaños de mi mamá?")).toEqual(["El cumpleaños de mamá es el 4 de marzo"]);
    expect(await found("cajones")).toEqual(["La contraseña del wifi está en el cajón"]);
  });

  it("devuelve primero lo que más coincide", async () => {
    await note("Reunión con Marta");
    await note("Regalo para Marta: un libro de cocina");
    expect((await found("regalo libro Marta"))[0]).toBe("Regalo para Marta: un libro de cocina");
  });

  it("no falla con consultas vacías, de palabras vacías o con símbolos", async () => {
    await note("Algo");
    for (const query of ["", "  ", "de la que", "' & | ! <-> :*", "\\"]) expect(await found(query)).toEqual([]);
  });

  it("no guarda dos veces lo mismo", async () => {
    const first = await note("Me gusta el café solo");
    const second = await note("  me gusta el cafe solo ");
    expect(second.id).toBe(first.id);
    expect(await listMemories()).toHaveLength(1);
  });

  it("corrige y borra, y la búsqueda lo refleja", async () => {
    const memory = await note("El dentista es el lunes");
    const updated = await updateMemory(memory.id, "El dentista es el jueves");
    expect(updated?.content).toBe("El dentista es el jueves");
    expect(await found("lunes")).toEqual([]);
    expect(await found("jueves")).toHaveLength(1);
    expect(await deleteMemory(memory.id)).toBe(true);
    expect(await deleteMemory(memory.id)).toBe(false);
    expect(await updateMemory(memory.id, "x")).toBeNull();
    expect(await listMemories()).toEqual([]);
  });
});
