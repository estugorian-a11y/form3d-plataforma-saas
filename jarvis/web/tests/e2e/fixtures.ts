import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import pg from "pg";
import { startFakeServices, type FakeServices } from "../fake-services";
import { FAKE_PORT, OWNER, SECRET } from "./shared";

export async function signIn(context: BrowserContext, baseURL: string, email = OWNER) {
  const name = "authjs.session-token";
  const value = await encode({ token: { email, name: "Persona", sub: "1" }, secret: SECRET, salt: name });
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}

export type YouTubeMode = "plays" | "blocked" | "unavailable";

/** Sustituye YouTube y la voz del sistema por versiones que anotan lo que se les pide. */
export async function fakeBrowserServices(page: Page, mode: YouTubeMode = "plays") {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
        window.YT = { Player: function (element, options) {
          const log = (window.__music ??= []);
          const player = {
            playVideo() { log.push("play"); if ("${mode}" === "plays") setTimeout(() => options.events.onStateChange({ data: 1 }), 50); },
            pauseVideo() { log.push("pause"); options.events.onStateChange({ data: 2 }); },
            setVolume(value) { log.push("volume " + value); }, seekTo() {}, destroy() {},
          };
          log.push("load " + options.videoId);
          setTimeout(() => "${mode}" === "unavailable" ? options.events.onError({ data: 150 }) : options.events.onReady(), 50);
          return player;
        } };
        window.onYouTubeIframeAPIReady();`,
    }),
  );
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { __spoken: spoken });
    Object.defineProperty(window, "speechSynthesis", {
      value: Object.assign(new EventTarget(), {
        getVoices: () => [],
        cancel: () => undefined,
        speak(utterance: SpeechSynthesisUtterance) {
          if (utterance.text.trim()) spoken.push(utterance.text);
          setTimeout(() => utterance.onend?.(new Event("end") as SpeechSynthesisEvent), 300);
        },
      }),
    });
  });
}

export const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
export const music = (page: Page) => page.evaluate(() => (window as unknown as { __music?: string[] }).__music ?? []);

export const test = base.extend<{ problems: string[]; clean: void }, { services: FakeServices }>({
  services: [
    async ({}, provide) => {
      const services = await startFakeServices(FAKE_PORT);
      await provide(services);
      await services.close();
    },
    { scope: "worker" },
  ],
  /** Automática: cada prueba empieza sin datos y con los servicios simulados en su estado normal. */
  clean: [
    async ({ services }, provide) => {
      Object.assign(services, { turns: [], weatherStatus: 200 });
      services.requests.length = 0;
      const client = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL ?? "postgresql://jarvis:jarvis@localhost:5432/jarvis_e2e" });
      await client.connect();
      await client.query("TRUNCATE memories, messages, settings");
      await client.end();
      await provide();
    },
    { auto: true },
  ],
  /** Errores de consola y de página. Las pruebas comprueban que está vacío. */
  problems: async ({ page }, provide) => {
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
    page.on("pageerror", (error) => problems.push(String(error)));
    await provide(problems);
  },
});

export { expect };
