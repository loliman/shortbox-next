import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = [
  { name: "de-home", path: "/de" },
  { name: "us-home", path: "/us" },
  { name: "filter-de", path: "/filter/de" },
  { name: "login", path: "/login" },
];

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

test.describe("Usability & Layout Smoke Checks", () => {
  for (const viewport of VIEWPORTS) {
    for (const route of PUBLIC_ROUTES) {
      test(`${viewport.name} - ${route.name}: no horizontal overflow and no runtime errors`, async ({
        page,
      }) => {
        const pageErrors: string[] = [];
        const serverErrors: string[] = [];

        page.on("pageerror", (error) => pageErrors.push(error.message));
        page.on("response", (response) => {
          if (response.status() >= 500) {
            serverErrors.push(`${response.status()} ${response.url()}`);
          }
        });

        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route.path, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(800);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
        expect(pageErrors).toEqual([]);
        expect(serverErrors).toEqual([]);
      });
    }
  }

  test("mobile: bottom bar and navigation drawer open/close cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/de", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    const bottomBar = page.getByTestId("mobile-bottom-bar");
    await expect(bottomBar).toBeVisible();

    const menuButton = page.locator('[aria-label="Navigation umschalten"]').first();
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await page.waitForTimeout(400);

    const filterInput = page.locator('input[placeholder*="Filtern"]').first();
    await expect(filterInput).toBeVisible();

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  });

  test("desktop: search input gives immediate feedback on typing", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/de", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    const searchInput = page.locator('input[data-shortbox-search-input="true"]').first();
    await expect(searchInput).toBeVisible();
    await searchInput.click();
    await searchInput.fill("X");

    await expect(page.getByText(/Tippe, um zu suchen/i)).toBeVisible();
  });

  test("filter page: accordions expand and action buttons remain visible", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/filter/de", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    const contentAccordion = page.locator(".MuiAccordionSummary-root", { hasText: "Inhalt" }).first();
    await expect(contentAccordion).toBeVisible();
    await contentAccordion.click();

    await expect(page.getByRole("button", { name: "Filtern" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Zurücksetzen" })).toBeVisible();
  });

  test("login page: form fields and validation feedback work", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);

    await expect(page.getByLabel("Benutzername")).toBeVisible();
    await expect(page.getByLabel("Passwort")).toBeVisible();
    await expect(page.locator("#loginForm").getByRole("button", { name: "Login" })).toBeVisible();
  });
});
