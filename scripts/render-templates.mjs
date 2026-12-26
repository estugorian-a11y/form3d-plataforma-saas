/**
 * Renders the images in public/templates from the parametric templates themselves.
 * Usage: npm run dev, then npm run templates:render [name ...]
 */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const OUT = new URL("../public/templates/", import.meta.url);
const CARD = { width: 960, height: 720 };

const SHOTS = {
  sofa: { ...CARD, options: { margin: 1.1 } },
  chair: { ...CARD, options: { margin: 1.12 } },
  table: { ...CARD, options: { margin: 1.12, view: [28, 16] } },
  shelving: { ...CARD, options: { margin: 1.12 } },
  lamp: { ...CARD, options: { margin: 1.12, view: [18, 8] } },
  speaker: { ...CARD, options: { margin: 1.18, view: [26, 14] } },
  watch: { ...CARD, options: { margin: 1.14, view: [22, 10] } },
  bottle: { ...CARD, options: { margin: 1.14, view: [24, 8] } },
  wheel: { ...CARD, options: { margin: 1.16, view: [30, 8] } },
  window: { ...CARD, options: { margin: 1.14, view: [24, 8] } },
  "lamp-wide": {
    template: "lamp",
    width: 1600,
    height: 1800,
    options: { margin: 1.35, view: [22, 6], params: { width: 760, height: 1500 }, slots: { shade: ["metal", "powder", "Black"], base: ["stone", "marble", "Green"] } },
  },
};

const wanted = process.argv.slice(2);
const names = Object.keys(SHOTS).filter((name) => !wanted.length || wanted.includes(name));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  for (let i = 0; i < names.length; i += 4) {
    await Promise.all(
      names.slice(i, i + 4).map(async (name) => {
        const { template = name, width, height, options } = SHOTS[name];
        const page = await browser.newPage({ viewport: { width: Math.round(width / 2), height: Math.round(height / 2) } });
        await page.goto(`${BASE}/render/${template}?options=${encodeURIComponent(JSON.stringify(options))}`);
        await page.waitForFunction(() => "__capture" in window, null, { timeout: 60_000 });
        // Let the environment map and shadows settle before capturing.
        await page.waitForTimeout(800);
        const bytes = await page.evaluate(([w, h]) => window.__capture(w, h), [width, height]);
        if (!bytes) throw new Error(`Nothing was captured for ${name}`);
        await writeFile(new URL(`${name}.webp`, OUT), Uint8Array.from(bytes));
        await page.close();
        console.log(`${name}.webp`, bytes.length);
      }),
    );
  }
} finally {
  await browser.close();
}
