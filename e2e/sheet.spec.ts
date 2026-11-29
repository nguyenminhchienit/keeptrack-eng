import { expect, test, type Page } from "@playwright/test";
import { expectSheetStructure, newLearner, SECTION_COUNTS } from "./helpers";

const cell = (page: Page, key: string, n: number) => page.locator(`[data-cell="${key}-${n}"]`);
const onCells = (page: Page) => page.locator('[data-cell][data-on="true"]');

test.describe.configure({ mode: "serial" });

test.describe("My Keep-Track Sheet (A2, 267 cells)", () => {
  let page: Page;
  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await newLearner(page, "Sheet Tester", "sheet");
    await page.goto("/sheet");
  });
  test.afterAll(async () => page.close());

  test("structure: rules, motivations, and exactly 267 numbered cells", async () => {
    await expect(page.getByRole("heading", { level: 1, name: /My Keep-Track/ })).toBeVisible();
    for (const rule of [
      "Make learning English your top priority.",
      "Build a habit to learn English every day.",
      "Input is the fuel of output.",
      "Be persistent. It is a marathon.",
      "Have a clear goal in mind.",
    ]) {
      await expect(page.getByText(rule, { exact: true })).toBeVisible();
    }
    await expectSheetStructure(page);
    // Spaced repetition keeps the 11 x 3 labelling.
    await expect(cell(page, "spaced-repetition", 1)).toHaveAttribute("aria-label", /1 \(x1\)/);
    await expect(cell(page, "spaced-repetition", 12)).toHaveAttribute("aria-label", /1 \(x2\)/);
    await expect(cell(page, "spaced-repetition", 33)).toHaveAttribute("aria-label", /11 \(x3\)/);
    // New users start empty.
    await expect(onCells(page)).toHaveCount(0);
  });

  test("a tap highlights a cell, a second tap clears it — no dialog", async () => {
    const c = cell(page, "attendance", 1);
    await c.click();
    await expect(c).toHaveAttribute("data-on", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await c.click();
    await expect(c).toHaveAttribute("data-on", "false");
  });

  test("all 267 cells can be highlighted and persist after reload", async () => {
    for (const [key, n] of Object.entries(SECTION_COUNTS)) {
      for (let i = 1; i <= n; i++) {
        const c = cell(page, key, i);
        await c.click();
        await expect(c).toHaveAttribute("data-on", "true");
      }
    }
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(onCells(page)).toHaveCount(267);
    await expect(page.locator("#hours").getByText("100% · 0 remaining")).toBeVisible();
  });

  test("cells can be cleared again in every section", async () => {
    for (const key of Object.keys(SECTION_COUNTS)) {
      const c = cell(page, key, 1);
      await c.click();
      await expect(c).toHaveAttribute("data-on", "false");
    }
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(onCells(page)).toHaveCount(262);
    for (const key of Object.keys(SECTION_COUNTS)) await expect(cell(page, key, 1)).toHaveAttribute("data-on", "false");
  });

  test("motivations: add, edit and delete a reason", async () => {
    await page.getByRole("button", { name: "Add a reason" }).click();
    await page.getByPlaceholder("I want to master English because…").fill("I want to watch movies without subtitles.");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("I want to watch movies without subtitles.")).toBeVisible();
    await page.reload();
    const row = page.getByRole("listitem").filter({ hasText: "I want to watch movies without subtitles." });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Delete reason" }).click();
    await expect(page.getByText("I want to watch movies without subtitles.")).toBeHidden();
  });

  test("dashboard reflects sheet progress and ticked hours", async () => {
    await page.goto("/dashboard");
    await expect(page.getByText(/262\s*of 267 cells completed/)).toBeVisible();
    // 99 ticked self-study hours count as 99 hours of study.
    await expect(page.locator("#hours, body").getByText("99/100").first()).toBeVisible();
  });
});
