import fs from "node:fs/promises";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DesignTokenDownloads } from "./DesignTokenDownloads";
import { runFontDraftFlow } from "./runFontDraftFlow";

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

test("selecting an overflowing measured face shows fit diagnostics, marks preview stale, and disables download until a fitting face is acknowledged for export", async ({
  page,
}) => {
  const themeId = `e2e-font-draft-${Date.now()}`;
  const themeLabel = `E2E Font Draft ${Date.now()}`;
  const themeFile = path.join(THEMES_DIRECTORY, `${themeId}.theme.json`);
  const document = DesignTokenDownloads.makeAdmittedFontDraftTheme({
    id: themeId,
    label: themeLabel,
  });
  let exportPayload:
    | { id: string; options: Record<string, unknown> }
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
    await runFontDraftFlow({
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

test("switching to JetBrains Mono in a motion modal marks background cards stale without crashing the page", async ({
  page,
}) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error);
  });
  await page.goto("/motion.html?theme=figtree-studio");
  await expect(page.locator(".motion-card svg").first()).toBeAttached({
    timeout: 15000,
  });
  await page
    .getByRole("button", { name: /^Explore / })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await expect(dialog.locator(".dialog-canvas svg").first()).toBeAttached();
  const primaryRow = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator('[data-token-path="atomic.fontFamily.primary"]');
  await primaryRow
    .getByRole("combobox", { name: "Font face · Primary" })
    .click();
  await page
    .getByRole("option", { name: /^JetBrains Mono \(Measured/ })
    .click();
  await expect(dialog.locator('[data-editor-fit-alert="true"]')).toContainText(
    "How to fix:",
  );
  await expect(
    dialog.locator('[data-editor-fit-alert="true"] [data-proposed-fix]'),
  ).toHaveCount(3);
  await expect(primaryRow).toHaveAttribute("data-token-has-issue", "true");
  await expect(
    primaryRow.locator('[data-token-fit-guidance="true"]'),
  ).toContainText("How to fix:");
  await expect(
    dialog.locator('[data-catalog-fit-report="true"]'),
  ).not.toContainText(/shipped catalog fixtures|arbitrary user content/i);
  await expect(dialog.locator('[data-stale-preview="true"]')).toBeVisible();
  await expect(
    page.locator('.motion-card [data-card-fit-stale="true"]').first(),
  ).toBeVisible();
  await dialog.getByRole("tab", { name: "Details" }).click();
  await expect(
    dialog.locator('[data-tokens-error-badge="true"]'),
  ).toBeVisible();
  await dialog
    .locator('[data-text-fit-error="true"]')
    .getByRole("button", { name: /Apply fix: Increase line spacing/ })
    .click();
  await expect(dialog.locator('[data-text-fit-error="true"]')).toHaveCount(0);
  await expect(dialog.locator('[data-tokens-error-badge="true"]')).toHaveCount(
    0,
  );
  await expect(dialog.locator('[data-stale-preview="true"]')).toHaveCount(0);
  await expect(
    dialog.locator('.dialog-canvas svg text[style*="Avandar Circuit"]').first(),
  ).toBeAttached({ timeout: 15000 });
  expect(pageErrors).toEqual([]);
});

test("changing graphic font family on the Avandar theme updates the open motion modal without crashing background cards", async ({
  page,
}) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error);
  });
  await page.goto("/motion.html?theme=avandar");
  await page
    .getByRole("button", { name: /^Explore / })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await expect(dialog.getByRole("combobox", { name: "Theme" })).toHaveValue(
    "Avandar (built-in)",
  );
  const lookAndFeel = dialog.getByRole("region", { name: "Look and feel" });
  await expect(
    lookAndFeel.locator('[data-token-path="atomic.fontFamily.figtree"]'),
  ).toHaveCount(0);
  await expect(
    lookAndFeel.locator('[data-token-path="atomic.fontFamily.systemMono"]'),
  ).toHaveCount(0);
  const graphicFontRow = lookAndFeel.locator(
    '[data-token-path="atomic.fontFamily.arial"]',
  );
  await graphicFontRow
    .getByRole("combobox", { name: "Font face · Animation text (main)" })
    .click();
  await expect(page.getByRole("option", { name: /stage only/i })).toHaveCount(
    0,
  );
  await page.getByRole("option", { name: /^Inter \(Measured/ }).click();
  await expect(
    dialog.locator('.dialog-canvas svg text[style*="Avandar Screen"]').first(),
  ).toBeAttached({ timeout: 15000 });
  await expect(
    page.locator('.motion-card svg text[style*="Avandar Screen"]').first(),
  ).toBeAttached({ timeout: 15000 });
  expect(pageErrors).toEqual([]);
});

test("stored stage-only font drafts show capability error cards and one-click Apply fix recovery", async ({
  page,
}) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error);
  });
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "video-theme-draft:v1:avandar",
      JSON.stringify({
        baseHash: "",
        draft: {
          patch: {
            other: {
              video: { atomic: { fontFamily: { arial: "figtree" } } },
            },
          },
          overrides: {},
        },
      }),
    );
  });
  await page.goto("/motion.html?theme=avandar");
  await page
    .getByRole("button", { name: /^Explore / })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  await expect(dialog.locator('[data-capability-error="true"]')).toContainText(
    "This font cannot be used for motion graphics",
  );
  await expect(
    dialog.locator('[data-editor-capability-alert="true"]'),
  ).toContainText("How to fix:");
  const graphicFontRow = dialog
    .getByRole("region", { name: "Look and feel" })
    .locator('[data-token-path="atomic.fontFamily.arial"]');
  await expect(graphicFontRow).toHaveAttribute("data-token-has-issue", "true");
  await dialog
    .locator('[data-capability-error="true"]')
    .getByRole("button", { name: /Apply fix: Switch font to Figtree Studio/ })
    .click();
  await expect(dialog.locator('[data-capability-error="true"]')).toHaveCount(0);
  await expect(
    dialog.locator('[data-editor-capability-alert="true"]'),
  ).toHaveCount(0);
  await expect(dialog.locator('[data-stale-preview="true"]')).toHaveCount(0);
  await expect(
    dialog.locator('.dialog-canvas svg text[style*="Avandar Grove"]').first(),
  ).toBeAttached({ timeout: 15000 });
  expect(pageErrors).toEqual([]);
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
