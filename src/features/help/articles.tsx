import type { ReactNode } from "react";

/** Help topics, shared by the public page and the one inside the workspace. */
export const HELP: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "start",
    title: "Start a project",
    body: "Choose New project and pick a template, or start with an empty scene and drop a file into it. A project holds one product with all of its variants.",
  },
  {
    id: "upload",
    title: "Upload a model",
    body: "GLB, glTF, OBJ and FBX files work. For glTF and OBJ, select the main file together with its textures and other files. Check the size shown before you add it: if it is wrong, change the unit of the file. Uploading again to the same model creates a new version, and projects keep the one they use until you update them.",
  },
  {
    id: "configure",
    title: "Change size, components and materials",
    body: "Click the product to select it and click again to select one of its components. The inspector on the right shows what can change. Basic keeps to the essentials. Advanced adds surface properties, textures, exact positions, light, camera and rendering.",
  },
  {
    id: "variants",
    title: "Save variants",
    body: "Under Variants, save the current design with a name. It remembers dimensions, materials, components and the camera. Customers can switch between variants, and you can compare up to four side by side.",
  },
  {
    id: "versions",
    title: "Versions and undo",
    body: "Your work is saved as you go. Saving a version marks a point you can return to and lists what changed since the last one. Restoring keeps the current design as a version first.",
  },
  {
    id: "share",
    title: "Share and embed",
    body: "A public link shows the version you last published. A private link shows the current draft to members of your workspace, or to anyone with the password you set. To place a product on your website, turn on embedding for a public link and copy the code.",
  },
  {
    id: "offline",
    title: "Working without a connection",
    body: "Changes are kept on your device while you are offline. When the connection returns, choose Sync changes next to the project name. If someone else edited the project meanwhile, you decide which design to keep.",
  },
];

export const HelpArticles = () => (
  <div className="grid gap-9">
    {HELP.map(({ id, title, body }) => (
      <section key={id} id={id} className="scroll-mt-10">
        <h2 className="heading text-lg">{title}</h2>
        <p className="mt-1.5 max-w-2xl text-base leading-relaxed text-ink-2">{body}</p>
      </section>
    ))}
  </div>
);
