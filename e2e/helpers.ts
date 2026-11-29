import { execSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Learner123";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`;
}

/** Self-registration is disabled, so test accounts are created directly in the database. */
export function createUser(email: string, role: "USER" | "TEACHER" | "ADMIN" = "USER", name = "E2E Learner", password = PASSWORD) {
  execSync(`npx tsx scripts/e2e-user.ts "${email}" "${password}" ${role} "${name}"`, { stdio: "pipe" });
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(dashboard|classes|admin|change-password)/);
}

/** Create a learner and sign in as them. */
export async function newLearner(page: Page, name = "E2E Learner", prefix = "e2e") {
  const email = uniqueEmail(prefix);
  createUser(email, "USER", name);
  await login(page, email);
  return email;
}

export const SECTION_COUNTS = { hours: 100, attendance: 36, units: 80, books: 18, "spaced-repetition": 33 } as const;

export async function cellCount(page: Page, key: string) {
  return page.locator(`[data-cell^="${key}-"]`).count();
}

export async function expectSheetStructure(page: Page) {
  for (const [key, n] of Object.entries(SECTION_COUNTS)) {
    expect(await cellCount(page, key), `${key} cells`).toBe(n);
  }
  expect(await page.locator("[data-cell]").count()).toBe(267);
}
