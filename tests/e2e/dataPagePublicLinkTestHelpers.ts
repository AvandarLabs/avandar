import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "./fixtures/e2e.fixture";
import { openShareModal } from "./helpers/shareModalFlow";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { installDuckDbExtensionCache } from "./setup/installDuckDbExtensionCache";
import { stubFeaturebaseSdk } from "./setup/stubFeaturebaseSdk";
import { stubTurnstileScript } from "./setup/stubTurnstileScript";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

type WithDataPageContextOptions<T> = {
  browser: Browser;
  baseURL: string | undefined;
  hasTouch?: boolean;
  deviceScaleFactor?: number;
  run: (context: BrowserContext) => Promise<T>;
};

/** Supplies an isolated context with an IndexedDB Parquet cache. */
export async function withDataPageContext<T>(
  options: Readonly<WithDataPageContextOptions<T>>,
): Promise<T> {
  const { browser, baseURL, hasTouch, run } = options;
  const browserType = browser.browserType();
  // WebKit stores Parquet blobs in IndexedDB with a persistent profile.
  const profileDirectory =
    browserType.name() === "webkit"
      ? await mkdtemp(join(tmpdir(), "e2e-data-page-webkit-"))
      : undefined;
  const contextOptions = {
    baseURL,
    hasTouch,
    deviceScaleFactor: options.deviceScaleFactor,
    reducedMotion: "reduce" as const,
  };
  try {
    const context = profileDirectory
      ? await browserType.launchPersistentContext(profileDirectory, {
          ...contextOptions,
          headless: true,
        })
      : await browser.newContext(contextOptions);
    try {
      await installDuckDbExtensionCache(context);
      await stubFeaturebaseSdk(context);
      await stubTurnstileScript(context);
      return await run(context);
    } finally {
      await context.close();
    }
  } finally {
    if (profileDirectory) {
      await rm(profileDirectory, { recursive: true, force: true });
    }
  }
}

/** Lets the sign-in route send the author directly to the requested page. */
export async function signInAtPath(
  options: Readonly<{
    page: Page;
    path: string;
    user: Readonly<{ email: string; password: string }>;
  }>,
): Promise<void> {
  const { page, path, user } = options;
  const search = new URLSearchParams({ redirect: path });
  await page.goto(`/signin?${search}`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(user.email);
  await page.getByRole("textbox", { name: "Password" }).fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(path, { timeout: LONG_WAIT });
}

/** Renames one column from the dataset page's column table. */
export async function renameColumn(
  options: Readonly<{ page: Page; fromName: string; toName: string }>,
): Promise<void> {
  const { page } = options;
  await page
    .getByRole("row")
    .filter({
      has: page.getByRole("cell", { name: options.fromName, exact: true }),
    })
    .getByRole("button", { name: "Edit" })
    .click();
  // Editing turns the name cell into a textbox, so the row is found again by
  // the Save button only the row being edited shows.
  const editingRow = page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: "Save" }) });
  // The name is the row's first editable field.
  await editingRow.getByRole("textbox").first().fill(options.toName);
  await editingRow.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Column description updated successfully!"),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
}

/** Opens Share and selects the public audience. */
export async function openPublicShareModal(page: Page): Promise<Locator> {
  await openShareModal(page);
  const dialog = page.getByRole("dialog", { name: /^Share / });
  await dialog.getByRole("combobox", { name: "General access" }).click();
  await page.getByRole("option", { name: "Anyone with the link" }).click();
  return dialog;
}
