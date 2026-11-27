import fs from "node:fs/promises";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DesignTokenDownloads } from "./DesignTokenDownloads";

/*
 * Editing design tokens from the Atlas modals. Drafts live in each test's
 * fresh browser storage. The one file a test creates is deleted in `finally`.
 * That test stays last: writing or deleting a theme file republishes the
 * showcase, which reloads every open page, so it must not run before a test
 * that needs a stable page.
 */
const THEMES_DIRECTORY = path.join(process.cwd(), "themes");

async function _openFirstMotionTokens(page: Page): Promise<Locator> {
  await page.goto("/motion.html");
  await page
    .getByRole("button", { name: /^Explore / })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  return dialog;
}

async function _openSharedObjectHandoffTokens(page: Page): Promise<Locator> {
  await page.goto("/motion.html?section=compositions");
  await page
    .getByRole("button", { name: "Explore Shared-object handoff" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  return dialog;
}

const ACCENT_TOKEN = { path: "color.accent", label: "Accent" };

const GROUND_TOKEN = { path: "color.ground", label: "Ground" };

async function _setEssentialColor({
  dialog,
  token,
  color,
}: Readonly<{
  dialog: Locator;
  token: Readonly<{
    path: string;
    label: string;
  }>;
  color: string;
}>): Promise<void> {
  const row = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator(`[data-token-path="${token.path}"]`);
  await row
    .getByRole("button", { name: `Custom value for ${token.label}` })
    .click();
  const input = row.getByRole("textbox", { name: `Custom ${token.label}` });
  await input.fill(color);
  await input.press("Enter");
}

function _strokesIn({
  scope,
  color,
}: Readonly<{
  scope: Locator;
  color: string;
}>): Locator {
  return scope.locator(`svg [stroke="${color}"]`);
}

test("changing the accent in Look and feel updates a motion thumbnail and the modal player", async ({
  page,
}) => {
  const dialog = await _openFirstMotionTokens(page);
  await _setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff0000",
  });
  await expect(
    _strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#ff0000",
    }).first(),
  ).toBeAttached();
  await expect(
    _strokesIn({
      scope: page.locator(".motion-card").first(),
      color: "#ff0000",
    }).first(),
  ).toBeAttached();
});

test("a theme-scope accent edit recolours a composition's live player", async ({
  page,
}) => {
  const dialog = await _openSharedObjectHandoffTokens(page);
  await _setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#ff00ff",
  });
  await expect(
    page
      .frameLocator("iframe")
      .locator('[stroke="#ff00ff"], [fill="#ff00ff"]')
      .first(),
  ).toBeAttached();
});

test("an item override changes only that item, and its reset clears it", async ({
  page,
}) => {
  const dialog = await _openFirstMotionTokens(page);
  await dialog.getByText("This motion only", { exact: true }).click();
  await _setEssentialColor({
    dialog,
    token: ACCENT_TOKEN,
    color: "#00ff00",
  });
  const cards = page.locator(".motion-card");
  await expect(
    _strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#00ff00",
    }).first(),
  ).toBeAttached();
  await expect(
    _strokesIn({
      scope: cards.nth(0),
      color: "#00ff00",
    }).first(),
  ).toBeAttached();
  await expect(cards.nth(1).locator("svg").first()).toBeAttached();
  await expect(
    _strokesIn({
      scope: cards.nth(1),
      color: "#00ff00",
    }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Reset Accent" }).first().click();
  await expect(
    _strokesIn({
      scope: dialog.locator(".dialog-canvas"),
      color: "#00ff00",
    }),
  ).toHaveCount(0);
});

test("a draft survives a reload", async ({ page }) => {
  let dialog = await _openFirstMotionTokens(page);
  await _setEssentialColor({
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
    _strokesIn({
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
  const dialog = await _openSharedObjectHandoffTokens(page);
  await _setEssentialColor({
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
  const dialog = await _openSharedObjectHandoffTokens(page);
  await _setEssentialColor({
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

test("built-in themes offer only Save as new theme", async ({ page }) => {
  const dialog = await _openFirstMotionTokens(page);
  await expect(
    dialog.getByRole("button", { name: "Save as new theme" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
});

test("Escape closes the colour picker first, then the modal", async ({
  page,
}) => {
  const dialog = await _openFirstMotionTokens(page);
  const accent = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator('[data-token-path="color.accent"]');
  await accent.getByRole("button", { name: "Custom value for Accent" }).click();
  const input = accent.getByRole("textbox", { name: "Custom Accent" });
  const picker = accent.getByRole("slider").first();
  await input.click();
  await expect(picker).toBeVisible();
  await input.press("Escape");
  await expect(picker).toBeHidden();
  await expect(dialog).toBeVisible();
  await input.press("Escape");
  await expect(dialog).toBeHidden();
});

async function _pickAccentSwatch(dialog: Locator): Promise<void> {
  await dialog
    .getByRole("region", { name: "Look and feel" })
    .getByRole("combobox", { name: "Accent" })
    .click();
  await dialog.getByRole("option", { name: /^Swatch mint/ }).click();
}

async function _selectPrimaryFont({
  page,
  dialog,
  optionName,
}: Readonly<{
  page: Page;
  dialog: Locator;
  optionName: RegExp;
}>): Promise<void> {
  const row = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator('[data-token-path="atomic.fontFamily.primary"]');
  await row.getByRole("combobox", { name: "Font face · Primary" }).click();
  await page.getByRole("option", { name: optionName }).click();
}

async function _assertFontOverflowAndStaleState(
  options: Readonly<{ page: Page; dialog: Locator }>,
): Promise<void> {
  const { page, dialog } = options;
  const frame = page.frameLocator("iframe");
  await expect(frame.locator('[data-text-fit-error="true"]')).toBeVisible({
    timeout: 15000,
  });
  await expect(frame.locator('[data-stale-preview="true"]')).toBeVisible();
  await expect(dialog.locator('[data-editor-fit-alert="true"]')).toBeVisible();
  await expect(dialog.locator('[data-fit-save-warning="true"]')).toBeVisible();
  await dialog.getByRole("tab", { name: "Details" }).click();
  await expect(
    dialog.getByRole("button", { name: "Download MP4", exact: true }),
  ).toBeDisabled();
}

async function _assertFixedFontDraftExport(
  options: Readonly<{
    page: Page;
    dialog: Locator;
    getPayload: () =>
      | Readonly<{ id: string; options: Readonly<Record<string, unknown>> }>
      | undefined;
  }>,
): Promise<void> {
  const { page, dialog, getPayload } = options;
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await _selectPrimaryFont({
    page,
    dialog,
    optionName: /^Figtree Studio \(Measured/,
  });
  await expect(dialog.locator('[data-editor-fit-alert="true"]')).toHaveCount(0);
  await dialog.getByRole("tab", { name: "Details" }).click();
  const download = dialog.getByRole("button", {
    name: "Download MP4",
    exact: true,
  });
  await expect(download).toBeEnabled({ timeout: 15000 });
  const identityNode = dialog.locator("[data-acknowledged-theme-hash]");
  const acknowledgedHash =
    (await identityNode.getAttribute("data-acknowledged-theme-hash")) ?? "";
  const acknowledgedFontSignature =
    (await identityNode.getAttribute("data-acknowledged-font-signature")) ?? "";
  expect(acknowledgedHash.length).toBeGreaterThan(0);
  expect(acknowledgedFontSignature.length).toBeGreaterThan(0);
  await download.click();
  await expect.poll(getPayload).toBeTruthy();
  const payload = getPayload();
  if (!payload) {
    throw new Error("Expected intercepted export payload");
  }
  await DesignTokenDownloads.assertDeliveryMatchesAcknowledgedDraft({
    payload,
    acknowledgedHash,
    acknowledgedFontSignature,
  });
}

async function _runFontDraftFlow(
  options: Readonly<{
    page: Page;
    themeId: string;
    themeLabel: string;
    getPayload: () =>
      | Readonly<{ id: string; options: Readonly<Record<string, unknown>> }>
      | undefined;
  }>,
): Promise<void> {
  const { page, themeId, themeLabel, getPayload } = options;
  await page.goto(
    `/motion.html?section=compositions&film=shared-object-handoff&theme=${encodeURIComponent(themeId)}`,
  );
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Download MP4", exact: true }),
  ).toBeEnabled({ timeout: 20000 });
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await expect(dialog.getByRole("combobox", { name: "Theme" })).toHaveValue(
    themeLabel,
    { timeout: 10000 },
  );
  await _selectPrimaryFont({
    page,
    dialog,
    optionName: /^JetBrains Mono \(Measured/,
  });
  await _assertFontOverflowAndStaleState({ page, dialog });
  await _assertFixedFontDraftExport({ page, dialog, getPayload });
}

test("font draft selects a measured face, observes overflow and stale preview, then exports the acknowledged draft", async ({
  page,
}) => {
  test.setTimeout(45000);
  const themeId = `e2e-font-draft-${Date.now()}`;
  const themeLabel = `E2E Font Draft ${Date.now()}`;
  const themeFile = path.join(THEMES_DIRECTORY, `${themeId}.theme.json`);
  const document = DesignTokenDownloads.makeAdmittedFontDraftTheme({
    id: themeId,
    label: themeLabel,
  });
  let exportPayload:
    | Readonly<{ id: string; options: Readonly<Record<string, unknown>> }>
    | undefined;
  await page.route("**/events", (route) => {
    return route.abort();
  });
  await page.route("**/api/exports", async (route) => {
    exportPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ message: "Intercepted test export" }),
    });
  });
  await fs.writeFile(themeFile, `${JSON.stringify(document, null, 2)}\n`);
  try {
    await _runFontDraftFlow({
      page,
      themeId,
      themeLabel,
      getPayload: () => {
        return exportPayload;
      },
    });
  } finally {
    await fs.rm(themeFile, { force: true });
  }
});

test("save as new theme writes a theme file, and saving it in place then editing shows no changed-on-disk notice", async ({
  page,
}) => {
  const label = `E2E temporary ${Date.now()}`;
  const file = path.join(
    THEMES_DIRECTORY,
    `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.theme.json`,
  );
  // Writing the theme file republishes the showcase, which reloads open
  // pages. Holding the reload stream back keeps this page, and the draft
  // state under test, steady.
  await page.route("**/events", (route) => {
    return route.abort();
  });
  try {
    const dialog = await _openFirstMotionTokens(page);
    await _setEssentialColor({
      dialog,
      token: ACCENT_TOKEN,
      color: "#123456",
    });
    await dialog.getByRole("button", { name: "Save as new theme" }).click();
    await dialog.getByRole("textbox", { name: "New theme name" }).fill(label);
    await dialog.getByRole("button", { name: "Create theme" }).click();
    await _assertSavedThemeFile({ file, label, dialog });
    await _assertSavedThemeDraft(dialog);
  } finally {
    await fs.rm(file, { force: true });
  }
});

async function _assertSavedThemeDraft(dialog: Locator): Promise<void> {
  await _setEssentialColor({
    dialog,
    token: GROUND_TOKEN,
    color: "#222222",
  });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    dialog.getByRole("status").filter({ hasText: "Theme saved." }),
  ).toBeVisible();
  await _pickAccentSwatch(dialog);
  await expect(dialog.getByText("Unsaved changes")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeEnabled();
  await expect(
    dialog.getByText("This theme changed on disk", { exact: true }),
  ).toHaveCount(0);
}

async function _assertSavedThemeFile({
  file,
  label,
  dialog,
}: Readonly<{ file: string; label: string; dialog: Locator }>): Promise<void> {
  await expect
    .poll(() => {
      return fs.access(file).then(
        () => {
          return true;
        },
        () => {
          return false;
        },
      );
    })
    .toBe(true);
  expect(JSON.parse(await fs.readFile(file, "utf8"))).toMatchObject({
    extends: "classic",
    label,
  });
  await expect(dialog.getByRole("combobox", { name: "Theme" })).toHaveValue(
    label,
  );
}
