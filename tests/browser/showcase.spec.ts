import { expect, test, type Page } from "@playwright/test";

const demoDate = new Date(2026, 4, 20, 8, 30);

async function navigate(page: Page, name: string) {
  const mobile = page.getByRole("button", { name: "Open navigation" });
  if (await mobile.isVisible()) await mobile.click();
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name, exact: true })
    .click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(demoDate);
});

test("Today and tasks work without external connections", async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:4174/"))
      external.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Fictional consulting team/)).toBeVisible();
  await expect(
    page.locator('meta[http-equiv="Content-Security-Policy"]'),
  ).toHaveAttribute("content", /connect-src 'none'/);

  await page.getByRole("button", { name: "New task" }).click();
  const editor = page.getByRole("dialog", { name: "Entry editor" });
  await editor
    .getByRole("textbox", { name: "Title" })
    .fill("Check the sample route key");
  await editor.getByRole("button", { name: "Save task" }).click();
  const today = page.getByRole("region", { name: "Today's tasks" });
  const row = today
    .locator(".task-row")
    .filter({ hasText: "Check the sample route key" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Complete task" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(row).toBeVisible();
  await page.reload();
  await expect(row).toBeVisible();

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test("an assistant workflow proposes, waits for approval, saves and can be undone", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "AI workflow");
  const stored = () =>
    page.evaluate(() =>
      localStorage.getItem("personal-brain-showcase-local-v2"),
    );
  const before = await stored();

  await page.getByRole("button", { name: "Run workflow" }).click();
  await expect(page.getByText(/^find_overdue_tasks/)).toBeVisible();
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(page.getByText("Declined. Nothing was saved.")).toBeVisible();
  expect(await stored()).toBe(before);

  await page.getByRole("button", { name: "Run again" }).click();
  await page.getByRole("button", { name: "Approve 8 changes" }).click();
  await expect(
    page.getByText("8 of 8 saved records match what was approved."),
  ).toBeVisible();
  await navigate(page, "Today");
  await expect(
    page
      .getByRole("region", { name: "Upcoming schedule" })
      .getByText("Resolve the barcode label mismatch"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Upcoming schedule" })
      .getByText("Resolve the barcode label mismatch"),
  ).toHaveCount(0);
});

test("the kickoff workflow starts the project and has nothing left to do", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "AI workflow");
  await page.getByRole("button", { name: "Client kickoff plan" }).click();
  await page.getByRole("button", { name: "Run workflow" }).click();
  await page.getByRole("button", { name: "Approve 5 changes" }).click();
  await expect(page.getByText(/^5 of 5 saved records/)).toBeVisible();
  await page.getByRole("button", { name: "Run again" }).click();
  await expect(page.getByText("No changes to propose.")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  await page.reload();
  await navigate(page, "Projects");
  await expect(
    page.getByRole("combobox", {
      name: "Quillmoor Credit Union: Onboarding workflow status",
    }),
  ).toHaveValue("Active");
});

test("two edits at once compare the earlier and the released behavior without saving", async ({
  page,
}) => {
  await page.goto("/");
  const stored = () =>
    page.evaluate(() =>
      localStorage.getItem("personal-brain-showcase-local-v2"),
    );
  const before = await stored();
  await navigate(page, "AI workflow");
  await page.getByRole("button", { name: "Two edits at once" }).click();
  const earlier = page.getByRole("region", { name: "Before" });
  const released = page.getByRole("region", { name: "Released" });
  const choice = page.getByRole("combobox", { name: "What do you both edit?" });
  for (const option of ["records", "details"]) {
    await choice.selectOption(option);
    await expect(earlier).toContainText("Your edit is refused");
    await expect(released).toContainText("Both edits are saved");
  }
  await choice.selectOption("same");
  await expect(released).toContainText("Fix the label export");
  await expect(released).toContainText("Replace the scanner firmware");
  await expect(released).toContainText("Since December 24, 2026");
  expect(await stored()).toBe(before);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
});

test("undoing one change keeps newer work and saves nothing", async ({
  page,
}) => {
  await page.goto("/");
  const stored = () =>
    page.evaluate(() =>
      localStorage.getItem("personal-brain-showcase-local-v2"),
    );
  const before = await stored();
  await navigate(page, "AI workflow");
  await page.getByRole("button", { name: "Undo one change" }).click();
  const result = page.getByRole("region", { name: "Result" });
  const history = page.getByRole("region", { name: "History" });
  const choice = page.getByRole("combobox", { name: "What went wrong?" });
  await expect(result).toContainText("Your later note stays");
  await expect(result).toContainText("high");
  await expect(history).toContainText("Change 1 undone");
  await choice.selectOption("deletion");
  await expect(result).toContainText("same ID, content and place");
  await choice.selectOption("newer");
  await expect(result).toContainText("Nothing changed yet");
  await expect(result).toContainText("Replace the scanner firmware");
  await page.getByRole("button", { name: "Use the earlier value" }).click();
  await expect(result).toContainText("because you chose it");
  await expect(result).toContainText("Resolve the barcode label mismatch");
  expect(await stored()).toBe(before);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
});

test("editing one recurring work session keeps the series and task deadline", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "Calendar");
  const plannerDay = page.getByRole("region", {
    name: "Planner for 2026-05-21",
  });
  await plannerDay.getByRole("button", { name: "Edit / reschedule" }).click();
  await page.getByRole("button", { name: "Edit this occurrence" }).click();
  const editor = page.getByRole("dialog", { name: "Entry editor" });
  await editor.getByLabel("Starts at").fill("11:00");
  await editor.getByLabel("Ends at").fill("12:00");
  await editor.getByRole("button", { name: "Save session" }).click();
  await expect(
    plannerDay.getByText("11:00–12:00", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next period" }).click();
  await expect(
    page
      .getByRole("region", { name: "Planner for 2026-05-28" })
      .getByText("09:30–10:30", { exact: false }),
  ).toBeVisible();

  const dueDate = await page.evaluate(() => {
    const record = JSON.parse(
      localStorage.getItem("personal-brain-showcase-local-v2")!,
    );
    return record.tasks.find(
      (task: { id: string }) => task.id === "fh-training-guide",
    ).dueDate;
  });
  expect(dueDate).toBe("2026-05-25");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
});

test("backup download, reset and restore use only the dedicated demo storage", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New task" }).click();
  const editor = page.getByRole("dialog", { name: "Entry editor" });
  await editor
    .getByRole("textbox", { name: "Title" })
    .fill("Keep this sample draft");
  await editor.getByRole("button", { name: "Save task" }).click();

  await page.getByRole("button", { name: "Open settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings and data" });
  const downloadPromise = page.waitForEvent("download");
  await settings.getByRole("button", { name: "Export JSON backup" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(
    "ai-workflow-platform-showcase-2026-05-20.json",
  );
  const path = await download.path();
  expect(path).toBeTruthy();

  await page.evaluate(() =>
    localStorage.setItem("other-planner-fixture", "isolated fixture sentinel"),
  );
  page.once("dialog", (dialog) => dialog.accept());
  await settings.getByRole("button", { name: "Reset sample data" }).click();
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Keep this sample draft" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("other-planner-fixture")),
  ).toBe("isolated fixture sentinel");

  await page.getByRole("button", { name: "Open settings" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await settings.locator('input[type="file"]').setInputFiles(path!);
  await expect(
    page.getByRole("button", { name: "Keep this sample draft" }),
  ).toBeVisible();
});
