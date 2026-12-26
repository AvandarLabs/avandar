import { expect, test } from "@playwright/test";
import {
  ACCENT_TOKEN,
  expectCatalogSummaryCoversEveryExample,
  openFirstMotionTokens,
  openSharedObjectHandoffTokens,
  setEssentialColor,
  strokesIn,
} from "./design-tokens.helpers";
import { DesignTokenDownloads } from "./DesignTokenDownloads";

/*
 * Editing design tokens from the Atlas modals: accent and item overrides,
 * drafts across a reload, and the export and caption payloads. Drafts live in
 * each test's fresh browser storage. This file runs before the font and
 * theme-file specs in design-tokens.fit.spec.ts, so a single worker keeps the
 * same order as one file.
 */

test("changing the accent in Look and feel updates a motion thumbnail and the modal player", async ({
  page,
}) => {
  const dialog = await openFirstMotionTokens(page);
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff0000",
  });
  await expect(
    strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#ff0000",
    }).first(),
  ).toBeAttached();
  await expect(
    strokesIn({
      scope: page.locator(".motion-card").first(),
      color: "#ff0000",
    }).first(),
  ).toBeAttached();
});

test("a theme-scope accent edit recolours a composition's live player", async ({
  page,
}) => {
  const dialog = await openSharedObjectHandoffTokens(page);
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff00ff",
  });
  // The first player load on a cold start can take longer than the default.
  await expect(
    page
      .frameLocator("iframe")
      .locator('[stroke="#ff00ff"], [fill="#ff00ff"]')
      .first(),
  ).toBeAttached({ timeout: 20000 });
});

test("an item override changes only that item, and its reset clears it", async ({
  page,
}) => {
  const dialog = await openFirstMotionTokens(page);
  await dialog.getByText("This motion only", { exact: true }).click();
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#00ff00",
  });
  const cards = page.locator(".motion-card");
  await expect(
    strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#00ff00",
    }).first(),
  ).toBeAttached();
  await expect(
    strokesIn({
      scope: cards.nth(0),
      color: "#00ff00",
    }).first(),
  ).toBeAttached();
  await expect(cards.nth(1).locator("svg").first()).toBeAttached();
  await expect(
    strokesIn({
      scope: cards.nth(1),
      color: "#00ff00",
    }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Reset Accent" }).first().click();
  await expect(
    strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#00ff00",
    }),
  ).toHaveCount(0);
});

test("after an item override, the Atlas catalog summary reports a finished check of every built-in example", async ({
  page,
}) => {
  const dialog = await openFirstMotionTokens(page);
  await dialog.getByText("This motion only", { exact: true }).click();
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#00ff00",
  });
  // The edited card shows the override once the draft has rendered, so the
  // summary below can only come from a pass over the edited draft.
  await expect(
    strokesIn({
      scope: page.locator(".motion-card").first(),
      color: "#00ff00",
    }).first(),
  ).toBeAttached();
  await expectCatalogSummaryCoversEveryExample(page);
});

test("a draft survives a reload", async ({ page }) => {
  let dialog = await openFirstMotionTokens(page);
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#abcdef",
  });
  await expect(dialog.getByText("Unsaved changes")).toBeVisible();
  await page.reload();
  dialog = page.getByRole("dialog");
  const tokensTab = dialog.getByRole("tab", { name: "Design tokens" });
  // The reopened modal can remount once after load and drop an early click.
  await expect(async () => {
    await tokensTab.click();
    await expect(tokensTab).toHaveAttribute("aria-selected", "true", {
      timeout: 1000,
    });
  }).toPass({ timeout: 10000 });
  await expect(dialog.getByText("Unsaved changes")).toBeVisible();
  await expect(
    strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#abcdef",
    }).first(),
  ).toBeAttached();
});

test("a download waits for the player to acknowledge the theme, then carries it", async ({
  page,
}) => {
  let exportPayload: unknown;
  let releaseFilm = () => {};
  const filmHeld = new Promise<void>((resolve) => {
    releaseFilm = resolve;
  });
  await page.route("**/api/films/shared-object-handoff", async (route) => {
    await filmHeld;
    await route.continue();
  });
  await page.route("**/api/exports", async (route) => {
    exportPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ message: "Intercepted test export" }),
    });
  });
  const dialog = await openSharedObjectHandoffTokens(page);
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff00ff",
  });
  await dialog.getByRole("tab", { name: "Details" }).click();
  await expect(
    dialog.getByRole("button", {
      name: /^(Loading preview…|Applying design tokens…)$/,
    }),
  ).toBeDisabled();
  releaseFilm();
  const download = dialog.getByRole("button", {
    name: "Download MP4",
    exact: true,
  });
  // The first player load on a cold start can take longer than the default.
  await expect(download).toBeEnabled({ timeout: 20000 });
  await download.click();
  await DesignTokenDownloads.assertAcknowledgedTheme(() => {
    return exportPayload;
  });
});

test("the captions button posts the export's theme to /api/captions", async ({
  page,
}) => {
  let captionsPayload: unknown;
  await page.route("**/api/captions", async (route) => {
    captionsPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "text/plain",
      body: "1\n00:00:00,000 --> 00:00:01,000\nTest caption\n",
    });
  });
  const dialog = await openSharedObjectHandoffTokens(page);
  await setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff00ff",
  });
  await dialog.getByRole("tab", { name: "Details" }).click();
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Captions", exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toBe(
    "shared-object-handoff-captions.srt",
  );
  expect(captionsPayload).toMatchObject({
    id: "shared-object-handoff",
    options: {
      theme: {
        id: "classic",
        patch: {
          other: {
            video: {
              semantic: {
                color: { accent: "$atomic.swatch.customColorAccent" },
              },
            },
          },
        },
      },
    },
  });
});
