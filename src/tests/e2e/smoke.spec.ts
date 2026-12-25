import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

test("upload fixture, select meetings, and export/copy the schedule", async ({
  page,
}) => {
  await page.goto("/");

  const uploadInput = await page
    .getByLabel("Choose an ICS calendar file")
    .elementHandle();
  expect(uploadInput).not.toBeNull();
  await uploadInput!.setInputFiles(
    resolve(process.cwd(), "fixtures/example-buff-card.ics"),
  );

  const status = page.getByRole("status");
  await expect(status).toContainText("80 class days");
  await expect(status).toContainText("First day: 2026-08-17");
  await expect(status).toContainText("Last day: 2026-12-14");
  const cleanup = page.locator(".top-row");
  await expect(
    cleanup.locator("label.rule-option").filter({
      hasText: "Drop DEAN Prime sessions",
    }),
  ).toContainText("4 removed");
  await expect(
    cleanup.locator("label.rule-option").filter({
      hasText: "Drop Friday classes in full weeks",
    }),
  ).toContainText("8 removed");
  await expect(
    cleanup.locator("label.rule-option").filter({
      hasText: "Drop final meeting",
    }),
  ).toContainText("1 removed");
  const validation = page.locator('[aria-labelledby="validation-title"]');
  await expect(validation).toContainText(
    "Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows",
  );
  await expect(validation).toContainText(
    "Selection: Day 1 34 and Day 2 33 (target 30 each). Export will contain 34 rows.",
  );
  await expect(
    page.locator('button[data-action="selection"][aria-pressed="true"]'),
  ).toHaveCount(67);
  await expect(page.locator('button[data-action="selection"]')).toHaveCount(80);
  const firstUnselected = page
    .locator('button[data-action="selection"][aria-pressed="false"]')
    .first();
  await expect(firstUnselected).toHaveClass(/is-unselected/);
  await expect(firstUnselected).toHaveCSS("border-top-style", "none");
  const firstSelected = page
    .locator('button[data-action="selection"][aria-pressed="true"]')
    .first();
  await expect(firstSelected).toHaveCSS("border-top-width", "2px");

  const fridayRule = page.getByLabel("Drop Friday classes in full weeks");
  await fridayRule.uncheck();
  await expect(
    cleanup.locator("label.rule-option").filter({
      hasText: "Drop Friday classes in full weeks",
    }),
  ).toContainText("8 would remove");
  await fridayRule.check();

  const selectedPoints = page.locator(
    'button[data-action="selection"][aria-pressed="true"]',
  );
  while ((await selectedPoints.count()) > 0) {
    await selectedPoints.first().click();
  }

  await page
    .locator('button[data-action="selection"][aria-label*="Day 1, meeting 1:"]')
    .click();
  await page
    .locator('button[data-action="selection"][aria-label*="Day 1, meeting 2:"]')
    .click();
  await expect(validation).toContainText(
    "Day 1: 2 / 30 · Day 2: 0 / 30 · 2 export rows",
  );

  // Reloading the share URL restores this selection without re-uploading the ICS file.
  await expect
    .poll(() => page.evaluate(() => window.location.hash))
    .toMatch(/^#[dr]/);
  const url = page.url();
  await page.goto(url);
  const restoredValidation = page.locator(
    '[aria-labelledby="validation-title"]',
  );
  await expect(restoredValidation).toContainText(
    "Day 1: 2 / 30 · Day 2: 0 / 30 · 2 export rows",
  );
  await expect(page.locator('button[data-action="selection"]')).toHaveCount(80);
  await expect(
    page.locator('button[data-action="selection"][aria-pressed="true"]'),
  ).toHaveCount(2);

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() =>
    navigator.clipboard.writeText(window.location.href),
  );
  const pastedUrl = await page.evaluate(() => navigator.clipboard.readText());
  await page.goto(pastedUrl);
  await expect(page).toHaveURL(/#[dr]/);
  await expect(
    page.locator('[aria-labelledby="validation-title"]'),
  ).toContainText("Day 1: 2 / 30 · Day 2: 0 / 30 · 2 export rows");
  await expect(page.locator('button[data-action="selection"]')).toHaveCount(80);
  await expect(
    page.locator('button[data-action="selection"][aria-pressed="true"]'),
  ).toHaveCount(2);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const contents = await readFile(downloadPath!, "utf8");
  expect(contents.startsWith("Meeting,Day 1,Day 2\r\n")).toBe(true);
  expect(contents).toMatch(/\r\n\d+,2026-\d{2}-\d{2},\r\n/);

  await page.getByRole("button", { name: "Copy Markdown" }).click();
  const markdownClipboard = await page.evaluate(() =>
    navigator.clipboard.readText(),
  );
  expect(markdownClipboard).toMatch(/^\| Meeting \| Day 1 \| Day 2 \|/);

  await page.getByRole("button", { name: "Copy CSV" }).click();
  const csvClipboard = await page.evaluate(() =>
    navigator.clipboard.readText(),
  );
  expect(csvClipboard.startsWith("Meeting,Day 1,Day 2")).toBe(true);
  expect(csvClipboard).toContain("1,2026-08-17,");
  await expect(page.locator("p.copy-feedback")).toContainText(
    "Copied to clipboard: csv.",
  );
});

test("upload fixture by dropping it onto the upload panel", async ({
  page,
}) => {
  await page.goto("/");

  const fixtureContents = await readFile(
    resolve(process.cwd(), "fixtures/example-buff-card.ics"),
    "utf8",
  );
  const targetSelector = ".upload-panel .drop-target";
  await page.evaluate(
    ({ contents, selector }) => {
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([contents], "2027-2_Buff_Card.ics", { type: "text/calendar" }),
      );
      const target = document.querySelector(selector);
      if (!target) throw new Error(`Missing drop target: ${selector}`);
      for (const type of ["dragenter", "dragover", "drop"]) {
        target.dispatchEvent(
          new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            dataTransfer: transfer,
          }),
        );
      }
    },
    { contents: fixtureContents, selector: targetSelector },
  );

  const status = page.getByRole("status");
  await expect(status).toContainText("80 class days");
  await expect(status).toContainText("First day: 2026-08-17");
  await expect(page.locator('button[data-action="selection"]')).toHaveCount(80);
});
