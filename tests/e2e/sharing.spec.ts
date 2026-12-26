import { expect, test } from "@playwright/test";
import { createProject, PASSWORD, signUp, treeItem } from "./helpers";

test("publish, open as a customer, and see it in analytics", async ({ page, browser }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Showroom sofa");
  await page.getByRole("button", { name: "Publish" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Showroom sofa" });
  await dialog.getByRole("button", { name: "Create public link" }).click();
  const url = (await dialog.getByRole("link", { name: "Open Public link" }).getAttribute("href"))!;
  await dialog.getByRole("switch", { name: "Embed on a website" }).click();
  await expect(dialog.getByLabel("Embed code")).toContainText("embed.js");
  const embed = url.replace("/v/", "/embed/");

  const visitor = await browser.newContext();
  const customer = await visitor.newPage();
  const response = await customer.goto(url);
  // The page must not carry anything about the people or workspace behind the product.
  const html = await response!.text();
  expect(html).not.toContain("example.com");
  expect(html).not.toContain("Casa Moreno");
  await expect(customer.getByRole("heading", { name: "Showroom sofa" })).toBeVisible();
  await expect(customer.getByText("Loading Showroom sofa")).toHaveCount(0, { timeout: 30_000 });
  await customer.getByRole("button", { name: /^Upholstery/ }).click();
  await customer.getByRole("button", { name: "Black" }).click();
  await customer.waitForTimeout(1200);
  await customer.getByRole("button", { name: "Start over" }).click();
  await expect(customer.getByRole("button", { name: /^Upholstery Aniline, Cognac/ })).toBeVisible();

  const framed = await visitor.request.get(embed);
  expect(framed.headers()["content-security-policy"]).toContain("frame-ancestors *");
  expect((await visitor.request.get(url)).headers()["content-security-policy"]).toContain("frame-ancestors 'none'");

  await page.goto(`${workspace}/analytics`);
  await expect(page.getByText("Aniline, Black")).toBeVisible();
  await expect(page.locator("dd").first()).toHaveText("1");

  await page.goto(`${workspace}/shared`);
  await page.getByRole("button", { name: "Manage links of Showroom sofa" }).click();
  await page.getByRole("button", { name: "Settings of Public link" }).click();
  await page.getByRole("button", { name: "Revoke link" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke link" }).click();
  await expect(page.getByText("Link revoked")).toBeVisible();
  await customer.goto(url);
  await expect(customer.getByRole("heading", { name: "This link is not available" })).toBeVisible();
  await visitor.close();
});

test("an embedded product talks to the page around it", async ({ page, browser, baseURL }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Embedded", "Wireless speaker");
  await page.getByRole("button", { name: "Publish" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create public link" }).click();
  const token = (await dialog.getByRole("link", { name: "Open Public link" }).getAttribute("href"))!.split("/").at(-1)!;
  await dialog.getByRole("switch", { name: "Embed on a website" }).click();
  await expect(dialog.getByLabel("Embed code")).toBeVisible();

  const visitor = await browser.newContext();
  const shop = await visitor.newPage();
  await shop.route("http://shop.test/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<div data-form3d="${token}" style="height:600px"></div><output></output>
        <script>document.addEventListener("form3d:change", (e) => { document.querySelector("output").textContent = JSON.stringify(e.detail); });
        document.addEventListener("form3d:ready", () => { document.title = "ready"; });</script>
        <script src="${baseURL}/embed.js"></script>`,
    }),
  );
  await shop.goto("http://shop.test/");
  await expect(shop).toHaveTitle("ready", { timeout: 40_000 });
  const frame = shop.frameLocator("iframe");
  await frame.getByRole("button", { name: /^Enclosure/ }).click();
  await frame.getByRole("button", { name: "Oak", exact: true }).click();
  await expect(shop.locator("output")).toContainText('"Oak, Natural"');
  await shop.evaluate((t) => (window as unknown as { Form3D: { conversion: (token: string, details: object) => void } }).Form3D.conversion(t, { label: "Quote requested" }), token);
  await shop.waitForTimeout(1200);
  await page.goto(`${workspace}/analytics`);
  await expect(page.locator("div", { has: page.getByText("Conversions", { exact: true }) }).last()).toContainText("1");
  await visitor.close();
});

test("private links ask for the password", async ({ page, browser }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Confidential", "Wristwatch");
  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create private link" }).click();
  const url = (await dialog.getByRole("link", { name: "Open Private link" }).getAttribute("href"))!;
  const visitor = await browser.newContext();
  const guest = await visitor.newPage();
  await guest.goto(url);
  await expect(guest.getByRole("heading", { name: "Sign in to open this link" })).toBeVisible();

  await dialog.getByLabel("Password").fill("showroom");
  await dialog.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Link updated")).toBeVisible();
  await guest.goto(url);
  await guest.getByLabel("Password").fill("wrong");
  await guest.getByRole("button", { name: "Open" }).click();
  await expect(guest.getByText("This password is not correct.")).toBeVisible();
  await guest.getByLabel("Password").fill("showroom");
  await guest.getByRole("button", { name: "Open" }).click();
  await expect(guest.getByRole("heading", { name: "Confidential" })).toBeVisible();
  await visitor.close();
});

test("workspaces are closed to strangers, and invitations open them with the right role", async ({ page, browser }) => {
  const { workspace } = await signUp(page, "Olga Prieto");
  const editor = await createProject(page, workspace, "Internal", "Table");
  const other = await browser.newContext();
  const stranger = await other.newPage();
  const { email } = await signUp(stranger, "Sam Ruiz");
  await stranger.goto(editor);
  await expect(stranger.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await stranger.goto(workspace);
  await expect(stranger.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  const id = editor.split("/").at(-1)!;
  expect((await other.request.get(`/api/projects/${id}/document`)).status()).toBe(404);
  // A write without our own page behind it is refused before anything else.
  expect((await other.request.put(`/api/projects/${id}/document`, { data: {}, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(403);

  await page.goto(`${workspace}/team?invite=1`);
  await page.getByRole("dialog").getByLabel("Email").fill(email);
  await page.getByRole("dialog").getByLabel("Role").selectOption("VIEWER");
  await page.getByRole("button", { name: "Create invitation" }).click();
  const link = await page.getByLabel("Invitation link").inputValue();
  await stranger.goto(link);
  await stranger.getByRole("button", { name: "Accept invitation" }).click();
  await stranger.waitForURL(`**${workspace}`);
  await stranger.goto(editor);
  await expect(stranger.getByText("View only")).toBeVisible();
  await expect(stranger.getByRole("button", { name: "Publish" })).toHaveCount(0);
  await treeItem(stranger, "Table").click();
  await expect(stranger.getByRole("textbox", { name: "Width" })).toBeDisabled();
  await other.close();
});

test("signing in and out, wrong passwords and revoked devices", async ({ page, browser }) => {
  const { email, workspace } = await signUp(page);
  const second = await browser.newContext();
  const laptop = await second.newPage();
  await laptop.goto(`/login?next=${workspace}/projects`);
  await laptop.getByRole("button", { name: "Continue with Email" }).click();
  await laptop.getByLabel("Work email").fill(email);
  await laptop.getByLabel("Password").fill("not the password");
  await laptop.getByRole("button", { name: "Sign in" }).click();
  await expect(laptop.getByText("The email or password is not correct.")).toBeVisible();
  await laptop.getByLabel("Work email").fill(email);
  await laptop.getByLabel("Password").fill(PASSWORD);
  await laptop.getByRole("button", { name: "Sign in" }).click();
  // Compared by path: the sign-in address also ends in this one, as its `next` parameter.
  await laptop.waitForURL((url) => url.pathname === `${workspace}/projects`);

  await page.goto(`${workspace}/settings/security`);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByText("Device signed out")).toBeVisible();
  await laptop.goto(`${workspace}/projects`);
  await expect(laptop).toHaveURL(/\/login/);
  await second.close();

  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("/");
  await page.goto(workspace);
  await expect(page).toHaveURL(/\/login/);
});

test("the API answers with a key from settings", async ({ page, request }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Catalogue");
  await page.goto(`${workspace}/settings/api`);
  await page.getByRole("button", { name: "Create API key" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Shop");
  await page.getByRole("dialog").getByRole("radio", { name: "Read and write" }).click();
  await page.getByRole("button", { name: "Create key" }).click();
  const key = await page.getByLabel("API key", { exact: true }).inputValue();
  const headers = { authorization: `Bearer ${key}` };
  const { data } = await (await request.get("/api/v1/projects", { headers })).json();
  expect(data).toMatchObject([{ name: "Catalogue", status: "draft" }]);
  expect((await request.get("/api/v1/projects")).status()).toBe(401);
  const created = await request.post("/api/v1/projects", { headers, data: { name: "From the API", template: "chair" } });
  expect(created.status()).toBe(201);
  expect((await request.post("/api/v1/projects", { headers, data: { name: "" } })).status()).toBe(422);
});
