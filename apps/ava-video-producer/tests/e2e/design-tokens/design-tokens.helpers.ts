import fs from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";

/** The `themes` folder the theme-file tests write into and clean up. */
export const THEMES_DIRECTORY = path.join(process.cwd(), "themes");

/** The Accent token, by path and by its label in the Look and feel section. */
export const ACCENT_TOKEN = { path: "color.accent", label: "Accent" };

/** The Ground token, by path and by its label in the Look and feel section. */
export const GROUND_TOKEN = { path: "color.ground", label: "Ground" };

/**
 * Opens the first motion's modal on its Design tokens tab and returns the
 * modal's dialog.
 */
export async function openFirstMotionTokens(page: Page): Promise<Locator> {
  await page.goto("/motion.html");
  await page
    .getByRole("button", { name: /^Explore / })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  return dialog;
}

/**
 * Opens the shared-object handoff composition's modal on its Design tokens tab
 * and returns the modal's dialog.
 */
export async function openSharedObjectHandoffTokens(
  page: Page,
): Promise<Locator> {
  await page.goto("/motion.html?section=compositions");
  await page
    .getByRole("button", { name: "Explore Shared-object handoff" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Design tokens" }).click();
  return dialog;
}

/** Types a custom colour into one essential token row of the dialog. */
export async function setEssentialColor({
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

/** The SVG strokes painted in one colour, inside a scope. */
export function strokesIn({
  scope,
  color,
}: Readonly<{
  scope: Locator;
  color: string;
}>): Locator {
  return scope.locator(`svg [stroke="${color}"]`);
}

/** Picks the mint swatch from the Accent colour menu. */
export async function pickAccentSwatch(dialog: Locator): Promise<void> {
  await dialog
    .getByRole("region", { name: "Look and feel" })
    .getByRole("combobox", { name: "Accent" })
    .click();
  await dialog.getByRole("option", { name: /^Swatch mint/ }).click();
}

/**
 * Edits the ground colour of a saved theme and checks that a save clears the
 * unsaved state without a changed-on-disk notice.
 */
export async function assertSavedThemeDraft(dialog: Locator): Promise<void> {
  await setEssentialColor({
    dialog,
    token: GROUND_TOKEN,
    color: "#222222",
  });
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    dialog.getByRole("status").filter({ hasText: "Theme saved." }),
  ).toBeVisible();
  await pickAccentSwatch(dialog);
  await expect(dialog.getByText("Unsaved changes")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeEnabled();
  await expect(
    dialog.getByText("This theme changed on disk", { exact: true }),
  ).toHaveCount(0);
}

/**
 * Waits for a new theme file to exist with the given label, then checks the
 * dialog's theme selector shows that label.
 */
export async function assertSavedThemeFile({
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
