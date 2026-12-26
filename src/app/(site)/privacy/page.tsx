import type { Metadata } from "next";
import { ArticlePage } from "@/features/landing/site-frame";

export const metadata: Metadata = { title: "Privacy" };

const TOPICS = [
  { title: "What is stored about you", text: "Your name, email address, preferences, and the devices where you are signed in, identified by their browser. If you use a password, only a hash of it. Payment details are handled by the payment provider and never reach our servers." },
  { title: "What is stored about people who view a shared product", text: "The type of event, such as a view or a chosen material, the time, and an identifier calculated from the address and browser that changes every day. It cannot be turned back into an address. No cookies are set, except one that remembers a password you entered for a protected link." },
  { title: "Cookies", text: "One keeps you signed in. Others remember your theme, the last workspace you opened and whether the sidebar is collapsed. There are no advertising or tracking cookies." },
  { title: "The assistant", text: "When a workspace is connected to an AI model, your request is sent to that provider with a description of the scene: object names, dimensions and materials. Files, email addresses and the names of members are not included. Without a connected model, requests are processed on our own servers." },
  { title: "Deleting your data", text: "Deleting a project removes its versions, variants, links and statistics. Deleting a workspace removes everything in it, including stored files." },
];

export default function PrivacyPage() {
  return (
    <ArticlePage title="Privacy" intro="Which data the product handles, and why.">
      <div className="grid gap-9">
        {TOPICS.map(({ title, text }) => (
          <section key={title}>
            <h2 className="heading text-lg">{title}</h2>
            <p className="mt-1.5 text-base leading-relaxed text-ink-2">{text}</p>
          </section>
        ))}
      </div>
    </ArticlePage>
  );
}
