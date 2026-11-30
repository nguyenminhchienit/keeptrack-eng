import { expect, test } from "@playwright/test";
import { createUser, login, newLearner, uniqueEmail } from "./helpers";

// Learners only work on what their teacher assigns: no self-made homework, books or levels.
test("learner cannot create homework or books, and only sees enrolled levels", async ({ page }) => {
  await newLearner(page, "Perm Learner", "perm");

  await page.goto("/homework");
  await expect(page.getByRole("heading", { name: "Homework & Units" })).toBeVisible();
  await expect(page.getByRole("button", { name: /New task/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /New course/ })).toHaveCount(0);
  await page.getByRole("tab", { name: /Courses & Units/ }).click();
  await expect(page.getByRole("button", { name: "Course actions" })).toHaveCount(0);

  await page.goto("/books");
  await expect(page.getByRole("heading", { name: "My Books" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Add book/ })).toHaveCount(0);

  await page.goto("/levels");
  await expect(page.getByRole("heading", { name: "My English Levels" })).toBeVisible();
  await expect(page.getByText("Available levels")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Enroll in/ })).toHaveCount(0);
});

test("admin can change a user's email and delete the account", async ({ page }) => {
  const adminEmail = uniqueEmail("perm-admin");
  createUser(adminEmail, "ADMIN", "Perm Admin");
  const learnerEmail = uniqueEmail("perm-target");
  createUser(learnerEmail, "USER", "Perm Target");
  const newEmail = uniqueEmail("perm-renamed");

  await login(page, adminEmail);
  await page.goto(`/admin/users?q=${encodeURIComponent(learnerEmail)}`);
  const row = page.getByRole("row").filter({ hasText: learnerEmail });
  await expect(row).toBeVisible();

  // Change email
  await row.getByRole("button", { name: "User actions" }).click();
  await page.getByRole("menuitem", { name: "Change email" }).click();
  await page.getByLabel("New email").fill(newEmail);
  await page.getByRole("button", { name: "Save email" }).click();
  await expect(page.getByText("Email updated.")).toBeVisible();

  // Delete — the confirm button stays disabled until the email is typed exactly
  await page.goto(`/admin/users?q=${encodeURIComponent(newEmail)}`);
  const renamed = page.getByRole("row").filter({ hasText: newEmail });
  await expect(renamed).toBeVisible();
  await renamed.getByRole("button", { name: "User actions" }).click();
  await page.getByRole("menuitem", { name: "Delete account" }).click();
  const confirm = page.getByRole("button", { name: "Delete permanently" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel(`Type ${newEmail} to confirm`).fill(newEmail);
  await confirm.click();
  await expect(page.getByText("Account deleted.")).toBeVisible();
  await page.goto(`/admin/users?q=${encodeURIComponent(newEmail)}`);
  await expect(page.getByRole("row").filter({ hasText: newEmail })).toHaveCount(0);

  // The deleted account can no longer sign in
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Password").fill("Learner123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
});
