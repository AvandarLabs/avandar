import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { expect, type Locator, type Page } from "@playwright/test";

/** The `themes` folder the theme-file tests write into and clean up. */
export const THEMES_DIRECTORY = path.join(process.cwd(), "themes");

/** The Accent token, by path and by its label in the Look and feel section. */
export const ACCENT_TOKEN = {
  /** The token's path in the theme file. */
  path: "color.accent",
  /** The token's label in the Look and feel section. */
  label: "Accent",
};

/** The Ground token, by path and by its label in the Look and feel section. */
export const GROUND_TOKEN = {
  /** The token's path in the theme file. */
  path: "color.ground",
  /** The token's label in the Look and feel section. */
  label: "Ground",
};

/**
 * Opens the first motion's modal on its Design tokens tab and returns the
 * modal's dialog.
 */
export async function openFirstMotionTokens(page: Page): Promise<Locator> {
  await page.goto("/motion.html?theme=classic");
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
  await page.goto("/motion.html?section=compositions&theme=classic");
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

const CATALOG_EXAMPLE_COUNT_SCRIPT = [
  'import { makeCatalogFitFixturesFromContracts } from "./src/videoThemeEditor/catalogFitReport/makeCatalogFitFixturesFromContracts.ts";',
  'import { makeVideoThemeLibraryFromDocuments } from "./src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments.ts";',
  'import { EMPTY_THEME_DRAFT } from "./src/videoThemeEditor/ThemeDrafts/ThemeDrafts.ts";',
  'const fixtures = makeCatalogFitFixturesFromContracts({ library: makeVideoThemeLibraryFromDocuments([]), themeId: "classic", draft: EMPTY_THEME_DRAFT, revision: "count", excludeLegacyScriptStressFixtures: true });',
  "process.stdout.write(String(fixtures.length));",
].join("\n");

/**
 * How many built-in examples the Atlas catalog checks: every stock default and
 * declared fixture it can measure. Fixtures build their checks lazily, so this
 * counts them without measuring anything.
 */
async function _countCatalogExamples(): Promise<number> {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      "./scripts/yaml/registerYaml.ts",
      "--input-type=module",
      "-e",
      CATALOG_EXAMPLE_COUNT_SCRIPT,
    ],
    { cwd: process.cwd() },
  );
  return Number(stdout);
}

/**
 * Waits for the Atlas catalog summary to report a finished pass over every
 * built-in example, such as after a theme or item edit in a motion modal.
 */
export async function expectCatalogSummaryCoversEveryExample(
  page: Page,
): Promise<void> {
  const total = await _countCatalogExamples();
  expect(total).toBeGreaterThan(0);
  const summary = new RegExp(
    `^(All ${total} built-in animation examples fit|Built-in animation examples: \\d+ of ${total} fit)`,
  );
  await expect(page.getByText(summary).first()).toBeAttached({
    timeout: 30000,
  });
}
