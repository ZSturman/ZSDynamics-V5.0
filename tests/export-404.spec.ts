import { expect, test } from "@playwright/test";

// Export-only (playwright.export.config.ts): `next dev` answers ungenerated static-export paths
// with 500, so only the built export, served like Firebase Hosting, can verify this contract.
// Production is covered in tests/production/portfolio-production.spec.ts.
test("unknown project and article paths return the exported 404 page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of ["/projects/definitely-not-a-project", "/articles/definitely-not-an-article"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await page.waitForLoadState("networkidle"); // let link prefetches finish; WebKit reports cancelled ones
    await expect(page.getByText(/could not be found/i).first()).toBeVisible();
    await expect(page.getByTestId("project-case-study")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("the former Experience page redirects to Résumé", async ({ request }) => {
  const response = await request.get("/experience", { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(response.headers().location).toBe("/resume");
});

test("the former Apps page redirects to Software", async ({ page, request }) => {
  const response = await request.get("/apps", { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  await page.goto("/apps");
  await expect(page).toHaveURL(/\/software$/);
  await expect(page.getByRole("heading", { level: 1, name: "Get my software" })).toBeVisible();
});
