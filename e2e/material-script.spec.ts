import { expect, test } from "@playwright/test";
import { createUser, login, uniqueEmail } from "./helpers";

/** One second of silence as a tiny 8 kHz, 8-bit mono WAV file. */
function silentWav() {
  const samples = 8000;
  const b = Buffer.alloc(44 + samples, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + samples, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // mono
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples, 40);
  return b;
}

const SCRIPT = "Anna: Hi Tom, where are you going?\nTom: I'm going to the market to buy some fruit.";

test("audio material with a script: side by side on desktop, script on top on phones, can be hidden", async ({ browser }) => {
  const teacherEmail = uniqueEmail("script-teacher");
  const learnerEmail = uniqueEmail("script-learner");
  createUser(teacherEmail, "TEACHER", "Teacher Script");
  createUser(learnerEmail, "USER", "Learner Script");

  // Teacher: class + member + audio material with a pasted script.
  const teacher = await browser.newPage();
  await login(teacher, teacherEmail);
  await teacher.getByRole("button", { name: "New class" }).first().click();
  await teacher.getByRole("dialog").getByLabel("Class name").fill("Listening Class");
  await teacher.getByRole("dialog").getByRole("button", { name: "Create class" }).click();
  await teacher.waitForURL(/\/classes\/[0-9a-f-]+$/);
  await teacher.getByRole("button", { name: "Add member" }).click();
  const add = teacher.getByRole("dialog");
  await add.getByRole("tab", { name: /Existing/ }).click();
  await add.getByLabel("Learner's email").fill(learnerEmail);
  await add.getByRole("button", { name: /Add to class/ }).click();
  await expect(teacher.getByRole("link", { name: "Learner Script" })).toBeVisible();

  await teacher.goto("/teaching/materials");
  await teacher.getByRole("button", { name: "Add material" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Going to the market");
  await dialog.getByLabel("Type").click();
  await teacher.getByRole("option", { name: "Audio" }).click();
  await expect(dialog.getByTestId("script-fields")).toBeVisible();
  // Several audio files at once (they share one script), listed by their original names.
  await dialog
    .getByTestId("audio-tracks")
    .locator('input[type="file"]')
    .setInputFiles([
      { name: "market-part-2.wav", mimeType: "audio/wav", buffer: silentWav() },
      { name: "market-part-1.wav", mimeType: "audio/wav", buffer: silentWav() },
    ]);
  await expect(dialog.getByLabel("Name of audio 1")).toHaveValue("market-part-1");
  await expect(dialog.getByLabel("Name of audio 2")).toHaveValue("market-part-2");
  await dialog.getByLabel("…or paste the script").fill(SCRIPT);
  await dialog.getByRole("button", { name: "Save material" }).click();
  await expect(teacher.getByText("Going to the market")).toBeVisible();

  // Learner, desktop: script next to the player.
  const learner = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  await login(learner, learnerEmail);
  await learner.goto("/materials");
  await expect(learner.getByText("2 tracks")).toBeVisible();
  await learner.getByRole("button", { name: "View" }).first().click();
  const viewer = learner.getByRole("dialog");
  // Track list: pick part 2.
  await viewer.getByRole("button", { name: "Track 2: market-part-2" }).click();
  await expect(viewer.getByRole("button", { name: "Track 2: market-part-2" })).toHaveAttribute("aria-current", "true");
  await expect(viewer.getByText(/2\/2 · market-part-2/)).toBeVisible();
  const script = viewer.getByTestId("script-panel");
  await expect(script).toContainText("I'm going to the market");
  await expect(viewer.getByRole("button", { name: /^(Play|Pause)$/ })).toBeVisible();
  const s = (await script.boundingBox())!;
  const play = (await viewer.getByRole("button", { name: /^(Play|Pause)$/ }).boundingBox())!;
  expect(play.x).toBeGreaterThan(s.x + s.width - 5); // player on the right of the script

  // The learner can hide the script, and it stays hidden next time.
  const toggle = viewer.getByRole("button", { name: "Script" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(script).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: /^(Play|Pause)$/ })).toBeVisible();
  await learner.keyboard.press("Escape");
  await learner.getByRole("button", { name: "View" }).first().click();
  await expect(learner.getByRole("dialog").getByTestId("script-panel")).toHaveCount(0);
  await learner.getByRole("dialog").getByRole("button", { name: "Script" }).click();
  await expect(learner.getByRole("dialog").getByTestId("script-panel")).toBeVisible();
  await learner.keyboard.press("Escape");

  // Phone: script fills the top (~80%), a compact player bar sits at the bottom.
  await learner.setViewportSize({ width: 375, height: 800 });
  await learner.getByRole("button", { name: "View" }).first().click();
  const panel = learner.getByRole("dialog").getByTestId("script-panel");
  const bar = learner.getByRole("dialog").getByTestId("audio-bar");
  await expect(bar).toBeVisible();
  // Wait for the sheet's slide-in animation to finish: the bar ends at the bottom of the screen.
  await expect.poll(async () => Math.round(((await bar.boundingBox())?.y ?? 0) + ((await bar.boundingBox())?.height ?? 0))).toBeLessThanOrEqual(801);
  await expect.poll(async () => Math.round(((await bar.boundingBox())?.y ?? 0) + ((await bar.boundingBox())?.height ?? 0))).toBeGreaterThan(790);
  const p = (await panel.boundingBox())!;
  const b = (await bar.boundingBox())!;
  expect(p.y + p.height).toBeLessThanOrEqual(b.y + 1);
  expect(p.height).toBeGreaterThan(800 * 0.6);
  expect(b.height).toBeLessThan(800 * 0.25);
  // The bar has a track picker.
  await bar.getByRole("button", { name: "Tracks (1 of 2)" }).click();
  await expect(learner.getByRole("button", { name: "Track 2: market-part-2" })).toBeVisible();
});
