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

/** The same cube as a text FBX, 100 units wide. FBX measures in centimetres. */
export const CUBE_FBX = `; FBX 7.4.0 project file
FBXHeaderExtension:  {
	FBXHeaderVersion: 1003
	FBXVersion: 7400
}
GlobalSettings:  {
	Version: 1000
	Properties70:  {
		P: "UpAxis", "int", "Integer", "",1
		P: "UnitScaleFactor", "double", "Number", "",1
	}
}
Objects:  {
	Geometry: 1000, "Geometry::Cube", "Mesh" {
		Vertices: *24 {
			a: 0,0,0,100,0,0,100,100,0,0,100,0,0,0,100,100,0,100,100,100,100,0,100,100
		}
		PolygonVertexIndex: *24 {
			a: 0,3,2,-2,4,5,6,-8,0,1,5,-5,1,2,6,-6,2,3,7,-7,3,0,4,-8
		}
		GeometryVersion: 124
	}
	Model: 2000, "Model::Cube", "Mesh" {
		Version: 232
	}
	Material: 3000, "Material::Paint", "" {
		Version: 102
		ShadingModel: "phong"
		Properties70:  {
			P: "DiffuseColor", "Color", "", "A",0.2,0.4,0.6
		}
	}
}
Connections:  {
	C: "OO",2000,0
	C: "OO",1000,2000
	C: "OO",3000,2000
}
`;

const buffer = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);

/** A triangle whose geometry lives in a second file, as many exporters write it. */
export const SPLIT_GLTF = {
  bin: Buffer.from(buffer.buffer),
  json: JSON.stringify({
    asset: { version: "2.0" },
    scenes: [{ nodes: [0] }],
    scene: 0,
    nodes: [{ mesh: 0, name: "Panel" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ uri: "panel%20data.bin", byteLength: 36 }],
  }),
};

/** A wavy one metre sheet with n × n × 2 triangles. */
export function reliefObj(n: number): string {
  const lines = ["o Relief"];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) lines.push(`v ${i / n} ${(0.05 * Math.sin(i / 7) * Math.cos(j / 9)).toFixed(5)} ${j / n}`);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j + 1;
      lines.push(`f ${a} ${a + 1} ${a + n + 2} ${a + n + 1}`);
    }
  }
  return lines.join("\n");
}
