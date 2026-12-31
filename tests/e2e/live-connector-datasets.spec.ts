import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { switchToWorkspaceUser } from "./helpers/auth";
import { runSqlOverDataset } from "./helpers/dataExplorerFlow";
import { LiveConnectorE2eRegistry } from "./helpers/liveConnectors/LiveConnectorE2eRegistry";
import { LiveDatasetDataPageFlow } from "./helpers/liveConnectors/LiveDatasetDataPageFlow";
import { LiveDatasetPageFlow } from "./helpers/liveConnectors/LiveDatasetPageFlow";
import { LiveSourceTable } from "./helpers/liveConnectors/LiveSourceTable";
import { withLiveConnector } from "./helpers/liveConnectors/withLiveConnector";
import { LONG_WAIT } from "./helpers/timeouts";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { PublishedSliceMode } from "./helpers/liveConnectors/LiveDatasetDataPageFlow";
import type { LiveConnectorTestContext } from "./helpers/liveConnectors/withLiveConnector";
import type { Page } from "@playwright/test";

/**
 * Every live connector, held to the same end-to-end checks. A live source's
 * rows can change without anyone re-importing it, so past its import a live
 * connector must type its columns from its source, re-read its rows on
 * request, let any member who can see the dataset read it, and keep its
 * data pages working once published. Each check below runs once per live
 * source type in `LiveConnectorE2eRegistry`, so a new connector is covered by
 * adding its entry.
 *
 * Each connector's stubs sit at the browser's network boundary: Google's
 * endpoints for a sheet's import, and our own edge function's routes for
 * everything else. Those routes read the source on the server with the
 * importer's credential, where `page.route` cannot reach, so who may read
 * through them is covered by their route tests instead. Here, the UI, the
 * client, DuckDB and the data pages all run for real.
 */

type RegisteredLiveConnector = ReturnType<
  typeof LiveConnectorE2eRegistry.getLiveConnectors
>[number];

/** Each slice a data page over a live dataset is published with. */
const PUBLISH_CASES: ReadonlyArray<{
  sliceMode: PublishedSliceMode;
  sliceDescription: string;
}> = [
  { sliceMode: "all_columns", sliceDescription: "the whole dataset" },
  { sliceMode: "queried", sliceDescription: "only its queried columns" },
];

/** Signs out the importer and signs in as the workspace's other member. */
async function _switchToOtherMember(
  options: Readonly<{ page: Page; e2eWorkerDb: E2EWorkerDb }>,
): Promise<void> {
  await switchToWorkspaceUser(options.page, {
    email: options.e2eWorkerDb.secondaryUser.email,
    password: options.e2eWorkerDb.secondaryUser.password,
    workspaceSlug: options.e2eWorkerDb.workspaceSlug,
  });
}

/**
 * Runs `body` with the importer owning no data pages in the workspace, so a
 * save to a data page opens in create mode, and deletes every data page they
 * own afterwards, even when `body` fails.
 */
async function _withNoOwnerDataPages(
  options: Readonly<{
    context: Readonly<LiveConnectorTestContext>;
    body: () => Promise<void>;
  }>,
): Promise<void> {
  const { supabaseAdminClient, workspaceId, e2eWorkerDb } = options.context;
  const ownerDataPages = {
    supabaseAdminClient,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
  };
  await LiveDatasetDataPageFlow.deleteOwnerDataPages(ownerDataPages);
  try {
    await options.body();
  } finally {
    await LiveDatasetDataPageFlow.deleteOwnerDataPages(ownerDataPages);
  }
}

async function _expectTypedColumnsFromSource(
  context: Readonly<LiveConnectorTestContext>,
): Promise<void> {
  const { page, session } = context;
  const dataset = await session.importDataset(page);

  // Only a number summary averages, and only a date summary
  // measures the days a column covers.
  await page.getByRole("tab", { name: "Data Summary" }).click();
  await LiveDatasetPageFlow.expectColumnSummary({
    page,
    columnName: "cases",
    typeLabel: "Whole number",
    expectedFigure: "281.67",
  });
  await LiveDatasetPageFlow.expectColumnSummary({
    page,
    columnName: "reported_on",
    typeLabel: "Date",
    expectedFigure: "85 days",
  });

  // What DuckDB holds, which the summary alone cannot show: a date
  // summary casts its column to a date itself.
  await runSqlOverDataset({
    page,
    datasetName: dataset.datasetName,
    columnName: "region",
    sql: `SELECT typeof(cases) AS cases_type, typeof(reported_on) AS reported_on_type FROM "${dataset.datasetId}" LIMIT 1`,
  });
  await expect(page.getByRole("gridcell")).toHaveText(["BIGINT", "DATE"], {
    timeout: LONG_WAIT,
  });
}

async function _expectChangedSourceRowAfterRefresh(
  options: Readonly<{
    context: Readonly<LiveConnectorTestContext>;
    connector: RegisteredLiveConnector["connector"];
  }>,
): Promise<void> {
  const { page, session } = options.context;
  await session.importDataset(page);
  await expect(
    LiveDatasetPageFlow.getWholeNumberCell({ page, value: 450 }),
  ).toBeVisible({ timeout: LONG_WAIT });

  // The summary's queries never go stale on their own, so its
  // average only moves if the refresh re-runs them.
  await page.getByRole("tab", { name: "Data Summary" }).click();
  const casesSummary = {
    page,
    columnName: "cases",
    typeLabel: "Whole number",
  };
  await LiveDatasetPageFlow.expectColumnSummary({
    ...casesSummary,
    expectedFigure: "281.67",
  });

  session.setSourceRows(LiveSourceTable.rowsAfterEdit);
  await LiveDatasetPageFlow.refreshFromSource({
    page,
    connector: options.connector,
  });
  await LiveDatasetPageFlow.expectColumnSummary({
    ...casesSummary,
    expectedFigure: "464.67",
  });
  await page.getByRole("tab", { name: "Metadata" }).click();
  await expect(
    LiveDatasetPageFlow.getWholeNumberCell({ page, value: 999 }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(
    LiveDatasetPageFlow.getWholeNumberCell({ page, value: 450 }),
  ).toHaveCount(0);
}

async function _expectNonImporterMemberReadsRows(
  context: Readonly<LiveConnectorTestContext>,
): Promise<void> {
  const { page, e2eWorkerDb, session } = context;
  const dataset = await session.importDataset(page);
  await _switchToOtherMember({ page, e2eWorkerDb });

  // Signing in again discarded the importer's page, so every read
  // from here on is the member's.
  const readCountBeforeMemberOpens = session.getDatasetReadUrls().length;
  await page.getByRole("link", { name: "Data Sources" }).click();
  await page
    .getByRole("link", { name: dataset.datasetName, exact: true })
    .click();
  await expect(
    page.getByRole("gridcell", { name: "Highlands", exact: true }),
  ).toBeVisible({ timeout: LONG_WAIT });

  // Through the dataset's own route, the one that reads with the
  // importer's credential, not a credential of the member's own.
  const memberReadUrls = session
    .getDatasetReadUrls()
    .slice(readCountBeforeMemberOpens);
  expect(memberReadUrls.length).toBeGreaterThan(0);
  memberReadUrls.forEach((url) => {
    expect(url).toContain(`/datasets/${dataset.datasetId}/`);
  });
}

async function _expectWidgetRendersLiveRows(
  options: Readonly<{
    context: Readonly<LiveConnectorTestContext>;
    sourceType: RegisteredLiveConnector["sourceType"];
  }>,
): Promise<void> {
  const { page, session } = options.context;
  const dataset = await session.importDataset(page);
  const dataPageName = `E2E live widget ${options.sourceType}`;
  await LiveDatasetDataPageFlow.saveDatasetToNewDataPage({
    page,
    dataset,
    dataPageName,
  });
  await LiveDatasetDataPageFlow.openDataPageEditor({ page, dataPageName });
  await LiveDatasetDataPageFlow.expectEditorWidgetShowsRows(page);
}

/**
 * Publishes a data page over the connector's dataset to the workspace with
 * `sliceMode`, edits the source, and asserts the workspace's other member
 * opening the data page's link sees the rows as they were published.
 */
async function _expectMemberReadsPublishedRows(
  options: Readonly<{
    context: Readonly<LiveConnectorTestContext>;
    sliceMode: PublishedSliceMode;
  }>,
): Promise<void> {
  const { page, e2eWorkerDb, session } = options.context;
  const dataset = await session.importDataset(page);
  const dataPageName = `E2E live publish ${dataset.datasetName}`;
  await LiveDatasetDataPageFlow.saveDatasetToNewDataPage({
    page,
    dataset,
    dataPageName,
  });
  const dataPageId = await LiveDatasetDataPageFlow.openDataPageEditor({
    page,
    dataPageName,
  });
  await LiveDatasetDataPageFlow.publishToWorkspace({
    page,
    dataset,
    sliceMode: options.sliceMode,
  });

  // The member has no cached copy of the dataset, so a viewer that read the
  // live source would show the edited row.
  session.setSourceRows(LiveSourceTable.rowsAfterEdit);
  await _switchToOtherMember({ page, e2eWorkerDb });
  await LiveDatasetDataPageFlow.expectLinkShowsPublishedRows({
    page,
    session,
    workspaceSlug: e2eWorkerDb.workspaceSlug,
    dataPageId,
  });
}

function _registerLiveConnectorReadTests(
  connector: RegisteredLiveConnector["connector"],
): void {
  test("types a whole-number and a date column as numbers and dates", async ({
    page,
    e2eWorkerDb,
  }) => {
    await withLiveConnector({
      page,
      e2eWorkerDb,
      connector,
      body: _expectTypedColumnsFromSource,
    });
  });

  test("shows a changed source row after a refresh", async ({
    page,
    e2eWorkerDb,
  }) => {
    await withLiveConnector({
      page,
      e2eWorkerDb,
      connector,
      body: (context) => {
        return _expectChangedSourceRowAfterRefresh({ context, connector });
      },
    });
  });

  // Requesting `e2eViewerMembership` is what makes the secondary user a
  // Global Viewer member of the workspace for this test.
  test("lets a member who did not import it read its rows", async ({
    page,
    e2eWorkerDb,
    e2eViewerMembership: _viewerMembership,
  }) => {
    await withLiveConnector({
      page,
      e2eWorkerDb,
      connector,
      body: _expectNonImporterMemberReadsRows,
    });
  });
}

function _registerLiveConnectorDataPageTests(
  entry: RegisteredLiveConnector,
): void {
  const { sourceType, connector } = entry;

  test("renders its rows in a dashboard widget", async ({
    page,
    e2eWorkerDb,
  }) => {
    await withLiveConnector({
      page,
      e2eWorkerDb,
      connector,
      body: async (context) => {
        await _withNoOwnerDataPages({
          context,
          body: () => {
            return _expectWidgetRendersLiveRows({ context, sourceType });
          },
        });
      },
    });
  });

  PUBLISH_CASES.forEach(({ sliceMode, sliceDescription }) => {
    test(`publishes ${sliceDescription} so a member reads the published rows after the source changes`, async ({
      page,
      e2eWorkerDb,
      e2eViewerMembership: _viewerMembership,
    }) => {
      await withLiveConnector({
        page,
        e2eWorkerDb,
        connector,
        body: async (context) => {
          await _withNoOwnerDataPages({
            context,
            body: () => {
              return _expectMemberReadsPublishedRows({ context, sliceMode });
            },
          });
        },
      });
    });
  });
}

LiveConnectorE2eRegistry.getLiveConnectors().forEach((entry) => {
  test.describe(`${entry.sourceType} live dataset`, () => {
    _registerLiveConnectorReadTests(entry.connector);
    _registerLiveConnectorDataPageTests(entry);
  });
});
