import { chromium } from "@playwright/test";
import {
  deletePublishedDashboard,
  expectMissingColumnBlocksRepublish,
  expectPublishedCountySlice,
} from "./dashboard-public-link-data.helpers";
import {
  withDashboardContext,
  signInAtPath,
  renameColumn,
  openPublicShareModal,
} from "./dashboardPublicLinkTestHelpers";
import { expect, test as e2eTest } from "./fixtures/e2e.fixture";
import {
  SMALL_CALIFORNIA_CSV_EXPECTED_ROW_COUNT,
  SMALL_CALIFORNIA_CSV_PATH,
} from "./helpers/constants";
import { createDashboardWithDataVizBlock } from "./helpers/createDashboardWithDataVizBlock";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { openShareModal } from "./helpers/shareModalFlow";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";

/*
 * A publicly published dashboard, opened by a visitor with no session, runs
 * its chart's query against the published snapshot and shows the rows.
 *
 * The chart reads a column the owner renamed, and the dataset is published
 * whole. The stored upload keeps the original column name, so this pins that
 * a whole-dataset snapshot of a renamed column is published with the name the
 * chart's query uses rather than as a copy of that upload.
 *
 * The dataset is imported and its column renamed in `beforeAll`, in a browser
 * context of its own, so the session under test starts after both exist.
 */

const ORIGINAL_COLUMN_NAME = "Admin2";
const RENAMED_COLUMN_NAME = "County";
/** The first three counties of the sample, in name order. */
const EXPECTED_COUNTIES = ["Alameda", "Alpine", "Amador"] as const;
const SELECTED_COUNTY = "Alameda";
const SELECTED_COUNTY_ROW_COUNT = 2;

/** What `beforeAll` created, so `afterAll` removes exactly that. */
const seededWorld: {
  workspaceId: string | undefined;
  datasetId: string | undefined;
} = { workspaceId: undefined, datasetId: undefined };

const test = e2eTest.extend({
  context: async ({ context, browser, browserName, baseURL }, use) => {
    if (browserName === "webkit") {
      await withDashboardContext({ browser, baseURL, run: use });
      return;
    }
    await use(context);
  },
});

/**
 * Publishes the open dashboard to the web with its one dataset published
 * whole, through the share modal.
 */
async function _publishWholeDatasetPublicly(
  options: Readonly<{ page: Page; datasetName: string }>,
): Promise<void> {
  const { page } = options;
  const dialog = await openPublicShareModal(page);

  await dialog.getByRole("button", { name: "Advanced options" }).click();
  await dialog.getByRole("button", { name: options.datasetName }).click();
  await dialog.getByRole("radio", { name: "Whole dataset" }).check();

  // The seeded dashboard carries a slug, and publishing waits on the server's
  // answer to the custom URL check, the way a user waits for its tick.
  await expect(dialog.getByLabel("Custom URL is available")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await dialog.getByRole("button", { name: "Publish publicly" }).click();
  await expect(dialog).toContainText("This dashboard is public", {
    timeout: LONG_WAIT,
  });
}

test.describe("public dashboard link", () => {
  test.beforeAll(async ({ browser, browserName, e2eWorkerDb }, testInfo) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });
    seededWorld.workspaceId = workspaceId;

    // Use Chromium for the CSV fixture when the spec runs in WebKit.
    const fixtureBrowser =
      browserName === "webkit"
        ? await chromium.launch({ headless: true })
        : browser;
    try {
      await withDashboardContext({
        browser: fixtureBrowser,
        baseURL: testInfo.project.use.baseURL,
        run: async (context) => {
          const page = await context.newPage();
          await signInAtPath({
            page,
            path: `/${workspaceSlug}`,
            user: primaryUser,
          });
          await importDatasetViaUi({
            page,
            filePath: SMALL_CALIFORNIA_CSV_PATH,
            expectedRowCount: SMALL_CALIFORNIA_CSV_EXPECTED_ROW_COUNT,
            workspaceSlug,
            onDatasetCreated: (datasetId) => {
              seededWorld.datasetId = datasetId;
            },
          });
          await renameColumn({
            page,
            fromName: ORIGINAL_COLUMN_NAME,
            toName: RENAMED_COLUMN_NAME,
          });
        },
      });
    } finally {
      if (fixtureBrowser !== browser) {
        await fixtureBrowser.close();
      }
    }
  });

  test.afterAll(async () => {
    if (seededWorld.datasetId && seededWorld.workspaceId) {
      await deleteDatasetFixture({
        admin: createSupabaseAdminClient(),
        datasetId: seededWorld.datasetId,
        workspaceId: seededWorld.workspaceId,
      });
    }
  });

  test("a signed-out visitor sees the rows of a chart that reads a renamed column", async ({
    browser,
    page,
    e2eWorkerDb,
  }, testInfo) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const { datasetId, workspaceId } = seededWorld;
    if (!datasetId || !workspaceId) {
      throw new Error("beforeAll did not import the dataset.");
    }
    const { data: dataset } = await admin
      .from("datasets")
      .select("name")
      .eq("id", datasetId)
      .single()
      .throwOnError();
    let dashboardId: string | undefined;

    try {
      dashboardId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: primaryUser.email,
        name: "E2E public link data",
        rawSql: `SELECT DISTINCT "${RENAMED_COLUMN_NAME}" FROM "${datasetId}" ORDER BY 1 LIMIT ${EXPECTED_COUNTIES.length}`,
        vizConfig: { vizType: "table" },
      });

      await signInAtPath({
        page,
        path: `/${workspaceSlug}/dashboards/edit/${dashboardId}`,
        user: primaryUser,
      });
      await _publishWholeDatasetPublicly({ page, datasetName: dataset.name });

      await withDashboardContext({
        browser,
        baseURL: testInfo.project.use.baseURL,
        run: async (visitorContext) => {
          const visitorPage = await visitorContext.newPage();
          await visitorPage.goto(`/d/${dashboardId}`, {
            waitUntil: "domcontentloaded",
          });
          // The dashboard's only tile is the table chart.
          const chartTable = visitorPage.getByRole("grid");
          await expect(
            chartTable.getByRole("columnheader", { name: RENAMED_COLUMN_NAME }),
          ).toBeVisible({ timeout: LONG_WAIT });
          await expect(
            chartTable.getByRole("gridcell", {
              name: EXPECTED_COUNTIES[0],
              exact: true,
            }),
          ).toBeVisible();
          await expect(
            chartTable.getByRole("gridcell", {
              name: EXPECTED_COUNTIES[1],
              exact: true,
            }),
          ).toBeVisible();
          await expect(
            chartTable.getByRole("gridcell", {
              name: EXPECTED_COUNTIES[2],
              exact: true,
            }),
          ).toBeVisible();
          await expect(
            visitorPage.getByText("This query could not run"),
          ).toHaveCount(0);
        },
      });
    } finally {
      await deletePublishedDashboard({ admin, dashboardId });
    }
  });

  test("a visitor receives only the chosen columns and rows after every publish", async ({
    browser,
    page,
    e2eWorkerDb,
  }, testInfo) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const { datasetId, workspaceId } = seededWorld;
    if (!datasetId || !workspaceId) {
      throw new Error("beforeAll did not import the dataset.");
    }
    const { data: dataset } = await admin
      .from("datasets")
      .select("name")
      .eq("id", datasetId)
      .single()
      .throwOnError();
    const dashboardId = await createDashboardWithDataVizBlock({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      name: "E2E county dashboard",
      rawSql: `SELECT * FROM "${datasetId}"`,
      vizConfig: { vizType: "table" },
    });
    const baseURL = testInfo.project.use.baseURL;
    const editorPath = `/${workspaceSlug}/dashboards/edit/${dashboardId}`;
    const visitorOptions = {
      browser,
      baseURL,
      dashboardId,
      datasetId,
      renamedColumnName: RENAMED_COLUMN_NAME,
      selectedCounty: SELECTED_COUNTY,
      selectedCountyRowCount: SELECTED_COUNTY_ROW_COUNT,
      withDashboardContext,
    };

    try {
      await signInAtPath({ page, path: editorPath, user: primaryUser });
      const dialog = await openPublicShareModal(page);
      await dialog.getByRole("button", { name: "Advanced options" }).click();
      await dialog.getByRole("button", { name: dataset.name }).click();
      await dialog.getByRole("radio", { name: "Custom selection" }).check();

      const customDatasetName = `${dataset.name} Custom`;
      const slice = dialog.getByRole("region", { name: customDatasetName });
      await expect(
        slice.getByRole("checkbox", { name: /^County\b/ }),
      ).toBeChecked();
      const otherColumns = slice.getByRole("checkbox", {
        name: /^(?!County\b)/,
      });
      for (const checkbox of await otherColumns.all()) {
        await checkbox.uncheck();
      }
      await slice.getByPlaceholder("+ Add row filter").click();
      await page
        .getByRole("option", { name: RENAMED_COLUMN_NAME, exact: true })
        .click();
      const values = slice.getByPlaceholder(
        "Enter values; press Enter after each",
      );
      await values.fill(SELECTED_COUNTY);
      await values.press("Enter");
      await expect(
        slice.getByText(SELECTED_COUNTY, { exact: true }),
      ).toBeVisible();

      const publishPublicly = dialog.getByRole("button", {
        name: "Publish publicly",
      });
      await expect(publishPublicly).toBeEnabled({ timeout: MEDIUM_WAIT });
      await publishPublicly.click();
      await expect(dialog).toContainText("This dashboard is public", {
        timeout: LONG_WAIT,
      });
      const firstRevisionPath =
        await expectPublishedCountySlice(visitorOptions);

      await page.reload({ waitUntil: "domcontentloaded" });
      await openShareModal(page);
      await dialog.getByRole("button", { name: "Advanced options" }).click();
      await expect(
        dialog.getByRole("button", { name: customDatasetName, exact: true }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "Update & republish" }).click();
      await expect(
        page.getByText("Dashboard share settings updated."),
      ).toBeVisible({ timeout: LONG_WAIT });
      const secondRevisionPath =
        await expectPublishedCountySlice(visitorOptions);
      expect(secondRevisionPath).not.toBe(firstRevisionPath);
    } finally {
      await deletePublishedDashboard({ admin, dashboardId });
    }
  });

  test("a missing chosen column blocks republishing until the author chooses again", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    const { datasetId, workspaceId } = seededWorld;
    if (!datasetId || !workspaceId) {
      throw new Error("beforeAll did not import the dataset.");
    }
    const { data: dataset } = await admin
      .from("datasets")
      .select("name")
      .eq("id", datasetId)
      .single()
      .throwOnError();
    const dashboardId = await createDashboardWithDataVizBlock({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      name: "E2E missing column dashboard",
      rawSql: `SELECT * FROM "${datasetId}"`,
      vizConfig: { vizType: "table" },
      visibility: "public",
      snapshotRevision: crypto.randomUUID(),
    });
    const missingColumnName = "Retired county";
    try {
      await admin
        .from("data_pages__publish_settings")
        .insert({
          data_page_id: dashboardId,
          settings: {
            version: 1,
            slices: {
              [datasetId]: {
                mode: "custom",
                columns: [missingColumnName],
                rowFilters: [],
              },
            },
          },
        })
        .throwOnError();
      await signInAtPath({
        page,
        path: `/${workspaceSlug}/dashboards/edit/${dashboardId}`,
        user: primaryUser,
      });
      await openShareModal(page);
      await expectMissingColumnBlocksRepublish({
        dialog: page.getByRole("dialog", { name: /^Share / }),
        datasetName: dataset.name,
        columnName: missingColumnName,
      });
    } finally {
      await deletePublishedDashboard({ admin, dashboardId });
    }
  });
});
