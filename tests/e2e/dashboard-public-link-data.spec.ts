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
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { expect, test } from "./fixtures/e2e.fixture";
import {
  SMALL_CALIFORNIA_CSV_EXPECTED_ROW_COUNT,
  SMALL_CALIFORNIA_CSV_PATH,
} from "./helpers/constants";
import { createDashboardWithDataVizBlock } from "./helpers/createDashboardWithDataVizBlock";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import { openShareModal } from "./helpers/shareModalFlow";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { installDuckDbExtensionCache } from "./setup/installDuckDbExtensionCache";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Browser, Locator, Page } from "@playwright/test";

const ORIGINAL_COLUMN_NAME = "Admin2";
const RENAMED_COLUMN_NAME = "County";
const PUBLIC_SNAPSHOT_BUCKET = "published";
/** The first three counties of the sample, in name order. */
const EXPECTED_COUNTIES = ["Alameda", "Alpine", "Amador"] as const;
const SELECTED_COUNTY = "Alameda";
const SELECTED_COUNTY_ROW_COUNT = 2;

/** What `beforeAll` created, so `afterAll` removes exactly that. */
const seededWorld: {
  workspaceId: string | undefined;
  datasetId: string | undefined;
} = { workspaceId: undefined, datasetId: undefined };

/** Lets the sign-in route send the author directly to the requested page. */
async function _signInAtPath(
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
async function _renameColumn(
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
async function _openPublicShareModal(page: Page): Promise<Locator> {
  await openShareModal(page);
  const dialog = page.getByRole("dialog", { name: /^Share / });
  await dialog.getByRole("combobox", { name: "General access" }).click();
  await page.getByRole("option", { name: "Anyone with the link" }).click();
  return dialog;
}

/**
 * Publishes the open dashboard to the web with its one dataset published
 * whole, through the share modal.
 */
async function _publishWholeDatasetPublicly(
  options: Readonly<{ page: Page; datasetName: string }>,
): Promise<void> {
  const { page } = options;
  const dialog = await _openPublicShareModal(page);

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

/** Checks the parquet delivered to a signed-out visitor and returns its URL. */
async function _expectPublishedCountySlice(
  options: Readonly<{
    browser: Browser;
    baseURL: string | undefined;
    dashboardId: string;
    datasetId: string;
  }>,
): Promise<string> {
  const { browser, baseURL, dashboardId, datasetId } = options;
  const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
  try {
    await installDuckDbExtensionCache(context);
    const visitor = await context.newPage();
    const [response] = await Promise.all([
      visitor.waitForResponse(
        (candidate) => {
          return (
            candidate.request().method() === "GET" &&
            new URL(candidate.url()).pathname.endsWith(
              `/datasets/${datasetId}.parquet`,
            )
          );
        },
        { timeout: LONG_WAIT },
      ),
      visitor.goto(`/d/${dashboardId}`, { waitUntil: "domcontentloaded" }),
    ]);
    expect(response.ok()).toBe(true);
    // Keep the visitor's URL and headers. Playwright's browser response can
    // have an empty body even when the server sends the complete binary file.
    const downloaded = await visitor.request.get(response.url(), {
      headers: await response.request().allHeaders(),
    });
    expect(downloaded.ok()).toBe(true);

    const directory = await mkdtemp(join(tmpdir(), "e2e-dashboard-snapshot-"));
    try {
      const file = join(directory, "snapshot.parquet");
      await writeFile(file, await downloaded.body());
      const instance = await DuckDBInstance.create(":memory:");
      try {
        const connection = await instance.connect();
        try {
          const reader = await connection.runAndReadAll(
            "SELECT * FROM read_parquet($1)",
            [file],
          );
          expect(reader.columnNames()).toEqual([RENAMED_COLUMN_NAME]);
          expect(reader.getRowsJson()).toEqual(
            Array.from({ length: SELECTED_COUNTY_ROW_COUNT }, () => {
              return [SELECTED_COUNTY];
            }),
          );
        } finally {
          connection.closeSync();
        }
      } finally {
        instance.closeSync();
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
    return response.url();
  } finally {
    await context.close();
  }
}

/**
 * Removes a dashboard and the snapshot objects its public publish uploaded.
 * Deleting the row does not remove Storage objects.
 */
async function _deletePublishedDashboard(
  options: Readonly<{
    admin: AvaSupabaseDBClient;
    dashboardId: string | undefined;
  }>,
): Promise<void> {
  const { admin, dashboardId } = options;
  if (dashboardId === undefined) {
    return;
  }
  const { data: dashboard } = await admin
    .from("dashboards")
    .select("snapshot_revision")
    .eq("id", dashboardId)
    .maybeSingle();
  if (dashboard?.snapshot_revision) {
    const datasetsFolder = `dashboards/${dashboardId}/revisions/${dashboard.snapshot_revision}/datasets`;
    const { data: objects } = await admin.storage
      .from(PUBLIC_SNAPSHOT_BUCKET)
      .list(datasetsFolder);
    const objectPaths = (objects ?? []).map((object) => {
      return `${datasetsFolder}/${object.name}`;
    });
    if (objectPaths.length > 0) {
      await admin.storage.from(PUBLIC_SNAPSHOT_BUCKET).remove(objectPaths);
    }
  }
  await deleteDashboardsByIds({ admin, dashboardIds: [dashboardId] });
}

test.describe("public dashboard link", () => {
  test.beforeAll(async ({ browser, e2eWorkerDb }, testInfo) => {
    const admin = createSupabaseAdminClient();
    const { workspaceSlug, primaryUser } = e2eWorkerDb;
    seededWorld.workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: workspaceSlug,
    });

    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      reducedMotion: "reduce",
    });
    await installDuckDbExtensionCache(context);
    try {
      const page = await context.newPage();
      await _signInAtPath({ page, path: `/${workspaceSlug}`, user: primaryUser });
      await importDatasetViaUi({
        page,
        filePath: SMALL_CALIFORNIA_CSV_PATH,
        expectedRowCount: SMALL_CALIFORNIA_CSV_EXPECTED_ROW_COUNT,
        workspaceSlug,
        onDatasetCreated: (datasetId) => {
          seededWorld.datasetId = datasetId;
        },
      });
      await _renameColumn({
        page,
        fromName: ORIGINAL_COLUMN_NAME,
        toName: RENAMED_COLUMN_NAME,
      });
    } finally {
      await context.close();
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

      await _signInAtPath({
        page,
        path: `/${workspaceSlug}/dashboards/edit/${dashboardId}`,
        user: primaryUser,
      });
      await _publishWholeDatasetPublicly({ page, datasetName: dataset.name });

      const visitorContext = await browser.newContext({
        baseURL: testInfo.project.use.baseURL,
        reducedMotion: "reduce",
      });
      await installDuckDbExtensionCache(visitorContext);
      try {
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
      } finally {
        await visitorContext.close();
      }
    } finally {
      await _deletePublishedDashboard({ admin, dashboardId });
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
    const visitorOptions = { browser, baseURL, dashboardId, datasetId };

    try {
      await _signInAtPath({ page, path: editorPath, user: primaryUser });
      const dialog = await _openPublicShareModal(page);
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
      await expect(slice.getByText(SELECTED_COUNTY, { exact: true })).toBeVisible();

      const publishPublicly = dialog.getByRole("button", {
        name: "Publish publicly",
      });
      await expect(publishPublicly).toBeEnabled({ timeout: MEDIUM_WAIT });
      await publishPublicly.click();
      await expect(dialog).toContainText("This dashboard is public", {
        timeout: LONG_WAIT,
      });
      const firstSnapshot = await _expectPublishedCountySlice(visitorOptions);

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
      const secondSnapshot = await _expectPublishedCountySlice(visitorOptions);
      expect(secondSnapshot).not.toBe(firstSnapshot);

      const editorState = await page.context().storageState();
      await page.close();
      // Prepare the renamed dataset before loading a new editor session.
      const { data: column } = await admin
        .from("dataset_columns")
        .update({ name: "County name" })
        .eq("dataset_id", datasetId)
        .eq("name", RENAMED_COLUMN_NAME)
        .select("id")
        .single()
        .throwOnError();
      try {
        const editor = await browser.newContext({
          baseURL,
          storageState: editorState,
        });
        try {
          const reopenedPage = await editor.newPage();
          await reopenedPage.goto(editorPath, { waitUntil: "domcontentloaded" });
          await openShareModal(reopenedPage);
          const reopenedDialog = reopenedPage.getByRole("dialog", {
            name: /^Share /,
          });
          await expect(
            reopenedDialog.getByText("This dashboard can't be published yet"),
          ).toBeVisible();
          await expect(
            reopenedDialog.getByRole("button", { name: "Update & republish" }),
          ).toBeDisabled();
        } finally {
          await editor.close();
        }
      } finally {
        await admin
          .from("dataset_columns")
          .update({ name: RENAMED_COLUMN_NAME })
          .eq("id", column.id)
          .throwOnError();
      }
    } finally {
      await _deletePublishedDashboard({ admin, dashboardId });
    }
  });
});
