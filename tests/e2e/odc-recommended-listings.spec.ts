import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import {
  deleteOdcRecommendedFixtures,
  ODC_RECOMMENDED_DIMENSION_LISTING,
  ODC_RECOMMENDED_INDICATOR_LISTING,
  ODC_RECOMMENDED_INDICATOR_ROW_COUNT,
  ODC_RECOMMENDED_SEARCH_WORD,
  seedOdcRecommendedListing,
} from "./helpers/odcRecommendedListingsFixtures";
import { refreshCatalogFacetCounts } from "./helpers/refreshCatalogFacetCounts";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { Locator, Page } from "@playwright/test";

/** Finds the seeded indicator in the open data catalog and opens it. */
async function _openIndicatorListing(
  options: Readonly<{ page: Page; workspaceSlug: string }>,
): Promise<void> {
  const { page, workspaceSlug } = options;
  await page.goto(`/${workspaceSlug}/data-manager/data-import`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("tab", { name: "Open data" }).click();
  await page
    .getByRole("textbox", { name: "Search open data" })
    .fill(ODC_RECOMMENDED_SEARCH_WORD, { timeout: LONG_WAIT });
  await page
    .getByRole("region", { name: "Results" })
    .getByRole("listbox", { name: "Open datasets" })
    .getByRole("option", {
      name: new RegExp(ODC_RECOMMENDED_INDICATOR_LISTING.displayName),
    })
    .click();
}

/** The recommended listing's row in the open listing's detail. */
function _recommendedRow(page: Page): Locator {
  return page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "Recommended with this dataset" }),
    })
    .getByRole("listitem")
    .filter({ hasText: ODC_RECOMMENDED_DIMENSION_LISTING.displayName });
}

test.describe("ODC recommended listings", () => {
  test.beforeEach(async () => {
    const admin = createSupabaseAdminClient();
    // A killed earlier run cannot clean up after itself, so its listings
    // would turn up in this run's search.
    await deleteOdcRecommendedFixtures(admin);
    await seedOdcRecommendedListing(admin, ODC_RECOMMENDED_DIMENSION_LISTING);
    await seedOdcRecommendedListing(admin, ODC_RECOMMENDED_INDICATOR_LISTING);
    await refreshCatalogFacetCounts(admin);
  });

  test.afterEach(async () => {
    const admin = createSupabaseAdminClient();
    await deleteOdcRecommendedFixtures(admin);
    await refreshCatalogFacetCounts(admin);
  });

  test("adds the listing recommended with an indicator from the notification after adding the indicator", async ({
    page,
    e2eWorkerDb,
  }) => {
    await signInWithEmailPassword(page, {
      email: e2eWorkerDb.primaryUser.email,
      password: e2eWorkerDb.primaryUser.password,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });
    await _openIndicatorListing({
      page,
      workspaceSlug: e2eWorkerDb.workspaceSlug,
    });

    const recommendedRow = _recommendedRow(page);
    await expect(
      recommendedRow.getByRole("button", {
        name: ODC_RECOMMENDED_DIMENSION_LISTING.displayName,
        exact: true,
      }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(
      recommendedRow.getByText("Names the codes in SpatialDim", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      recommendedRow.getByRole("button", {
        name: `Add ${ODC_RECOMMENDED_DIMENSION_LISTING.displayName} to workspace`,
      }),
    ).toBeVisible();
    await recommendedRow.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: ".temp/feat-gho-pipeline/recommended-with-this-dataset.png",
    });

    await page
      .getByRole("button", { name: "Add dataset to workspace" })
      .click();
    const addedNotification = page.getByRole("alert").filter({
      hasText: `"${ODC_RECOMMENDED_INDICATOR_LISTING.displayName}" is now in`,
    });
    await expect(addedNotification).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(
      addedNotification.getByText(
        `Recommended with it: ${ODC_RECOMMENDED_DIMENSION_LISTING.displayName}`,
      ),
    ).toBeVisible();
    await page.screenshot({
      path: ".temp/feat-gho-pipeline/dataset-added-notification.png",
    });

    await addedNotification
      .getByRole("button", { name: "Add them too" })
      .click();
    await expect(
      page.getByRole("alert").filter({
        hasText: `"${ODC_RECOMMENDED_DIMENSION_LISTING.displayName}" is now in`,
      }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(recommendedRow.getByText("In your workspace")).toBeVisible({
      timeout: MEDIUM_WAIT,
    });
    await page.screenshot({
      path: ".temp/feat-gho-pipeline/recommendation-added.png",
    });

    await page
      .getByRole("link", {
        name: ODC_RECOMMENDED_INDICATOR_LISTING.displayName,
        exact: true,
      })
      .click();
    // The count is a COUNT(*) over the data loaded from the copy.
    await expect(
      page.getByText(
        new RegExp(`^Open data.*\\b${ODC_RECOMMENDED_INDICATOR_ROW_COUNT} rows`),
      ),
    ).toBeVisible({ timeout: LONG_WAIT });
  });
});
