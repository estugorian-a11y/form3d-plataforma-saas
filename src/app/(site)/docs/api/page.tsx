import type { Metadata } from "next";
import { CodeBlock } from "@/components/ui/copy";
import { ArticlePage } from "@/features/landing/site-frame";
import { brand } from "@/lib/brand";

export const metadata: Metadata = { title: "API reference" };

const ENDPOINTS = [
  { method: "GET", path: "/api/v1/projects", scope: "read", text: "Lists active projects, most recently edited first. Filter by name with ?search=." },
  { method: "POST", path: "/api/v1/projects", scope: "write", text: "Creates a project from a name, an optional description and an optional template or document.", body: '{ "name": "Harbour sofa", "template": "sofa" }' },
  { method: "GET", path: "/api/v1/projects/{id}", scope: "read", text: "Returns one project." },
  { method: "PATCH", path: "/api/v1/projects/{id}", scope: "write", text: "Changes the name or description.", body: '{ "description": "Three-seat sofa, made to order" }' },
  { method: "GET", path: "/api/v1/projects/{id}/configurations", scope: "read", text: "Lists the variants of a project with their complete state: dimensions, materials, components and camera." },
  { method: "POST", path: "/api/v1/projects/{id}/configurations", scope: "write", text: "Saves a variant. State has the same shape as the one returned above.", body: '{ "name": "Walnut / Black / Large", "state": { … } }' },
  { method: "GET", path: "/api/v1/models", scope: "read", text: "Lists library models with the size and geometry of each version." },
  { method: "GET", path: "/api/v1/analytics", scope: "read", text: "Returns totals, daily views and rankings. Set the period with ?days=7, 30 or 90 and one project with ?project=." },
];

const ERRORS = [
  ["401", "The key is missing, wrong or revoked."],
  ["402", "The plan does not include this, or a limit was reached."],
  ["403", "The key can only read."],
  ["404", "Nothing with this id in the workspace."],
  ["422", "The request is not valid. The message says why."],
  ["429", "More than 300 requests in a minute."],
];

const EMBED = `<div data-form3d="LINK_TOKEN" style="height: 600px"></div>
<script src="https://YOUR_HOST/embed.js" async></script>

<script>
  document.addEventListener("form3d:change", (event) => {
    // event.detail = { variant: "Oak", choices: [{ label: "Width", value: "228 cm" }, …] }
    document.querySelector("#order-note").value = event.detail.choices
      .map((choice) => \`\${choice.label}: \${choice.value}\`)
      .join("\\n");
  });

  // Counts as a conversion in Analytics.
  function onQuoteRequested() {
    Form3D.conversion("LINK_TOKEN", { label: "Quote requested", value: 1890 });
  }
</script>`;

const Heading = ({ id, children }: { id: string; children: string }) => (
  <h2 id={id} className="heading mt-14 mb-3 scroll-mt-10 text-xl first:mt-0">
    {children}
  </h2>
);

export default function ApiReferencePage() {
  return (
    <ArticlePage
      title="API reference"
      intro="Read projects, save configurations and collect analytics from your own systems."
      aside={
        <nav aria-label="On this page" className="lg:sticky lg:top-8">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 lg:grid">
            {[["authentication", "Authentication"], ["endpoints", "Endpoints"], ["errors", "Errors"], ["embedding", "Embedding"]].map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-ink-2 hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      }
    >
      <Heading id="authentication">Authentication</Heading>
      <p className="mb-4 text-base text-ink-2">Create a key under Settings, API, and send it as a bearer token. Keys belong to a workspace and can be limited to reading. Never place one in a web page.</p>
      <CodeBlock label="Authenticated request" code={`curl https://YOUR_HOST/api/v1/projects \\\n  -H "Authorization: Bearer ${brand.apiKeyPrefix}_…"`} />

      <Heading id="endpoints">Endpoints</Heading>
      <p className="mb-5 text-base text-ink-2">Responses are JSON with the result under data. Lengths in a document are millimetres.</p>
      <ul className="divide-y divide-line border-y border-line">
        {ENDPOINTS.map(({ method, path, scope, text, body }) => (
          <li key={method + path} className="py-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <code className="text-sm font-semibold">{method}</code>
              <code className="text-sm break-all">{path}</code>
              {scope === "write" && <span className="text-xs text-ink-3">needs write access</span>}
            </div>
            <p className="mt-1.5 text-base text-ink-2">{text}</p>
            {body && <CodeBlock label={`Body of ${method} ${path}`} code={body} className="mt-3" />}
          </li>
        ))}
      </ul>

      <Heading id="errors">Errors</Heading>
      <p className="mb-4 text-base text-ink-2">Errors have a code for programs and a message for people.</p>
      <CodeBlock label="Error response" code={'{ "error": { "code": "VALIDATION", "message": "Enter a name." } }'} />
      <table className="mt-5 w-full text-left text-base">
        <tbody>
          {ERRORS.map(([status, meaning]) => (
            <tr key={status} className="border-b border-line">
              <th scope="row" className="w-20 py-2.5 font-semibold">
                {status}
              </th>
              <td className="py-2.5 text-ink-2">{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Heading id="embedding">Embedding</Heading>
      <p className="mb-4 text-base text-ink-2">Embedding needs no API key. Copy the snippet from a public link, then listen for changes to pass the customer&apos;s choices to your cart or quote form.</p>
      <CodeBlock label="Embed with events" code={EMBED} />
    </ArticlePage>
  );
}
