import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, page }) => {
  page.on("pageerror", error => console.error(`Collection browser error: ${error.stack || error.message}`));
  page.on("requestfailed", request => console.error(`Collection request failed: ${request.failure()?.errorText} ${request.url()}`));
  await context.addInitScript(() => {
    (window as Window & { __ZS_DISABLE_ANALYTICS__?: boolean }).__ZS_DISABLE_ANALYTICS__ = true;
  });
  await context.route(/https:\/\/[^/]*(google-analytics\.com|googletagmanager\.com)\//, route => route.abort());
});

type Item = { id: string; type: string; path: string; thumbnail?: string; status?: string; previewFrames?: string[]; resources?: Array<{ url: string; category?: string; label: string }> };
type Group = { label: string; items: Item[] };

async function loadProject(request: import("@playwright/test").APIRequestContext) {
  const response = await request.get("/api/projects/3d-models-collection.json");
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  return data as { collection: Record<string, Group> };
}

function readGlb(bytes: Buffer) {
  expect(bytes.toString("ascii", 0, 4)).toBe("glTF");
  const length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.toString("utf8", 20, 20 + length));
}

test("collection tabs load every preview", async ({ page, request }) => {
  const project = await loadProject(request);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/projects/3d-models-collection");
  await expect(page.getByRole("heading", { name: "Blender 3D Modeling", exact: true }).first()).toBeVisible();
  for (const [name, group] of Object.entries(project.collection)) {
    await page.getByRole("tab", { name, exact: true }).click();
    const panel = page.getByRole("tabpanel").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(panel.locator('[data-testid="collection-item-card"]')).toHaveCount(group.items.length);
    await expect(panel.locator('[data-testid="collection-item-status"]')).toHaveCount(group.items.filter(item => item.status).length);
    for (const image of await panel.locator("img").all()) {
      await image.scrollIntoViewIfNeeded();
      const source = `${name}: ${await image.getAttribute("alt")} ${await image.getAttribute("src")}`;
      await expect.poll(() => image.evaluate(element =>
        (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0), { timeout: 30_000, message: source }).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});

test("published GLBs, animation clips and downloads", async ({ request }) => {
  const project = await loadProject(request);
  const items = Object.entries(project.collection)
    .filter(([name]) => name !== "In use" && name !== "Breakdowns")
    .flatMap(([, group]) => group.items);
  expect(items.length).toBeGreaterThanOrEqual(70);
  const clips: Record<string, string[]> = {};
  for (const item of items.filter(item => item.type === "3d-model")) {
    const file = await request.get(item.path);
    expect(file.ok(), item.id).toBe(true);
    const gltf = readGlb(await file.body());
    expect(gltf.meshes.length, item.id).toBeGreaterThanOrEqual(item.id === "under-desk-drawer" ? 4 : 1);
    clips[item.id] = (gltf.animations || []).map((animation: { name: string }) => animation.name);
  }
  expect(clips["robot"]).toEqual(["Walk", "Idle", "Wave", "Dance", "Jump", "Duck", "Stretch", "All moves", "Death"]);
  expect(clips["robot-remake"]).toEqual(clips["robot"]);
  expect(clips["main-character"]).toEqual(["Idle", "Walk", "Run", "Sneak", "Crouch", "Jump", "Wave", "Look around", "Death", "Fall forward"]);
  expect(clips["long-neck"]).toEqual(["Idle", "Walk"]);
  expect(clips["vic-animation-set"]).toEqual(["Idle", "Walk", "Run", "Swim", "Out of breath"]);
  for (const id of ["glowing-cubes", "rigid-body-bowl", "ediacaran-fronds", "under-desk-drawer", "mega-case-remake-exploded"]) {
    expect(clips[id], id).toHaveLength(1);
  }
  for (const item of items) {
    for (const resource of (item.resources || []).filter(resource => resource.category === "download")) {
      const file = await request.get(resource.url);
      expect(file.ok(), `${item.id} ${resource.url}`).toBe(true);
      const head = (await file.body()).subarray(0, 4).toString("binary");
      if (resource.url.endsWith(".zip")) expect(head, item.id).toBe("PK\u0003\u0004");
      if (resource.url.endsWith(".glb")) expect(head, item.id).toBe("glTF");
      if (resource.url.endsWith(".stl")) expect((await file.body()).length, item.id).toBeGreaterThan(84);
    }
  }
});

test("Big Bang plays its scene-camera film and keeps the GLB download", async ({ request }) => {
  const project = await loadProject(request);
  const item = Object.values(project.collection).flatMap(section => section.items).find(entry => entry.id === "big-bang")!;
  expect(item.type).toBe("video");
  expect(item.previewFrames?.length).toBeGreaterThan(0);
  const film = await request.get(item.path);
  expect(film.ok()).toBe(true);
  expect((await film.body()).toString("ascii", 4, 8)).toBe("ftyp");
  expect((item.resources || []).some(resource => resource.url.endsWith(".glb"))).toBe(true);
});

test("breakdowns tab plays the turntable reel", async ({ request }) => {
  const project = await loadProject(request);
  const reel = project.collection["Breakdowns"].items.find(item => item.id === "character-turntables")!;
  expect(reel.type).toBe("video");
  const file = await request.get(reel.path);
  expect(file.ok()).toBe(true);
  expect((await file.body()).toString("ascii", 4, 8)).toBe("ftyp");
});

test("robot viewer plays and switches clips; withheld models offer no download", async ({ page }, testInfo) => {
  await page.goto("/projects/3d-models-collection");
  await page.getByRole("tab", { name: "Characters", exact: true }).click();
  const loaded = page.waitForResponse(response => /robot-[^/]+\.glb/.test(response.url()) && response.ok());
  await page.locator('[data-testid="collection-item-card"][data-collection-item-id="robot"]').click();
  await loaded;
  const viewer = page.getByTestId("collection-fullscreen");
  await expect(viewer.getByRole("heading", { name: "Robot", exact: true })).toBeVisible();
  await expect(viewer.locator("canvas")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Pause animation" })).toBeVisible();
  await viewer.getByRole("button", { name: "Death", exact: true }).click();
  await expect(viewer.getByRole("button", { name: "Death", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Robot's download is withheld while its ownership is reviewed (catalog page.download_hold).
  await expect(viewer.getByTestId("collection-model-viewer").getByRole("link", { name: /Download/ })).toHaveCount(0);
  await page.screenshot({ path: `artifacts/3d-models-${testInfo.project.name}.png` });
  await viewer.getByRole("button", { name: "Close preview" }).click();
  await expect(viewer).toHaveCount(0);
});

test("a verified printable model offers its STL and GLB in the viewer", async ({ page }) => {
  await page.goto("/projects/3d-models-collection");
  await page.getByRole("tab", { name: "Product design", exact: true }).click();
  await page.locator('[data-testid="collection-item-card"][data-collection-item-id="can-holder"]').click();
  const viewer = page.getByTestId("collection-fullscreen");
  await expect(viewer.getByRole("heading", { name: "Wall Can Holder", exact: true })).toBeVisible();
  const links = viewer.getByTestId("collection-model-viewer");
  await expect(links.getByRole("link", { name: "Download STL", exact: true })).toHaveAttribute("download", "");
  await expect(links.getByRole("link", { name: "Download GLB", exact: true })).toHaveAttribute("download", "");
});
