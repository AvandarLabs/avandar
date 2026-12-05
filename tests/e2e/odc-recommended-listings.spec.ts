import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { OdcRecommendedListingsFixtures } from "./helpers/OdcRecommendedListingsFixtures";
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
    .fill(OdcRecommendedListingsFixtures.SEARCH_WORD, { timeout: LONG_WAIT });
  await page
    .getByRole("region", { name: "Results" })
    .getByRole("listbox", { name: "Open datasets" })
    .getByRole("option", {
      name: new RegExp(
        OdcRecommendedListingsFixtures.INDICATOR_LISTING.displayName,
      ),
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
    .filter({
      hasText: OdcRecommendedListingsFixtures.DIMENSION_LISTING.displayName,
    });
}

test.describe("ODC recommended listings", () => {
  test.beforeEach(async () => {
    const admin = createSupabaseAdminClient();
    // A killed earlier run cannot clean up after itself, so its listings
    // would turn up in this run's search.
    await OdcRecommendedListingsFixtures.deleteFixtures(admin);
    await OdcRecommendedListingsFixtures.seedListing({
      admin,
      listing: OdcRecommendedListingsFixtures.DIMENSION_LISTING,
    });
    await OdcRecommendedListingsFixtures.seedListing({
      admin,
      listing: OdcRecommendedListingsFixtures.INDICATOR_LISTING,
    });
    await refreshCatalogFacetCounts(admin);
  });

  test.afterEach(async () => {
    const admin = createSupabaseAdminClient();
    await OdcRecommendedListingsFixtures.deleteFixtures(admin);
    await refreshCatalogFacetCounts(admin);
  });

  test("adds the listing recommended with an indicator from the notification after adding the indicator", async ({
    page,
    e2eWorkerDb,
  }) => {
    const dimensionDisplayName =
      OdcRecommendedListingsFixtures.DIMENSION_LISTING.displayName;
    const indicatorDisplayName =
      OdcRecommendedListingsFixtures.INDICATOR_LISTING.displayName;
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
        name: dimensionDisplayName,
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
        name: `Add ${dimensionDisplayName} to workspace`,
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
      hasText: `"${indicatorDisplayName}" is now in`,
    });
    await expect(addedNotification).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(
      addedNotification.getByText(
        `Recommended with it: ${dimensionDisplayName}`,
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
        hasText: `"${dimensionDisplayName}" is now in`,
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
        name: indicatorDisplayName,
        exact: true,
      })
      .click();
    // The count is a COUNT(*) over the data loaded from the copy.
    await expect(
      page.getByText(
        new RegExp(
          `^Open data.*\\b${OdcRecommendedListingsFixtures.INDICATOR_ROW_COUNT} rows`,
        ),
      ),
    ).toBeVisible({ timeout: LONG_WAIT });
  });
});
