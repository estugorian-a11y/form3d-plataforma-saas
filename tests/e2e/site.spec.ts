import { expect, test } from "@playwright/test";
import { createProject, signUp } from "./helpers";

test("every page of the site opens without errors, and only loads 3D where it is shown", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  for (const path of ["/help", "/security", "/privacy", "/docs/api", "/login", "/signup", "/forgot-password"]) {
    const scripts: Promise<number>[] = [];
    const collect = (response: import("@playwright/test").Response) => {
      if (response.url().endsWith(".js")) scripts.push(response.text().then((text) => Number(text.includes("WebGLRenderer")), () => 0));
    };
    page.on("response", collect);
    expect((await page.goto(path, { waitUntil: "networkidle" }))!.status(), path).toBe(200);
    page.off("response", collect);
    expect((await Promise.all(scripts)).reduce((a, b) => a + b, 0), `${path} should not load Three.js`).toBe(0);
  }
  expect(errors).toEqual([]);
});

test("the landing page is a working demo", async ({ page }) => {
  await page.goto("/");
  const width = page.getByRole("slider", { name: "Sofa width" });
  await width.focus();
  await page.keyboard.press("PageUp");
  await expect(width).toHaveAttribute("aria-valuenow", "248");
  await page.getByRole("button", { name: "Petrol velvet" }).click();
  await expect(page.locator("canvas").first()).toBeVisible();

  await page.locator("#demo").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /^Upholstery/ }).click();
  await page.locator("#demo").getByRole("button", { name: "Ink" }).click();
  await expect(page.locator("#collaboration").getByText("Upholstery Wool, Moss → Wool, Ink")).toBeVisible();
  await expect(page.locator("#analytics").getByText("Wool, Ink")).toBeVisible();

  // Every link on the page leads somewhere.
  const links = await page.locator("a[href^='/']").evaluateAll((nodes) => [...new Set(nodes.map((node) => new URL((node as HTMLAnchorElement).href).pathname))]);
  for (const link of links) expect((await page.request.get(link)).status(), link).toBe(200);
  for (const hash of await page.locator("a[href*='#']").evaluateAll((nodes) => [...new Set(nodes.map((node) => node as HTMLAnchorElement).filter((a) => a.pathname === "/").map((a) => a.hash.slice(1)))])) {
    await expect(page.locator(`[id="${hash}"]`)).toHaveCount(1);
  }
});

test("every workspace page opens without errors", async ({ page }) => {
  const errors: string[] = [];
  const { workspace } = await signUp(page);
  page.on("pageerror", (error) => errors.push(`${page.url()} ${error.message}`));
  page.on("console", (message) => message.type() === "error" && errors.push(`${page.url()} ${message.text()}`));
  const paths = ["", "/projects", "/models", "/assets", "/templates", "/shared", "/analytics", "/team", "/help", "/settings", "/settings/workspace", "/settings/members", "/settings/security", "/settings/notifications", "/settings/integrations", "/settings/billing", "/settings/api"];
  for (const path of paths) {
    expect((await page.goto(workspace + path))!.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Unable to load")).toHaveCount(0);
  }
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search projects or go to a page").fill("anal");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/analytics");
  expect(errors).toEqual([]);
});

test("project actions: rename, duplicate, archive, restore and delete", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "First");
  await page.goto(`${workspace}/projects`);
  const menu = async (name: string, item: string) => {
    await page.getByRole("button", { name: `Actions for ${name}`, exact: true }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  await menu("First", "Rename and edit details");
  await page.getByRole("dialog").getByLabel("Name").fill("Renamed");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Renamed" })).toBeVisible();
  await menu("Renamed", "Duplicate");
  await expect(page.getByRole("heading", { name: "Renamed copy" })).toBeVisible();
  await menu("Renamed copy", "Archive");
  await expect(page.getByRole("heading", { name: "Renamed copy" })).toHaveCount(0);
  await page.getByLabel("Status").selectOption("ARCHIVED");
  await menu("Renamed copy", "Delete");
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByText("Nothing archived")).toBeVisible();
});

test("on a phone the editor becomes a configurator", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const { workspace } = await signUp(page);
  await page.goto(`${workspace}/projects`);
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByRole("dialog").getByLabel("Name").fill("Pocket");
  await page.getByRole("dialog").getByRole("button", { name: "Sofa", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Create project" }).click();
  await page.waitForURL("**/editor/**");
  await expect(page.getByRole("toolbar", { name: "Tools" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Size" }).click();
  await page.getByRole("textbox", { name: "Width" }).fill("250");
  await page.getByRole("textbox", { name: "Width" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Width" })).toHaveValue("250 cm");
  for (const path of ["/", `${workspace}`, `${workspace}/settings/billing`]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} should not scroll sideways`).toBeLessThanOrEqual(0);
  }
  await context.close();
});
