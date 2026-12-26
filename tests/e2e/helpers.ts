import { expect, type Page } from "@playwright/test";

let counter = 0;

export const uniqueEmail = () => `person-${Date.now()}-${process.pid}-${++counter}@example.com`;
export const PASSWORD = "correct horse battery";

/** Creates an account through the interface and finishes onboarding. Returns the workspace path. */
export async function signUp(page: Page, name = "Ada Moreno"): Promise<{ email: string; workspace: string }> {
  const email = uniqueEmail();
  // Registrations are limited per address, so each test comes from its own.
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.${process.pid % 250}.${++counter % 250}.${Date.now() % 250}` });
  await page.goto("/signup");
  await page.getByRole("button", { name: "Continue with Email" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding");
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByLabel("Company name").fill(`Casa ${name.split(" ")[1] ?? name}`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Company industry").fill("Furniture");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Furniture", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.waitForURL("**/w/**");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name.split(" ")[0]!);
  return { email, workspace: new URL(page.url()).pathname };
}

export async function createProject(page: Page, workspace: string, name: string, template: string | null = "Sofa"): Promise<string> {
  await page.goto(`${workspace}/projects`);
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  if (template) await dialog.getByRole("button", { name: template, exact: true }).click();
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL("**/editor/**");
  await editorReady(page);
  return new URL(page.url()).pathname;
}

export async function editorReady(page: Page) {
  await expect(page.locator("canvas")).toBeVisible();
  // The status bar counts triangles only once the scene is drawn.
  await expect(page.getByText(/[1-9][\d,]* triangles/).or(page.getByText("This scene is empty"))).toBeVisible();
}

export const saved = (page: Page) => expect(page.getByText("Saved", { exact: true })).toBeVisible();
export const treeItem = (page: Page, name: string) => page.getByRole("treeitem", { name: new RegExp(`^${name}`) });

/** A one metre cube, as people would export it from a CAD program. */
export const CUBE_OBJ = `o Cube
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
v 0 0 1
v 1 0 1
v 1 1 1
v 0 1 1
f 1 4 3 2
f 5 6 7 8
f 1 2 6 5
f 2 3 7 6
f 3 4 8 7
f 4 1 5 8
o Lid
v 0 1 0
v 1 1 0
v 1 1.2 0.5
f 9 10 11
`;
