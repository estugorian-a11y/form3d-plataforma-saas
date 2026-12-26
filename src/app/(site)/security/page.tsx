import type { Metadata } from "next";
import { ArticlePage } from "@/features/landing/site-frame";

export const metadata: Metadata = { title: "Security" };

const TOPICS = [
  { title: "Access", points: ["Every request is authorised on the server against the person's role in the workspace.", "People outside a workspace get the same answer for a project that exists and one that does not.", "Restricted projects are left out of lists, search and activity for everyone without access."] },
  { title: "Accounts", points: ["Passwords are hashed with scrypt and a separate salt for each account.", "Sign-in attempts are limited per account and per address.", "Sessions are recorded, so any device can be signed out and loses access on its next request.", "Resetting a password signs out every device."] },
  { title: "Secrets", points: ["API keys, invitations and reset links are stored as hashes. We cannot show them again, and neither could anyone with a copy of the database.", "Access tokens from Google, Apple and Microsoft are discarded after sign-in."] },
  { title: "Uploads", points: ["Files are identified by their content. The name and declared type are ignored.", "Models may not refer to files on other servers, so opening one never contacts a third party.", "Files are private to the workspace, and readable through a link only if the shared product uses them."] },
  { title: "Sharing", points: ["Links can have a password, an expiry date and a list of domains allowed to embed them.", "Public links show the published version only. Drafts, authors, history and your workspace name are never sent.", "Revoking a link also disables every page that embeds it."] },
  { title: "The browser", points: ["A content security policy limits which scripts can run and which sites may frame a page.", "Requests that change data are refused when they come from another site."] },
];

export default function SecurityPage() {
  return (
    <ArticlePage title="Security" intro="What protects your products today, described as it is built. Certifications will be listed here if and when they are obtained.">
      <div className="grid gap-10">
        {TOPICS.map(({ title, points }) => (
          <section key={title}>
            <h2 className="heading text-lg">{title}</h2>
            <ul className="mt-2 grid list-disc gap-2 pl-5 text-base leading-relaxed text-ink-2 marker:text-ink-3">
              {points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </ArticlePage>
  );
}
