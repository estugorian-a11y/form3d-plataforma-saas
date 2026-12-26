import { brand } from "@/lib/brand";

const escapeAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export const viewerUrl = (origin: string, token: string) => `${origin}/v/${token}`;

export const iframeCode = (origin: string, token: string, title: string) =>
  `<iframe
  src="${origin}/embed/${token}"
  title="${escapeAttribute(title)}"
  style="width: 100%; height: 600px; border: 0"
  allow="fullscreen"
  loading="lazy"
></iframe>`;

export const scriptCode = (origin: string, token: string, title: string) =>
  `<div
  data-${brand.embedPrefix}="${token}"
  data-title="${escapeAttribute(title)}"
  style="height: 600px"
></div>
<script src="${origin}/embed.js" async></script>`;
