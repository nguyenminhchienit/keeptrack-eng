import { expect, test } from "@playwright/test";
import { expectSheetStructure, newLearner } from "./helpers";

const PAGES = ["/dashboard", "/sheet", "/calendar", "/attendance", "/homework", "/books", "/vocabulary", "/spaced-repetition", "/analytics", "/practice", "/practice/listening", "/practice/speaking", "/practice/reading", "/practice/writing", "/levels", "/materials", "/notifications", "/settings"];

test("mobile: all 267 cells available and no horizontal page overflow", async ({ page }) => {
  await newLearner(page, "Mobile Tester", "mobile");
  await page.goto("/sheet");
  await expectSheetStructure(page);
  // Cells remain tappable on a phone.
  await page.locator('[data-cell="hours-1"]').tap();
  await expect(page.locator('[data-cell="hours-1"]')).toHaveAttribute("data-on", "true");

  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(1);
  }

  // Mobile navigation drawer works.
  await page.getByRole("button", { name: "Open navigation" }).tap();
  await page.getByRole("dialog").getByRole("link", { name: "Vocabulary" }).tap();
  await expect(page).toHaveURL(/\/vocabulary/);
});
