import { expect, test } from "@playwright/test";
import { newLearner } from "./helpers";

test("sentence practice: grammar patterns by level and Vietnamese → English", async ({ page }) => {
  await newLearner(page, "Practice Learner", "practice");
  await page.getByRole("link", { name: "Practice", exact: true }).first().click();
  await expect(page).toHaveURL(/\/practice$/);
  await page.getByRole("link", { name: /Writing/ }).click();
  await expect(page.getByRole("heading", { name: "Sentence Practice" })).toBeVisible();

  // The level follows the learner's level (A2) and lists that level's structures.
  const level = page.getByRole("combobox", { name: "Practice level" });
  await expect(level).toContainText("A2");
  await expect(page.getByRole("button", { name: /Comparatives/ })).toBeVisible();

  // Switching level swaps the structures.
  await level.click();
  await page.getByRole("option", { name: /B2/ }).click();
  await expect(page.getByRole("button", { name: /Third conditional/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Comparatives/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Third conditional/ }).click();
  await expect(page.getByTestId("structure-formula")).toContainText("would have + V3");

  // More structures with AI: 1–10 per request, same level.
  await page.getByRole("button", { name: "More with AI" }).click();
  await expect(page.locator("#st-count")).toHaveAttribute("min", "1");
  await expect(page.locator("#st-count")).toHaveAttribute("max", "10");
  await expect(page.getByText("New B2 structures")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Own pattern.
  await page.getByRole("button", { name: "My own pattern" }).click();
  await expect(page.getByLabel("Pattern or formula")).toBeVisible();

  const check = page.getByRole("button", { name: "Check grammar" });
  await expect(check).toBeDisabled(); // nothing written yet
  const aiReady = !(await page.getByText("isn't set up on this server yet").isVisible());

  // Translation tab: Vietnamese sentences at the chosen level.
  await page.getByRole("tab", { name: /Translate|Vietnamese/ }).click();
  await expect(page.getByText("Translate Vietnamese into English")).toBeVisible();
  await expect(page.getByLabel("Grammar focus")).toContainText("Mixed grammar (B2)");
  const start = page.getByRole("button", { name: "Get sentences" });
  if (aiReady) await expect(start).toBeEnabled();
  else await expect(start).toBeDisabled();
});
