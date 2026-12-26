import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { brand } from "@/lib/brand";
import { env } from "@/lib/env";

export interface Mail {
  to: string;
  subject: string;
  /** Plain paragraphs. */
  body: string[];
  action?: { label: string; url: string };
}

interface Transport {
  name: string;
  configured: boolean;
  send(mail: Mail & { text: string; html: string }): Promise<void>;
}

const resend: Transport = {
  name: "Resend",
  get configured() {
    return Boolean(env().RESEND_API_KEY && env().MAIL_FROM);
  },
  async send({ to, subject, text, html }) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env().RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env().MAIL_FROM, to, subject, text, html }),
    });
    if (!response.ok) throw new Error(`Resend responded ${response.status}`);
  },
};

/** Development only: writes messages to disk so that flows can be followed without a mail account. */
const outbox: Transport = {
  name: "Local outbox",
  configured: false,
  async send({ to, subject, text }) {
    const directory = path.join(env().STORAGE_LOCAL_DIR, "outbox");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${Date.now()}-${to.replace(/[^\w@.-]/g, "_")}.txt`), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  },
};

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function render({ body, action }: Mail) {
  const paragraphs = body.map((p) => `<p style="margin:0 0 16px">${escape(p)}</p>`).join("");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escape(action.url)}" style="background:#0d5661;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">${escape(action.label)}</a></p><p style="margin:0;color:#667073;font-size:13px">Or open this address: ${escape(action.url)}</p>`
    : "";
  return {
    text: [...body, action ? `${action.label}: ${action.url}` : ""].filter(Boolean).join("\n\n"),
    html: `<div style="font:15px/1.6 system-ui,sans-serif;color:#13191a;max-width:480px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 28px;font-weight:700">${brand.name}</p>${paragraphs}${button}</div>`,
  };
}

/** True when messages reach real inboxes. The interface says so when they do not. */
export const mailConfigured = () => resend.configured;

/** Returns whether the message was handed to a real mail service. Failures are logged, never thrown: mail is not critical to any request. */
export async function sendMail(mail: Mail): Promise<boolean> {
  const transport = resend.configured ? resend : env().NODE_ENV === "production" ? null : outbox;
  if (!transport) return false;
  try {
    await transport.send({ ...mail, ...render(mail) });
    return transport.configured;
  } catch (error) {
    console.error(`Mail could not be sent through ${transport.name}`, error);
    return false;
  }
}
