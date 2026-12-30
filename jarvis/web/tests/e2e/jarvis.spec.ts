import { expect, fakeBrowserServices, music, signIn, spoken, test } from "./fixtures";

test.beforeEach(async ({ context, baseURL }) => {
  await signIn(context, baseURL!);
  await context.grantPermissions(["geolocation", "microphone"]);
  await context.setGeolocation({ latitude: 40.41, longitude: -3.7 });
});

test("dos aplausos: canción, resumen, conversación y vuelta a la espera", async ({ page, services, problems }) => {
  services.turns = [{ tools: [{ name: "remember", args: { content: "Le gusta el sol", kind: "fact" } }] }, { text: ["Hace sol. ", "Sal a pasear."] }];
  await fakeBrowserServices(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Activar" }).click();
  const status = page.locator(".status");
  await expect(status).toHaveText("Da dos aplausos");
  expect(await music(page)).toEqual(["load pAgnJDJN4VA"]);

  await expect(status).toHaveText("Preparando tu resumen");
  await expect.poll(() => music(page)).toEqual(["load pAgnJDJN4VA", "volume 70", "play"]);
  await expect.poll(() => spoken(page), { timeout: 12_000 }).toHaveLength(1);
  expect((await spoken(page))[0]).toMatch(/^Buen[ao]s (días|tardes|noches)\. .*Donde estás hay 21 grados y está despejado\./);
  expect((await music(page)).slice(3)[0]).toBe("volume 12");
  await expect(page.locator(".weather")).toContainText("21°");

  await expect(status).toHaveText("Te escucho");
  await expect(page.locator(".messages .user")).toHaveText(/¿Qué tiempo hace\?/, { timeout: 15_000 });
  await expect(page.locator(".messages .assistant")).toHaveText(/Hace sol\. Sal a pasear\./);
  await expect.poll(async () => (await spoken(page)).slice(1)).toEqual(["Hace sol.", "Sal a pasear."]);

  // Nadie habla más: vuelve a la espera y sigue la canción.
  await expect(status).toHaveText("Sonando tu canción", { timeout: 15_000 });
  expect((await music(page)).slice(-2)).toEqual(["volume 70", "play"]);
  await page.getByRole("button", { name: "Parar la canción" }).click();
  await expect(status).toHaveText("Da dos aplausos");
  expect(problems).toEqual([]);
});

test("si YouTube bloquea o rechaza el vídeo, Jarvis habla igual y dice cómo ponerlo", async ({ page }) => {
  await fakeBrowserServices(page, "blocked");
  await page.goto("/");
  await page.getByRole("button", { name: "Activar" }).click();
  await page.getByRole("button", { name: "Dame el resumen" }).click();
  await expect(page.getByText("Toca el vídeo para que suene.")).toBeVisible();
  await expect.poll(() => spoken(page)).toHaveLength(1);
});

test("con el vídeo no disponible ofrece abrirlo en YouTube", async ({ page }) => {
  await fakeBrowserServices(page, "unavailable");
  await page.goto("/");
  await page.getByRole("button", { name: "Activar" }).click();
  await expect(page.getByRole("link", { name: "Abrir en YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=pAgnJDJN4VA");
  await page.getByRole("button", { name: "Dame el resumen" }).click();
  await expect.poll(() => spoken(page)).toHaveLength(1);
});

test("sin clima el resumen sale y lo dice", async ({ page, services }) => {
  services.weatherStatus = 500;
  await fakeBrowserServices(page, "unavailable");
  await page.goto("/");
  await page.getByRole("button", { name: "Dame el resumen" }).click();
  await expect.poll(() => spoken(page)).toEqual([expect.stringContaining("No he podido consultar el clima.")]);
});

test("Parar corta la canción aunque aún no haya empezado, y la voz", async ({ page }) => {
  await fakeBrowserServices(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Activar" }).click();
  await page.getByRole("button", { name: "Dame el resumen" }).click();
  await page.getByRole("button", { name: "Parar" }).click();
  await page.waitForTimeout(1000);
  await expect(page.locator(".status")).toHaveText("Da dos aplausos");
  expect((await music(page)).at(-1)).toBe("pause");
  expect(await spoken(page)).toEqual([]);
});

test("chat escrito: responde sin voz, conserva la conversación y explica el cupo agotado", async ({ page, services, problems }) => {
  services.turns = [{ text: ["Hola, ", "aquí estoy."] }, { status: 429, headers: { "retry-after": "50" } }];
  await fakeBrowserServices(page);
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Mensaje para Jarvis" });
  await box.fill("Hola");
  await box.press("Enter");
  await expect(page.locator(".messages .assistant")).toHaveText(/Hola, aquí estoy\./);
  expect(await spoken(page)).toEqual([]);
  await box.fill("Otra cosa");
  await box.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "cupo" })).toContainText("Prueba de nuevo en un minuto.");
  await page.reload();
  await expect(page.locator(".messages li")).toHaveCount(3);
  await page.getByRole("button", { name: "Borrar" }).click();
  await page.getByRole("button", { name: "Pulsa otra vez para confirmar" }).click();
  await expect(page.locator(".messages .empty")).toBeVisible();
  await page.reload();
  await expect(page.locator(".messages .empty")).toBeVisible();
  expect(problems).toEqual([]);
});

test("memoria: guardar, corregir, buscar, descargar y borrar", async ({ page, problems }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Memoria" }).click();
  const panel = page.getByRole("dialog", { name: "Memoria" });
  await panel.getByLabel("Añadir un recuerdo").fill("El cumpleaños de mamá es en marzo");
  await panel.getByRole("button", { name: "Guardar recuerdo" }).click();
  const item = panel.getByRole("listitem");
  await expect(item).toContainText("El cumpleaños de mamá es en marzo");
  await item.getByRole("button", { name: "Corregir" }).click();
  await item.getByLabel("Corregir recuerdo").fill("El cumpleaños de mamá es el 4 de marzo");
  await item.getByRole("button", { name: "Guardar" }).click();
  await expect(item).toContainText("4 de marzo");
  await panel.getByLabel("Buscar").fill("CUMPLEANOS");
  await expect(item).toHaveCount(1);
  await panel.getByLabel("Buscar").fill("nada");
  await expect(panel.getByText("Ningún recuerdo coincide")).toBeVisible();
  await panel.getByLabel("Buscar").fill("");
  const file = await (await page.request.get("/api/memories/export")).json();
  expect(file.memories).toHaveLength(1);
  await item.getByRole("button", { name: "Borrar" }).click();
  await item.getByRole("button", { name: "Pulsa otra vez para confirmar" }).click();
  await expect(panel.getByText("Aún no hay recuerdos.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(problems).toEqual([]);
});

test("ajustes: nombre, canción y prueba de aplausos", async ({ page }) => {
  await fakeBrowserServices(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Ajustes" }).click();
  const panel = page.getByRole("dialog", { name: "Ajustes" });
  await expect(panel.getByRole("button", { name: "Probar aplausos" })).toBeDisabled();
  await panel.getByLabel("Cómo te llama Jarvis").fill("Ana");
  await panel.getByLabel(/Canción/).fill("no es un enlace");
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Pega un enlace de YouTube válido.");
  await panel.getByLabel(/Canción/).fill("https://youtu.be/abcdefghijk?t=3");
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(panel.getByText("Guardado.")).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar", exact: true }).click();

  await page.getByRole("button", { name: "Activar" }).click();
  await page.getByRole("button", { name: "Ajustes" }).click();
  await panel.getByRole("button", { name: "Probar aplausos" }).click();
  await expect(panel.getByText("¡Te oigo!")).toBeVisible();
  // La prueba no pone la canción.
  expect(await music(page)).toEqual(["load abcdefghijk"]);
});

for (const [name, viewport] of Object.entries({ mac: { width: 1440, height: 900 }, "mac-pequena": { width: 1180, height: 720 }, "ipad-horizontal": { width: 1180, height: 820 }, "ipad-vertical": { width: 820, height: 1180 } })) {
  test(`cabe en ${name}`, async ({ page, services }) => {
    services.turns = [{ text: ["El dentista es el jueves a las 16:30. ¿Quieres que te lo recuerde esa mañana?"] }];
    await page.setViewportSize(viewport);
    await fakeBrowserServices(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Activar" }).click();
    await page.getByRole("textbox", { name: "Mensaje para Jarvis" }).fill("¿Cuándo tengo el dentista?");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.locator(".messages .assistant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Hablar" })).toBeVisible();
    const box = (selector: string) => page.locator(selector).boundingBox();
    const [player, controls, caption, stage] = await Promise.all([box(".player-video"), box(".controls"), box(".caption"), box(".stage")]);
    expect(player!.height).toBeGreaterThanOrEqual(200);
    expect(player!.x).toBeGreaterThanOrEqual(controls!.x + controls!.width - 1);
    expect(caption!.y + caption!.height).toBeLessThanOrEqual(player!.y);
    expect(player!.y + player!.height).toBeLessThanOrEqual(stage!.y + stage!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/${name}.png` });
  });
}
