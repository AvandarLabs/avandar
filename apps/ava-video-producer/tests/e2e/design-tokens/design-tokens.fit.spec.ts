import fs from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  ACCENT_TOKEN,
  assertSavedThemeDraft,
  assertSavedThemeFile,
  openFirstMotionTokens,
  setEssentialColor,
  THEMES_DIRECTORY,
} from "./design-tokens.helpers";
import { DesignTokenDownloads } from "./DesignTokenDownloads";
import { runFontDraftFlow } from "./runFontDraftFlow";

/*
 * Font fit, built-in theme rules, and saving theme files from the Atlas modals.
 * The one file a test creates is deleted in `finally`. The save-as-new test
 * stays last: writing or deleting a theme file republishes the showcase, which
 * reloads every open page, so it must not run before a test that needs a
 * stable page.
 */

test("built-in themes offer only Save as new theme", async ({ page }) => {
  const dialog = await openFirstMotionTokens(page);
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
  const dialog = await openFirstMotionTokens(page);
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
    const dialog = await openFirstMotionTokens(page);
    await setEssentialColor({
      dialog,
      token: ACCENT_TOKEN,
      color: "#123456",
    });
    await dialog.getByRole("button", { name: "Save as new theme" }).click();
    await dialog.getByRole("textbox", { name: "New theme name" }).fill(label);
    await dialog.getByRole("button", { name: "Create theme" }).click();
    await assertSavedThemeFile({ file, label, dialog });
    await assertSavedThemeDraft(dialog);
  } finally {
    await fs.rm(file, { force: true });
  }
});
