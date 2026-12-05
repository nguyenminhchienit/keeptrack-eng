import { expect, test } from "@playwright/test";
import { newLearner } from "./helpers";

// The four-skill practice hub. These checks don't call the AI: listening runs on the built-in sentences.
test("practice hub links to listening, speaking, reading and writing", async ({ page }) => {
  await newLearner(page, "Skills Learner", "skills");
  await page.goto("/practice");
  for (const name of ["Listening", "Speaking", "Reading", "Writing"]) await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();

  // Listening: dictation on the built-in A2 sentences, scored word by word.
  await page.getByRole("link", { name: /Listening/ }).click();
  await expect(page.getByRole("heading", { name: "Listening" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play sentence" })).toBeVisible();
  await expect(page.getByText("Sentence 1 / 8")).toBeVisible();
  await page.getByLabel("Type what you hear").fill("last weekend i visited my grandparents in the countryside");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByTestId("dictation-result")).toBeVisible();
  await expect(page.getByLabel("Accuracy 100%")).toBeVisible();
  await page.getByRole("button", { name: "Next sentence" }).click();
  await expect(page.getByText("Sentence 2 / 8")).toBeVisible();
  await page.getByLabel("Type what you hear").fill("I take the bus because cheaper");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByTestId("compared-sentence")).toContainText("I usually take the bus");
  await expect(page.getByLabel(/Accuracy (\d|[1-8]\d)%/)).toBeVisible();

  // Speaking: both modes are there with the built-in content.
  await page.goto("/practice/speaking");
  await expect(page.getByRole("tab", { name: /Read aloud/ })).toBeVisible();
  await expect(page.getByTestId("read-sentence")).toContainText("Last weekend I visited my grandparents");
  await expect(page.getByRole("button", { name: "Record" })).toBeVisible();
  await page.getByRole("tab", { name: /Answer/ }).click();
  await expect(page.getByTestId("speaking-question")).toHaveText("What did you do last weekend?");

  // Conversation with an AI partner: pick a situation (or type a topic) before starting.
  await page.getByRole("tab", { name: /Conversation|Chat/ }).click();
  const startChat = page.getByRole("button", { name: /Start the conversation/ });
  await expect(startChat).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Job interview/ })).toBeVisible();
  await page.getByLabel("Your own topic").fill("talking about football");
  await expect(page.getByRole("radio", { name: /Ordering at a café/ })).toHaveAttribute("aria-checked", "false");
  const aiReady = !(await page.getByText("isn't set up on this server yet").first().isVisible());
  if (aiReady) await expect(startChat).toBeEnabled();

  // Reading: settings and an empty state until a text is requested.
  await page.goto("/practice/reading");
  await expect(page.getByText("Read a short text at your level")).toBeVisible();
  await expect(page.getByRole("button", { name: "Get a text" })).toBeVisible();
});

test("speech recognition needs a signed-in user", async ({ request }) => {
  const res = await request.post("/api/speech", { multipart: { audio: { name: "a.webm", mimeType: "audio/webm", buffer: Buffer.from("x") } } });
  expect(res.status()).toBe(401);
});
