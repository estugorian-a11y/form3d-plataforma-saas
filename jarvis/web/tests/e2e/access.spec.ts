import { expect, signIn, test } from "./fixtures";

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

test("sin sesión lleva a la entrada, y las rutas privadas responden 401", async ({ page, problems }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByRole("button", { name: "Entrar con Google" })).toBeVisible();
  for (const path of ["/api/memories", "/api/messages", "/api/settings", "/api/memories/export"]) expect((await page.request.get(path)).status()).toBe(401);
  for (const path of ["/api/chat", "/api/transcribe", "/api/briefing"]) expect((await page.request.post(path, { data: {} })).status()).toBe(401);
  expect(problems).toEqual([]);
});

test("el botón lleva a Google pidiendo solo la identidad", async ({ page }) => {
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ body: "google" }));
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar con Google" }).click();
  await page.waitForURL(/accounts\.google\.com/);
  expect(new URL(page.url()).searchParams.get("scope")).toBe("openid email profile");
});

test("otra cuenta no entra aunque tenga una sesión firmada", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL!, "otra@example.com");
  await page.goto("/");
  await expect(page).toHaveURL(/\/entrar$/);
  expect((await page.request.get("/api/memories")).status()).toBe(401);
});

test("rechaza peticiones que vienen de otra web", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL!);
  const post = (headers: Record<string, string>) => page.request.post("/api/memories", { data: { content: "x" }, headers });
  expect((await post({ origin: "https://otra.example" })).status()).toBe(403);
  expect((await post({ "sec-fetch-site": "cross-site" })).status()).toBe(403);
  expect((await post({ origin: baseURL! })).status()).toBe(201);
});

test("explica los datos no válidos sin detalles internos", async ({ page, context, baseURL }) => {
  await signIn(context, baseURL!);
  expect(await (await page.request.post("/api/memories", { data: { content: "  " } })).json()).toEqual({ error: { code: "invalid", message: "Escribe algo." } });
  expect((await page.request.post("/api/memories", { data: "{", headers: { "content-type": "application/json" } })).status()).toBe(400);
  expect((await page.request.delete("/api/memories/no-es-un-id")).status()).toBe(400);
  expect((await page.request.put("/api/settings", { data: { videoId: "https://example.com" } })).status()).toBe(400);
});

test.describe("Windows", () => {
  test.use({ userAgent: WINDOWS });
  test("ve que Jarvis solo funciona en Mac y iPad", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/no-disponible$/);
    await expect(page.getByRole("heading")).toHaveText("Jarvis solo funciona en Mac y iPad");
  });
});
