import { chromium } from "@playwright/test";

/** Genera los iconos a partir del dibujo de Jarvis. Uso: node scripts/icons.mjs */
const bars = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const outer = 158 + (i % 2 ? 6 : 20);
  const point = (r) => `${256 + Math.cos(angle) * r} ${256 + Math.sin(angle) * r}`;
  return `<path d="M${point(148)}L${point(outer)}"/>`;
}).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block">
<rect width="512" height="512" fill="#1b2cff"/><g stroke="#c9ff2e" stroke-width="10" stroke-linecap="round">${bars}</g>
<circle cx="256" cy="256" r="126" fill="#0b0b0c"/><rect x="157" y="202" width="198" height="104" rx="52" fill="#202026"/>
<rect x="210" y="229" width="21" height="50" rx="10.5" fill="#c9ff2e"/><rect x="281" y="229" width="21" height="50" rx="10.5" fill="#c9ff2e"/></svg>`;

const browser = await chromium.launch();
for (const [name, size] of [["icon-192", 192], ["icon-512", 512], ["apple-touch-icon", 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  await page.screenshot({ path: `public/${name}.png` });
  await page.close();
}
await browser.close();
