import { assertIsDefined, promiseFlatMap, promiseMap } from "@avandar/utils";
import { expect } from "@playwright/test";
import { getUserIdByEmail } from "../../setup/e2eTestWorkspaceLifecycle";
import { runSqlOverDataset } from "../dataExplorerFlow";
import { parseDataPageIdFromEditorUrl } from "../parseDataPageIdFromEditorUrl";
import { deleteAllDataPagesForOwner } from "../seedDataPage";
import { openShareModal, setGeneralAccess } from "../shareModalFlow";
import { LONG_WAIT, MEDIUM_WAIT, SHORT_WAIT } from "../timeouts";
import { LiveDatasetPageFlow } from "./LiveDatasetPageFlow";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { LiveConnectorSession } from "./LiveConnectorE2e.types";
import type { Page } from "@playwright/test";

/** How much of a dataset a publish uploads: every column, or the queried. */
export type PublishedSliceMode = Extract<
  PublishSliceConfig.T["mode"],
  "all_columns" | "queried"
>;

/** The share modal's radio label for each slice mode. */
const SLICE_LABEL_BY_MODE: Record<PublishedSliceMode, string> = {
  all_columns: "Whole dataset",
  queried: "Only what's queried (recommended)",
};

async function _saveDatasetToNewDataPage(
  options: Readonly<{
    page: Page;
    dataset: SavedDataset;
    dataPageName: string;
  }>,
): Promise<void> {
  const { page, dataset, dataPageName } = options;
  await runSqlOverDataset({
    page,
    datasetName: dataset.datasetName,
    columnName: "region",
    sql: `SELECT region, cases FROM "${dataset.datasetId}" ORDER BY region`,
  });
  await expect(
    page.getByRole("gridcell", { name: "Highlands", exact: true }),
  ).toBeVisible({ timeout: LONG_WAIT });

  await page.getByRole("button", { name: /^save$/i }).click();
  await page.getByRole("menuitem", { name: /save to dashboard/i }).click();
  await page.getByLabel(/dashboard name/i).fill(dataPageName);
  await page.getByRole("button", { name: /create dashboard & save/i }).click();
  await expect(page.getByText(`Created "${dataPageName}"`)).toBeVisible({
    timeout: LONG_WAIT,
  });
}

async function _openDataPageEditor(
  options: Readonly<{ page: Page; dataPageName: string }>,
): Promise<string> {
  const { page, dataPageName } = options;
  await page.getByRole("link", { name: "Dashboards", exact: true }).click();
  await page
    .locator(".mantine-Card-root")
    .filter({ hasText: dataPageName })
    .click();
  await expect(page).toHaveURL(/\/dashboards\/edit\/[0-9a-f-]{36}/i, {
    timeout: LONG_WAIT,
  });
  const dataPageId = parseDataPageIdFromEditorUrl(page.url());
  assertIsDefined(
    dataPageId,
    `Could not parse dashboard id from ${page.url()}`,
  );
  return dataPageId;
}

async function _publishToWorkspace(
  options: Readonly<{
    page: Page;
    dataset: SavedDataset;
    sliceMode: PublishedSliceMode;
  }>,
): Promise<void> {
  const { page } = options;
  await openShareModal(page);
  await setGeneralAccess(page, "Workspace", "viewer");

  const dialog = page.getByRole("dialog", { name: /^Share / });
  await dialog.getByRole("button", { name: "Advanced options" }).click();
  await dialog
    .getByRole("button", { name: options.dataset.datasetName })
    .click();
  const sliceRadio = dialog.getByRole("radio", {
    name: SLICE_LABEL_BY_MODE[options.sliceMode],
  });
  await sliceRadio.check();
  await expect(sliceRadio).toBeChecked({ timeout: SHORT_WAIT });

  await dialog.getByRole("button", { name: "Publish to workspace" }).click();
  await expect(dialog).toContainText(
    "This dashboard is published to your workspace",
    { timeout: LONG_WAIT },
  );
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden({ timeout: MEDIUM_WAIT });
}

async function _expectLinkShowsPublishedRows(
  options: Readonly<{
    page: Page;
    session: LiveConnectorSession;
    workspaceSlug: string;
    dataPageId: string;
  }>,
): Promise<void> {
  const { page, session } = options;
  const readCountBeforeVisit = session.getDatasetReadUrls().length;
  await page.goto(`/${options.workspaceSlug}/d/${options.dataPageId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("gridcell", { name: "Highlands", exact: true }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(
    LiveDatasetPageFlow.getWholeNumberCell({ page, value: 450 }),
  ).toBeVisible();
  await expect(
    LiveDatasetPageFlow.getWholeNumberCell({ page, value: 999 }),
  ).toHaveCount(0);
  expect(session.getDatasetReadUrls()).toHaveLength(readCountBeforeVisit);
}

/** Every snapshot file a published data page uploaded to `bucket`. */
async function _getSnapshotFilePaths(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    bucket: string;
    dataPageId: string;
  }>,
): Promise<string[]> {
  const storage = options.supabaseAdminClient.storage.from(options.bucket);
  const revisionsFolder = `data-pages/${options.dataPageId}/revisions`;
  const { data: revisions } = await storage.list(revisionsFolder);
  return await promiseFlatMap(revisions ?? [], async (revision) => {
    const datasetsFolder = `${revisionsFolder}/${revision.name}/datasets`;
    const { data: files } = await storage.list(datasetsFolder);
    return (files ?? []).map((file) => {
      return `${datasetsFolder}/${file.name}`;
    });
  });
}

/**
 * Deletes a data page's snapshot files and its shares, which deleting its
 * row leaves behind: storage and `resource_shares.resource_id` have no
 * foreign key to cascade from.
 */
async function _deleteDataPageLeftovers(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    dataPageId: string;
  }>,
): Promise<void> {
  const { supabaseAdminClient, dataPageId } = options;
  await promiseMap(["published", "published-private"], async (bucket) => {
    const filePaths = await _getSnapshotFilePaths({
      supabaseAdminClient,
      bucket,
      dataPageId,
    });
    if (filePaths.length > 0) {
      await supabaseAdminClient.storage.from(bucket).remove(filePaths);
    }
  });
  await supabaseAdminClient
    .from("resource_shares")
    .delete()
    .eq("resource_type", "data_page")
    .eq("resource_id", dataPageId);
}

async function _deleteOwnerDataPages(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
    ownerEmail: string;
  }>,
): Promise<void> {
  const { supabaseAdminClient, workspaceId } = options;
  const ownerId = await getUserIdByEmail({
    supabaseAdminClient,
    email: options.ownerEmail,
  });
  const { data: dataPages } = await supabaseAdminClient
    .from("data_pages")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("owner_id", ownerId);
  await promiseMap(dataPages ?? [], (dataPage) => {
    return _deleteDataPageLeftovers({
      supabaseAdminClient,
      dataPageId: dataPage.id,
    });
  });
  await deleteAllDataPagesForOwner({
    admin: supabaseAdminClient,
    workspaceId,
    ownerEmail: options.ownerEmail,
  });
}

/**
 * Builds and publishes a data page over a live dataset through the UI, reads
 * it back, and cleans up what that created.
 */
export const LiveDatasetDataPageFlow = {
  /**
   * Queries the dataset's regions and cases in the Data Explorer and saves
   * the result as the only widget of a new data page, the way a user builds
   * their first one. The owner must have no data pages yet, so the save
   * opens in create mode.
   */
  saveDatasetToNewDataPage: _saveDatasetToNewDataPage,

  /**
   * Opens a data page's editor from the Data page.
   *
   * @returns The data page's id, read from the editor's URL.
   */
  openDataPageEditor: _openDataPageEditor,

  /** Asserts the open editor's widget renders the dataset's rows. */
  expectEditorWidgetShowsRows: async (page: Page): Promise<void> => {
    await expect(async () => {
      const editorFrame = page.locator("iframe").first().contentFrame();
      await expect(
        editorFrame.getByRole("gridcell", { name: "Highlands", exact: true }),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
    }).toPass({ timeout: LONG_WAIT });
  },

  /**
   * Publishes the open data page to the workspace through the share modal,
   * uploading the dataset's rows as `sliceMode` says.
   */
  publishToWorkspace: _publishToWorkspace,

  /**
   * Opens a published data page's link and asserts it shows the rows the
   * source held when it was published, read from the uploaded snapshot:
   * nothing reaches the source's dataset route during the visit.
   */
  expectLinkShowsPublishedRows: _expectLinkShowsPublishedRows,

  /**
   * Deletes every data page the owner has in the workspace, with the
   * snapshot files and shares publishing one created.
   */
  deleteOwnerDataPages: _deleteOwnerDataPages,
};
