import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { expect } from "./fixtures/e2e.fixture";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Browser, BrowserContext, Page, Request } from "@playwright/test";

const PUBLIC_SNAPSHOT_BUCKET = "published";

async function _readParquetSlice(
  parquet: Buffer,
): Promise<{ columns: string[]; rows: unknown[][] }> {
  const directory = await mkdtemp(join(tmpdir(), "e2e-dashboard-snapshot-"));
  try {
    const file = join(directory, "snapshot.parquet");
    await writeFile(file, parquet);
    const instance = await DuckDBInstance.create(":memory:");
    try {
      const connection = await instance.connect();
      try {
        const reader = await connection.runAndReadAll(
          "SELECT * FROM read_parquet($1)",
          [file],
        );
        return { columns: reader.columnNames(), rows: reader.getRowsJson() };
      } finally {
        connection.closeSync();
      }
    } finally {
      instance.closeSync();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function _captureVisitorParquet(
  options: Readonly<{
    visitor: Page;
    dashboardId: string;
    datasetId: string;
  }>,
): Promise<{ parquet: Buffer; revisionPath: string }> {
  const { visitor, dashboardId, datasetId } = options;
  const revisionPrefix = `/storage/v1/object/published/dashboards/${dashboardId}/revisions/`;
  const datasetSuffix = `/datasets/${datasetId}.parquet`;
  const isDatasetParquet = (url: URL) => {
    return (
      url.pathname.startsWith(revisionPrefix) &&
      url.pathname.endsWith(datasetSuffix)
    );
  };
  const parquetByRequest = new WeakMap<Request, Buffer>();
  await visitor.route(isDatasetParquet, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const parquet = await response.body();
    parquetByRequest.set(request, parquet);
    await route.fulfill({ response, body: parquet });
  });
  const [response] = await Promise.all([
    visitor.waitForResponse(
      (candidate) => {
        return parquetByRequest.has(candidate.request());
      },
      { timeout: LONG_WAIT },
    ),
    visitor.goto(`/d/${dashboardId}`, { waitUntil: "domcontentloaded" }),
  ]);
  expect(response.ok()).toBe(true);
  const parquet = parquetByRequest.get(response.request());
  if (parquet === undefined) {
    throw new Error("The visitor did not receive the dataset parquet.");
  }
  return { parquet, revisionPath: new URL(response.url()).pathname };
}

type PublishedCountySliceOptions = {
  browser: Browser;
  baseURL: string | undefined;
  dashboardId: string;
  datasetId: string;
  renamedColumnName: string;
  selectedCounty: string;
  selectedCountyRowCount: number;
  withDashboardContext: <T>(
    opts: Readonly<{
      browser: Browser;
      baseURL: string | undefined;
      run: (context: BrowserContext) => Promise<T>;
    }>,
  ) => Promise<T>;
};

/**
 * Checks the parquet delivered to a signed-out visitor and returns its
 * revision path.
 */
export async function expectPublishedCountySlice(
  options: Readonly<PublishedCountySliceOptions>,
): Promise<string> {
  const { browser, baseURL, withDashboardContext } = options;
  return await withDashboardContext({
    browser,
    baseURL,
    run: async (context) => {
      const visitor = await context.newPage();
      const { parquet, revisionPath } = await _captureVisitorParquet({
        visitor,
        dashboardId: options.dashboardId,
        datasetId: options.datasetId,
      });
      const slice = await _readParquetSlice(parquet);
      expect(slice.columns).toEqual([options.renamedColumnName]);
      expect(slice.rows).toEqual(
        Array.from({ length: options.selectedCountyRowCount }, () => {
          return [options.selectedCounty];
        }),
      );
      await expect(
        visitor.getByRole("grid").getByRole("gridcell", {
          name: options.selectedCounty,
          exact: true,
        }),
      ).toHaveCount(options.selectedCountyRowCount, { timeout: MEDIUM_WAIT });
      return revisionPath;
    },
  });
}

/** Checks that a missing chosen column blocks republishing in the modal. */
export async function expectMissingColumnBlocksRepublish(
  options: Readonly<{
    dialog: ReturnType<Page["getByRole"]>;
    datasetName: string;
    columnName: string;
  }>,
): Promise<void> {
  const { dialog, datasetName, columnName } = options;
  await expect(
    dialog.getByText("This dashboard can't be published yet"),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      `"${datasetName}" no longer has ${columnName}. Under "Advanced options", choose again what to publish.`,
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Update & republish" }),
  ).toBeDisabled();
}

/**
 * Removes a dashboard and the snapshot objects its public publish uploaded.
 * Deleting the row does not remove Storage objects.
 */
export async function deletePublishedDashboard(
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
