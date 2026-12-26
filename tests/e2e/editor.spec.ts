import { expect, test } from "@playwright/test";
import { createProject, CUBE_FBX, CUBE_OBJ, editorReady, reliefObj, saved, signUp, SPLIT_GLTF, treeItem } from "./helpers";

test("design a product: size, components, materials, undo and autosave", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { workspace } = await signUp(page);
  const editor = await createProject(page, workspace, "Harbour sofa");
  await treeItem(page, "Sofa").click();

  const width = page.getByRole("textbox", { name: "Width" });
  await expect(width).toHaveValue("228 cm");
  await width.fill("3 m");
  await width.press("Enter");
  await expect(width).toHaveValue("300 cm");
  await page.getByRole("radio", { name: "Sled" }).click();
  // A sled base only comes in metal, so the material follows.
  await expect(page.getByRole("button", { name: /^Legs Powder-coated/ })).toBeVisible();
  await page.getByRole("button", { name: /^Upholstery/ }).click();
  await page.getByRole("button", { name: "Fabric", exact: true }).click();
  await page.getByRole("button", { name: "Moss" }).click();
  await expect(page.getByRole("button", { name: /^Upholstery Wool, Moss/ })).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /^Upholstery Wool, Oat/ })).toBeVisible();
  await page.locator("canvas").hover();
  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByRole("button", { name: /^Upholstery Wool, Moss/ })).toBeVisible();

  await saved(page);
  await page.goto(editor);
  await editorReady(page);
  await treeItem(page, "Sofa").click();
  await expect(page.getByRole("textbox", { name: "Width" })).toHaveValue("300 cm");
  expect(errors).toEqual([]);
});

test("move with the gizmo, pick components in the view, group and use shortcuts", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Studio", "Table");
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  // First click selects the product, the second one of its components.
  let height = 0;
  for (const offset of [150, 130, 110, 90, 70, 50]) {
    await page.mouse.click(centre.x, centre.y - offset);
    await page.waitForTimeout(150);
    height = offset;
    if ((await treeItem(page, "Table").getAttribute("aria-selected")) === "true") break;
  }
  await expect(treeItem(page, "Table")).toHaveAttribute("aria-selected", "true");
  await page.mouse.click(centre.x, centre.y - height);
  await expect(page.getByText("Component of Table")).toBeVisible();
  await page.keyboard.press("Escape");
  await treeItem(page, "Table").click();

  await page.keyboard.press("g");
  await expect(page.getByRole("button", { name: "Move", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("radio", { name: "Advanced" }).click();
  const y = page.getByRole("textbox", { name: "Position Y" });
  await expect(y).toHaveValue("0 cm");
  await y.fill("50");
  await y.press("Enter");
  await expect(y).toHaveValue("50 cm");

  await canvas.hover({ position: { x: 20, y: box.height - 20 } });
  await page.keyboard.press("Control+d");
  await expect(treeItem(page, "Table 2")).toBeVisible();
  await treeItem(page, "Table").first().click();
  await treeItem(page, "Table 2").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+g");
  await expect(treeItem(page, "Group")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Delete");
  await expect(treeItem(page, "Group")).toHaveCount(0);
  await expect(page.getByText("This scene is empty")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(treeItem(page, "Table 2")).toBeVisible();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
});

test("dragging the gizmo is one undo step", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Gizmo", "Table");
  await treeItem(page, "Table").click();
  await page.getByRole("radio", { name: "Advanced" }).click();
  await page.keyboard.press("g");
  await page.waitForTimeout(500);
  const position = page.getByRole("textbox", { name: "Position Y" });
  // The vertical arrow starts at the centre of the footprint, which the camera frames near the middle of the view.
  const box = (await page.locator("canvas").boundingBox())!;
  let moved = false;
  for (let dy = 20; dy <= 200 && !moved; dy += 14) {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2 + 100 - dy];
    await page.mouse.move(x, y);
    await page.waitForTimeout(60);
    await page.mouse.down();
    await page.mouse.move(x, y - 40, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    moved = (await position.count()) === 1 && (await position.inputValue()) !== "0 cm";
    if (!moved && (await treeItem(page, "Table").getAttribute("aria-selected")) !== "true") await treeItem(page, "Table").click();
  }
  expect(moved).toBe(true);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(position).toHaveValue("0 cm");
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
});

test("import an OBJ file, correct its unit, edit a part and reuse it", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Import", null);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload a model" }).click();
  await (await chooser).setFiles({ name: "steel_box.obj", mimeType: "text/plain", buffer: Buffer.from(CUBE_OBJ) });

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Name")).toHaveValue("steel box");
  await expect(dialog.getByText("100 cm × 120 cm × 100 cm")).toBeVisible();
  await dialog.getByLabel("Units in the file").selectOption("in");
  await expect(dialog.getByText("2.5 cm × 3 cm × 2.5 cm")).toBeVisible();
  await dialog.getByLabel("Units in the file").selectOption("m");
  await dialog.getByRole("button", { name: "Add model" }).click();

  await expect(treeItem(page, "steel box")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("textbox", { name: "Height" })).toHaveValue("120 cm");
  await treeItem(page, "steel box").press("ArrowRight");
  await treeItem(page, "Lid").click();
  await expect(page.getByText("Component of steel box")).toBeVisible();
  await page.getByRole("button", { name: "Metal", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Own material/ })).toBeVisible();

  await treeItem(page, "steel box").click();
  await page.getByRole("button", { name: "Optimise" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Optimise" }).click();
  // Thirteen triangles cannot get smaller, and the tool says so instead of pretending.
  await expect(page.getByRole("dialog").getByText("This file is already as small as these settings make it.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog").getByRole("button", { name: "Use this version" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await saved(page);

  await page.goto(`${workspace}/models`);
  await expect(page.getByRole("heading", { name: "steel box" })).toBeVisible();
  await page.getByRole("button", { name: "Actions for steel box" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByText("It is used in 1 project")).toBeVisible();
});

test("variants, comparison and versions", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Variants");
  await page.getByRole("radio", { name: "Variants" }).click();
  const save = async (name: string) => {
    await page.getByRole("button", { name: "Save as variant" }).click();
    await page.getByLabel("Variant name").fill(name);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: `Switch to ${name}` })).toBeVisible();
  };
  await save("Cognac");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Version 1 saved")).toBeVisible();

  await page.getByRole("radio", { name: "Design" }).click();
  await treeItem(page, "Sofa").click();
  await page.getByRole("radio", { name: "Slim" }).click();
  await page.getByRole("radio", { name: "Variants" }).click();
  await save("Slim");
  await page.getByRole("button", { name: "Compare" }).click();
  const compare = page.getByRole("dialog");
  await expect(compare.getByRole("row", { name: /Armrests Classic Slim/ })).toBeVisible();
  await expect(compare.getByRole("row", { name: /Width/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("radio", { name: "Versions" }).click();
  await page.getByRole("button", { name: "Save a version" }).last().click();
  await expect(page.getByText("Armrests Classic → Slim")).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Restored from version 1")).toBeVisible();
  await page.getByRole("radio", { name: "Design" }).click();
  await expect(page.getByRole("radio", { name: "Classic" })).toBeChecked();
});

test("the assistant proposes, and only Apply changes the design", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Lamp", "Floor lamp");
  await treeItem(page, "Floor lamp").click();
  await page.getByRole("button", { name: "AI Assistant" }).click();
  await expect(page.getByText("No AI model is connected")).toBeVisible();
  const stem = page.getByRole("button", { name: /^Stem/ });
  await expect(stem).toContainText("Brass");

  await page.getByLabel("Request", { exact: true }).fill("Create a modern black aluminum version");
  await page.getByLabel("Request", { exact: true }).press("Enter");
  await page.getByRole("region", { name: "AI Assistant" }).getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(/^Previewing/)).toBeVisible();
  await expect(stem).toContainText("Brass");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/^Previewing/)).toHaveCount(0);

  await page.getByLabel("Request", { exact: true }).fill("Create a modern black aluminum version");
  await page.getByLabel("Request", { exact: true }).press("Enter");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(stem).toContainText("Anodised aluminium, Black");
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(stem).toContainText("Brass");
});

test("edits made offline survive and are synced on request", async ({ page, context }) => {
  const { workspace } = await signUp(page);
  const editor = await createProject(page, workspace, "Offline");
  await treeItem(page, "Sofa").click();
  await context.setOffline(true);
  await page.getByRole("radio", { name: "Wide" }).click();
  await expect(page.getByText("Offline changes detected")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Sync changes" }).click();
  await saved(page);
  await page.goto(editor);
  await editorReady(page);
  await treeItem(page, "Sofa").click();
  await expect(page.getByRole("radio", { name: "Wide" })).toBeChecked();
});

test("import FBX, and glTF made of several files", async ({ page }) => {
  const { workspace } = await signUp(page);
  await page.goto(`${workspace}/models`);
  const dialog = page.getByRole("dialog");
  const choose = async (files: { name: string; mimeType: string; buffer: Buffer }[]) => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /Choose files|Upload model/ }).click();
    await (await chooser).setFiles(files);
  };
  await choose([{ name: "crate.fbx", mimeType: "application/octet-stream", buffer: Buffer.from(CUBE_FBX) }]);
  await expect(dialog.getByText("100 cm × 100 cm × 100 cm")).toBeVisible();
  await dialog.getByRole("button", { name: "Add model" }).click();
  await expect(page.getByRole("heading", { name: "crate" })).toBeVisible();

  const gltf = { name: "panel.gltf", mimeType: "model/gltf+json", buffer: Buffer.from(SPLIT_GLTF.json) };
  await choose([gltf]);
  await expect(dialog.getByText("This file needs panel data.bin.")).toBeVisible();
  await page.keyboard.press("Escape");
  await choose([gltf, { name: "panel data.bin", mimeType: "application/octet-stream", buffer: SPLIT_GLTF.bin }]);
  await expect(dialog.getByText(/GLTF, .* 1 triangles/)).toBeVisible();
  await dialog.getByRole("button", { name: "Add model" }).click();
  await expect(page.getByRole("heading", { name: "panel" })).toBeVisible();
});

test("optimising a dense model creates a smaller version that loads", async ({ page }) => {
  const { workspace } = await signUp(page);
  await createProject(page, workspace, "Dense", null);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload a model" }).click();
  await (await chooser).setFiles({ name: "relief.obj", mimeType: "text/plain", buffer: Buffer.from(reliefObj(90)) });
  await page.getByRole("dialog").getByRole("button", { name: "Add model" }).click();
  await expect(treeItem(page, "relief")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Optimise" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Lighter" }).click();
  await dialog.getByRole("button", { name: "Optimise" }).click();
  await expect(dialog.getByText(/^\d+% smaller\.$/)).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: "Use this version" }).click();
  await expect(page.getByText("Now using the optimised version")).toBeVisible();
  await expect(page.getByText("2 (latest)")).toBeVisible();
  await expect(page.getByText(/^[1-9][\d,]* triangles$/).last()).toBeVisible();
  await expect(page.getByText("Unable to load this model.")).toHaveCount(0);
});
