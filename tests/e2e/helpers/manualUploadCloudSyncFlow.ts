import { expect } from "@playwright/test";
import { LONG_WAIT, SHORT_WAIT } from "./timeouts";
import type { Page } from "@playwright/test";

/**
 * Parses the dataset id from a data-manager dataset URL.
 *
 * @param options.url Full page URL.
 * @param options.workspaceSlug Workspace slug segment.
 */
export function parseDatasetIdFromDataManagerUrl(options: {
  url: string;
  workspaceSlug: string;
}): string | undefined {
  const escaped = options.workspaceSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `/${escaped}/data-manager/([0-9a-f-]{36})(?:/|$|\\?)`,
    "i",
  );
  const match = options.url.match(re);

  return match?.[1];
}

/**
 * Matches the URL of any dataset page in the workspace, which is where a
 * completed dataset save lands.
 */
export function makeDatasetPageUrlPatternFromWorkspaceSlug(
  workspaceSlug: string,
): RegExp {
  const escapedWorkspaceSlug = workspaceSlug.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  return new RegExp(`/${escapedWorkspaceSlug}/data-manager/[0-9a-f-]{36}`, "i");
}

/**
 * After save, waits until the dataset header status pill shows "Synced online"
 * (background cloud upload finished).
 *
 * @param page Playwright page on the dataset meta view.
 */
export async function pollUntilCloudDatasetToggleShowsOnline(
  page: Page,
): Promise<void> {
  await expect(
    page.getByText("Synced online", { exact: true }),
  ).toBeVisible({ timeout: LONG_WAIT });
}

/**
 * Ensures cloud storage stays enabled, saves, and waits for the dataset meta
 * route (`/{workspaceSlug}/data-manager/{uuid}`). Uses `waitUntil: "commit"`
 * so client-side navigations are not blocked on a full `load` event.
 *
 * @param options.page Import form page.
 * @param options.workspaceSlug Workspace slug segment from the URL.
 * @param options.navigationTimeout Max ms to wait for navigation (default
 *   120_000).
 */
export async function ensureCloudStorageCheckedAndSaveDataset(options: {
  page: Page;
  workspaceSlug: string;
  navigationTimeout?: number;
}): Promise<void> {
  const { page, workspaceSlug } = options;
  const navigationTimeout = options.navigationTimeout ?? LONG_WAIT;

  const cloudCheckbox = page.getByRole("checkbox", {
    name: /This dataset can be stored in the cloud/i,
  });

  await expect(cloudCheckbox).toBeVisible({ timeout: SHORT_WAIT });

  if (!(await cloudCheckbox.isChecked())) {
    await cloudCheckbox.check();
  }

  const metaUrl = makeDatasetPageUrlPatternFromWorkspaceSlug(workspaceSlug);

  await page.getByRole("button", { name: "Save Dataset" }).click();
  await expect
    .poll(
      () => {
        return metaUrl.test(page.url());
      },
      { timeout: navigationTimeout },
    )
    .toBe(true);
}
