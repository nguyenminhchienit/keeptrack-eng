import { expect, test } from "@playwright/test";
import { PASSWORD, createUser, login, uniqueEmail } from "./helpers";

test.describe("authentication", () => {
  test("protected routes redirect to login", async ({ page }) => {
    await page.goto("/sheet");
    await expect(page).toHaveURL(/\/login\?next=%2Fsheet/);
  });

  test("self-registration is disabled", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText(/Accounts are created by your teacher or an administrator/)).toBeVisible();
    await expect(page.getByRole("link", { name: /create an account/i })).toHaveCount(0);
    // The old sign-up URL no longer exists; visitors end up on the login page.
    await page.goto("/register");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
  });

  test("login, logout and reject a wrong password", async ({ page }) => {
    const email = uniqueEmail("auth");
    createUser(email, "USER", "Auth Tester");
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("WrongPass1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Incorrect email or password.")).toBeVisible();

    await login(page, email, PASSWORD);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Auth");
    await expect(page.getByRole("button", { name: "Switch English level" })).toContainText("A2");
    // Learners don't see teaching or admin navigation.
    await expect(page.getByRole("link", { name: "My Classes" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Admin Dashboard" })).toHaveCount(0);

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL(/\/login/);
  });

  test("forgot password responds without revealing accounts", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(uniqueEmail("nobody"));
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(/If an account exists/)).toBeVisible();
  });
});
