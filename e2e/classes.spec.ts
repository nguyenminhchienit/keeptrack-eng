import { expect, test } from "@playwright/test";
import { createUser, login, newLearner, uniqueEmail } from "./helpers";

test.describe.configure({ mode: "serial" });

test("teacher creates a class, adds a new learner who must change the temporary password", async ({ browser }) => {
  const teacherEmail = uniqueEmail("teacher");
  createUser(teacherEmail, "TEACHER", "Teacher Tran");
  const teacher = await browser.newPage();
  await login(teacher, teacherEmail);

  // Teachers see My Classes but not the admin workspace.
  await expect(teacher.getByRole("link", { name: "My Classes" })).toBeVisible();
  await expect(teacher.getByRole("link", { name: "Admin Dashboard" })).toHaveCount(0);

  await teacher.goto("/classes");
  await teacher.getByRole("button", { name: "New class" }).first().click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Class name").fill("A2 Morning Class");
  await dialog.getByLabel("Schedule").fill("Mon & Wed 08:00");
  await dialog.getByRole("button", { name: "Create class" }).click();
  await teacher.waitForURL(/\/classes\/[0-9a-f-]+$/);
  await expect(teacher.getByRole("heading", { name: "A2 Morning Class" })).toBeVisible();

  // Create a learner account from the class.
  const learnerEmail = uniqueEmail("learner");
  await teacher.getByRole("button", { name: "Add member" }).click();
  const add = teacher.getByRole("dialog");
  await add.getByLabel("Full name").fill("Learner Le");
  await add.getByLabel("Email").fill(learnerEmail);
  await add.getByRole("button", { name: "Create account" }).click();
  const tempPassword = (await teacher.getByTestId("temp-password").textContent())!.trim();
  expect(tempPassword).toMatch(/^[A-Za-z0-9]{10}$/);
  await teacher.getByRole("button", { name: "Done" }).click();
  await expect(teacher.getByRole("link", { name: "Learner Le", exact: true })).toBeVisible();
  await expect(teacher.getByText("not signed in yet")).toBeVisible();

  // The learner signs in with the temporary password and is forced to change it.
  const learner = await browser.newPage();
  await login(learner, learnerEmail, tempPassword);
  await expect(learner).toHaveURL(/\/change-password/);
  await learner.goto("/dashboard");
  await expect(learner).toHaveURL(/\/change-password/);
  await learner.getByLabel("Temporary password").fill(tempPassword);
  await learner.getByLabel("New password", { exact: true }).fill("MyNewPass9");
  await learner.getByLabel("Confirm new password").fill("MyNewPass9");
  await learner.getByRole("button", { name: "Save password" }).click();
  await learner.waitForURL(/\/dashboard/);

  // The class is the learner's attendance class on the Keep-Track Sheet; learners can't create classes.
  await learner.goto("/attendance");
  await expect(learner.getByRole("heading", { name: "A2 Morning Class" })).toBeVisible();
  await expect(learner.getByText("Teacher: Teacher Tran")).toBeVisible();
  await expect(learner.getByRole("button", { name: "New class" })).toHaveCount(0);
  await expect(learner.getByText("Classes are created by your teacher.")).toBeVisible();

  // Learners cannot open teacher pages.
  await learner.goto("/classes");
  await expect(learner).toHaveURL(/\/dashboard/);

  // Teacher removes the learner; the learner keeps their account.
  await teacher.reload();
  await teacher.getByRole("button", { name: "Actions for Learner Le" }).click();
  await teacher.getByRole("menuitem", { name: "Remove from class" }).click();
  await teacher.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(teacher.getByText("No members yet")).toBeVisible();

  await learner.close();
  await teacher.close();
});

test("teacher shares a material with a class and follows each member's progress", async ({ browser }) => {
  const teacherEmail = uniqueEmail("mat-teacher");
  const learnerEmail = uniqueEmail("mat-learner");
  createUser(teacherEmail, "TEACHER", "Teacher Pham");
  createUser(learnerEmail, "USER", "Learner Vo");
  const teacher = await browser.newPage();
  await login(teacher, teacherEmail);
  // Teachers land on their classes and see only teaching navigation.
  await expect(teacher).toHaveURL(/\/classes/);
  await expect(teacher.getByRole("link", { name: "Keep-Track Sheet" })).toHaveCount(0);
  await teacher.goto("/dashboard");
  await expect(teacher).toHaveURL(/\/classes/);

  await teacher.getByRole("button", { name: "New class" }).first().click();
  await teacher.getByRole("dialog").getByLabel("Class name").fill("Materials Class");
  await teacher.getByRole("dialog").getByRole("button", { name: "Create class" }).click();
  await teacher.waitForURL(/\/classes\/[0-9a-f-]+$/);
  const classUrl = teacher.url();
  await teacher.getByRole("button", { name: "Add member" }).click();
  const add = teacher.getByRole("dialog");
  await add.getByRole("tab", { name: /Existing/ }).click();
  await add.getByLabel("Learner's email").fill(learnerEmail);
  await add.getByRole("button", { name: /Add to class/ }).click();
  await expect(teacher.getByRole("link", { name: "Learner Vo" })).toBeVisible();

  // Upload (link) a material for the class.
  await teacher.goto("/teaching/materials");
  await teacher.getByRole("button", { name: "Add material" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Podcast for beginners");
  await dialog.getByLabel("Link (URL)").fill("https://example.com/podcast");
  await dialog.getByRole("button", { name: "Save material" }).click();
  await expect(teacher.getByText("Podcast for beginners")).toBeVisible();

  // The class member sees it; their teacher can open their progress.
  const learner = await browser.newPage();
  await login(learner, learnerEmail);
  await learner.goto("/materials");
  await expect(learner.getByText("Podcast for beginners")).toBeVisible();
  await learner.goto("/sheet");
  await learner.locator('[data-cell="hours-1"]').click();
  await expect(learner.locator('[data-cell="hours-1"]')).toHaveAttribute("data-on", "true");
  await learner.waitForLoadState("networkidle");

  // Overview of every learner in the teacher's classes, from the sidebar.
  await teacher.goto("/classes");
  await teacher.getByRole("link", { name: "Learner Progress", exact: true }).click();
  await expect(teacher).toHaveURL(/\/teaching\/progress/);
  await expect(teacher.getByRole("link", { name: "Learner Vo" })).toBeVisible();
  await expect(teacher.getByRole("link", { name: "View progress" })).toHaveCount(1);

  await teacher.goto(classUrl);
  await teacher.getByRole("link", { name: "Learner Vo" }).click();
  await expect(teacher.getByRole("heading", { level: 1, name: "Learner Vo" })).toBeVisible();
  await expect(teacher.locator("[data-cell]")).toHaveCount(267);
  await expect(teacher.locator('[data-cell="hours-1"]')).toHaveAttribute("data-on", "true");
  await learner.close();
  await teacher.close();
});

test("teacher assigns homework and words to a class; members get their own copy", async ({ browser }) => {
  const teacherEmail = uniqueEmail("as-teacher");
  const learnerEmail = uniqueEmail("as-learner");
  const lateEmail = uniqueEmail("as-late");
  createUser(teacherEmail, "TEACHER", "Teacher Do");
  createUser(learnerEmail, "USER", "Learner Mai");
  createUser(lateEmail, "USER", "Learner Late");
  const teacher = await browser.newPage();
  await login(teacher, teacherEmail);
  await teacher.getByRole("button", { name: "New class" }).first().click();
  await teacher.getByRole("dialog").getByLabel("Class name").fill("Assignments Class");
  await teacher.getByRole("dialog").getByRole("button", { name: "Create class" }).click();
  await teacher.waitForURL(/\/classes\/[0-9a-f-]+$/);
  const classUrl = teacher.url();
  const addMember = async (email: string, name: string) => {
    await teacher.goto(classUrl);
    await teacher.getByRole("button", { name: "Add member" }).click();
    const add = teacher.getByRole("dialog");
    await add.getByRole("tab", { name: /Existing/ }).click();
    await add.getByLabel("Learner's email").fill(email);
    await add.getByRole("button", { name: /Add to class/ }).click();
    await expect(teacher.getByRole("link", { name, exact: true })).toBeVisible();
  };
  await addMember(learnerEmail, "Learner Mai");

  // Homework for the class.
  await teacher.getByRole("link", { name: "Assignments", exact: true }).click();
  await expect(teacher).toHaveURL(/\/teaching\/assignments/);
  await teacher.getByRole("button", { name: "Assign homework" }).first().click();
  let dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Workbook page 30");
  await dialog.getByRole("button", { name: "Assign to class" }).click();
  await expect(teacher.getByRole("heading", { name: "Workbook page 30" })).toBeVisible();

  // A vocabulary list.
  await teacher.getByRole("tab", { name: /Vocabulary/ }).click();
  await teacher.getByRole("button", { name: "Assign vocabulary list" }).first().click();
  dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("List name").fill("Food words");
  await dialog.getByLabel(/^Words/).fill("noodle - mì\nrice - cơm - I eat rice every day.");
  await dialog.getByRole("button", { name: "Assign to class" }).click();
  await expect(teacher.getByRole("heading", { name: "Food words" })).toBeVisible();

  // The learner finds both in their usual pages and on the dashboard.
  const learner = await browser.newPage();
  await login(learner, learnerEmail);
  await expect(learner.getByText("From your teacher")).toBeVisible();
  await learner.goto("/homework");
  await learner.getByText("Workbook page 30").click();
  const task = learner.getByRole("dialog");
  await expect(task.getByText("Homework from your teacher")).toBeVisible();
  await expect(task.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await task.getByLabel("Status").click();
  await learner.getByRole("option", { name: "Completed", exact: true }).click();
  await task.getByRole("button", { name: "Save" }).click();
  await expect(task).toBeHidden();
  await learner.goto("/vocabulary");
  await expect(learner.getByText("Food words").first()).toBeVisible();
  await expect(learner.getByText("2 words").first()).toBeVisible();

  // The teacher sees who finished it.
  await teacher.goto("/teaching/assignments");
  await expect(teacher.getByText("1/1")).toBeVisible();

  // A learner who joins later receives what was already assigned.
  await addMember(lateEmail, "Learner Late");
  const late = await browser.newPage();
  await login(late, lateEmail);
  await late.goto("/homework");
  await expect(late.getByText("Workbook page 30")).toBeVisible();
  await late.close();
  await learner.close();
  await teacher.close();
});

test("a teacher cannot see another teacher's class", async ({ browser }) => {
  const a = uniqueEmail("teacher-a");
  const b = uniqueEmail("teacher-b");
  createUser(a, "TEACHER", "Teacher A");
  createUser(b, "TEACHER", "Teacher B");
  const pa = await browser.newPage();
  await login(pa, a);
  await pa.goto("/classes");
  await pa.getByRole("button", { name: "New class" }).first().click();
  await pa.getByRole("dialog").getByLabel("Class name").fill("Private Class");
  await pa.getByRole("dialog").getByRole("button", { name: "Create class" }).click();
  await pa.waitForURL(/\/classes\/[0-9a-f-]+$/);
  const url = pa.url();

  const pb = await browser.newPage();
  await login(pb, b);
  const res = await pb.goto(url);
  expect(res?.status()).toBe(404);
  await pb.goto("/classes");
  await expect(pb.getByText("Private Class")).toHaveCount(0);
  await pa.close();
  await pb.close();
});

test("learners cannot reach teacher pages", async ({ page }) => {
  await newLearner(page, "Plain Learner", "plain");
  await page.goto("/classes");
  await expect(page).toHaveURL(/\/dashboard/);
});

test("admin creates a teacher account from User Management", async ({ page }) => {
  const adminEmail = uniqueEmail("admin");
  createUser(adminEmail, "ADMIN", "E2E Admin");
  await login(page, adminEmail);
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Create account" }).click();
  const dialog = page.getByRole("dialog");
  const teacherEmail = uniqueEmail("new-teacher");
  await dialog.getByLabel("Full name").fill("New Teacher");
  await dialog.getByLabel("Email").fill(teacherEmail);
  await dialog.getByLabel("Role").click();
  await page.getByRole("option", { name: "Teacher", exact: true }).click();
  await dialog.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("temp-email")).toHaveText(teacherEmail);
  await page.getByRole("button", { name: "Done" }).click();
  await page.goto(`/admin/users?q=${encodeURIComponent(teacherEmail)}`);
  // The role badge is rendered once for phones and once for wider screens; check the visible one.
  await expect(page.getByText("Teacher", { exact: true }).filter({ visible: true })).toBeVisible();
});
