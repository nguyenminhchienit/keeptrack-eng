import { expect, test } from "@playwright/test";
import { createUser, login, newLearner, uniqueEmail } from "./helpers";

test("AI vocabulary generator: topic, level and a 10–30 word range", async ({ page }) => {
  await newLearner(page, "AI Learner", "ai");
  await page.goto("/vocabulary");
  await page.getByRole("button", { name: "Generate with AI" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Generate vocabulary with AI" })).toBeVisible();

  // Topic chips fill the topic; the level defaults to the learner's level (A2).
  await dialog.getByRole("button", { name: "Food & cooking", exact: true }).click();
  await expect(dialog.getByLabel("Topic")).toHaveValue("Food & cooking");
  await expect(dialog.getByLabel("Level")).toContainText("A2");

  // 10 to 30 words per request.
  const slider = dialog.locator("#gen-count");
  await expect(slider).toHaveAttribute("min", "10");
  await expect(slider).toHaveAttribute("max", "30");
  await slider.fill("30");
  const submit = dialog.getByRole("button", { name: "Generate 30 words" });
  await expect(submit).toBeVisible();

  // Without a Groq key the dialog says so instead of failing later.
  if (await dialog.getByText("isn't set up on this server yet").isVisible()) await expect(submit).toBeDisabled();
  else await expect(submit).toBeEnabled();
});

test("teachers generate vocabulary for a class from Assignments", async ({ page }) => {
  const email = uniqueEmail("ai-teacher");
  createUser(email, "TEACHER", "AI Teacher");
  await login(page, email);
  await page.getByRole("button", { name: "New class" }).first().click();
  await page.getByRole("dialog").getByLabel("Class name").fill("AI Class");
  await page.getByRole("dialog").getByRole("button", { name: "Create class" }).click();
  await page.waitForURL(/\/classes\/[0-9a-f-]+$/);

  // Shortcut on the class page opens the generator for that class.
  await page.getByRole("link", { name: "Vocabulary with AI" }).click();
  await expect(page).toHaveURL(/\/teaching\/assignments\?ai=/);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Generate vocabulary for a class" })).toBeVisible();
  await expect(dialog.getByLabel("Class")).toContainText("AI Class");
  await expect(dialog.locator("#ai-as-count")).toHaveAttribute("min", "10");
  await expect(dialog.locator("#ai-as-count")).toHaveAttribute("max", "30");
  await page.keyboard.press("Escape");

  // And it is always on the Assignments toolbar.
  await expect(page.getByRole("button", { name: "Generate with AI" }).first()).toBeVisible();
});
