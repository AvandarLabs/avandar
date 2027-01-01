import { prop } from "@avandar/utils";
import { readAllRows } from "$/db/supabase/readAllRows.ts";
import { OLD_SNAPSHOT_FOLDER } from "$/models/DataPage/translateStoredNames/translateStoredNames.ts";
import {
  DATA_PAGE_PICTURES_BUCKET,
  WorkspaceDeletionStorage,
} from "$/workspaces/WorkspaceDeletion/WorkspaceDeletionStorage.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";
import type { WorkspaceFileList } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletionStorage.ts";

export type { WorkspaceFileList };

/** The bucket holding each workspace's files under `<workspaceId>/`. */
const WORKSPACES_BUCKET = "workspaces";

/**
 * Buckets holding published data page snapshots. A snapshot is named
 * `data-pages/<dataPageId>/...` with no workspace segment, so the
 * `workspaces` bucket sweep never reaches one.
 */
const DATA_PAGE_SNAPSHOT_BUCKETS = ["published", "published-private"] as const;

/** The folders a page's published files can be in, in each of the buckets. */
const DATA_PAGE_SNAPSHOT_FOLDERS = ["data-pages", OLD_SNAPSHOT_FOLDER] as const;

/** A workspace deletion step whose failure need not stop the deletion. */
export type WorkspaceCleanupStep =
  | "polarRevoke"
  | "workspaceFiles"
  | "dataPageSnapshots"
  | "dataPagePictures";

/** A cleanup step that failed, as reported to `onCleanupFailure`. */
export type WorkspaceCleanupFailure = Readonly<{
  step: WorkspaceCleanupStep;
  workspaceId: string;
  polarSubscriptionId: string | undefined;
  error: unknown;
}>;

/** What one workspace deletion removed. */
export type WorkspaceDeletionResult = Readonly<{
  hadSubscription: boolean;
  removedFileCount: number;
}>;

type WorkspaceOptions = Readonly<{
  supabaseAdminClient: AvaSupabaseDBClient;
  workspaceId: string;
}>;

type DeleteWorkspaceOptions = WorkspaceOptions &
  Readonly<{
    revokePolarSubscription: (polarSubscriptionId: string) => Promise<void>;
    onCleanupFailure?: (failure: WorkspaceCleanupFailure) => void;
  }>;

async function _listWorkspaceBucketFiles(
  options: WorkspaceOptions,
): Promise<WorkspaceFileList[]> {
  const paths = await WorkspaceDeletionStorage.listPaths({
    supabaseAdminClient: options.supabaseAdminClient,
    bucket: WORKSPACES_BUCKET,
    prefix: options.workspaceId,
  });
  return paths.length === 0 ? [] : [{ bucket: WORKSPACES_BUCKET, paths }];
}

/**
 * Every data page id in the workspace, read in pages ordered by id so no row
 * past PostgREST's response cap is missed.
 */
async function _listDataPageIds(options: WorkspaceOptions): Promise<string[]> {
  const { supabaseAdminClient, workspaceId } = options;
  const dataPages = await readAllRows((fromRow, toRow) => {
    return supabaseAdminClient
      .from("data_pages")
      .select("id")
      .eq("workspace_id", workspaceId)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  return dataPages.map(prop("id"));
}

function _getDataPageFolders(dataPageIds: readonly string[]) {
  const snapshots = dataPageIds.flatMap((dataPageId) => {
    return DATA_PAGE_SNAPSHOT_BUCKETS.flatMap((bucket) => {
      return DATA_PAGE_SNAPSHOT_FOLDERS.map((folder) => {
        return { bucket, prefix: `${folder}/${dataPageId}` };
      });
    });
  });
  const pictures = dataPageIds.map((dataPageId) => {
    return { bucket: DATA_PAGE_PICTURES_BUCKET, prefix: dataPageId };
  });
  return { snapshots, pictures };
}

async function _listDataPageFiles(
  options: WorkspaceOptions,
): Promise<WorkspaceFileList[]> {
  const dataPageIds = await _listDataPageIds(options);
  const { snapshots, pictures } = _getDataPageFolders(dataPageIds);
  return WorkspaceDeletionStorage.listFolders({
    supabaseAdminClient: options.supabaseAdminClient,
    folders: [...snapshots, ...pictures],
  });
}

type RunCleanupOptions<TResult> = {
  step: WorkspaceCleanupStep;
  deleteOptions: DeleteWorkspaceOptions;
  polarSubscriptionId?: string;
  fallback: TResult;
  run: () => Promise<TResult>;
};

/**
 * Runs one cleanup step. Without `onCleanupFailure` a failure throws. With it,
 * the failure is reported and `fallback` is returned so the deletion goes on.
 */
async function _runCleanup<TResult>(
  options: Readonly<RunCleanupOptions<TResult>>,
): Promise<TResult> {
  try {
    return await options.run();
  } catch (error: unknown) {
    const { onCleanupFailure, workspaceId } = options.deleteOptions;
    if (onCleanupFailure === undefined) {
      throw error;
    }
    onCleanupFailure({
      step: options.step,
      workspaceId,
      polarSubscriptionId: options.polarSubscriptionId,
      error,
    });
    return options.fallback;
  }
}

async function _deleteDataPageSnapshots(
  options: DeleteWorkspaceOptions,
): Promise<number> {
  const { supabaseAdminClient } = options;
  const dataPageIds = await _runCleanup({
    step: "dataPageSnapshots",
    deleteOptions: options,
    fallback: [],
    run: () => {
      return _listDataPageIds(options);
    },
  });
  const { snapshots } = _getDataPageFolders(dataPageIds);
  return _runCleanup({
    step: "dataPageSnapshots",
    deleteOptions: options,
    fallback: 0,
    run: () => {
      return WorkspaceDeletionStorage.removeFolders({
        supabaseAdminClient,
        folders: snapshots,
      });
    },
  });
}

/** Revokes and deletes the workspace's subscription. False when it has none. */
async function _deleteSubscription(
  options: DeleteWorkspaceOptions,
): Promise<boolean> {
  const { supabaseAdminClient, workspaceId, revokePolarSubscription } = options;
  // subscriptions has ON DELETE RESTRICT, so it must go before the workspace
  // row. Polar is revoked first to stop billing.
  const { data: subscription } = await supabaseAdminClient
    .from("subscriptions")
    .select("id, polar_subscription_id")
    .eq("workspace_id", workspaceId)
    .maybeSingle()
    .throwOnError();
  if (subscription === null) {
    return false;
  }
  const polarSubscriptionId = subscription.polar_subscription_id;
  if (polarSubscriptionId !== null) {
    await _runCleanup({
      step: "polarRevoke",
      deleteOptions: options,
      polarSubscriptionId,
      fallback: undefined,
      run: () => {
        return revokePolarSubscription(polarSubscriptionId);
      },
    });
  }
  await supabaseAdminClient
    .from("subscriptions")
    .delete()
    .eq("id", subscription.id)
    .throwOnError();
  return true;
}

async function _deleteWorkspace(
  options: DeleteWorkspaceOptions,
): Promise<WorkspaceDeletionResult> {
  const { supabaseAdminClient, workspaceId } = options;
  const hadSubscription = await _deleteSubscription(options);
  const removedWorkspaceFileCount = await _runCleanup({
    step: "workspaceFiles",
    deleteOptions: options,
    fallback: 0,
    run: async () => {
      const fileLists = await _listWorkspaceBucketFiles(options);
      return WorkspaceDeletionStorage.remove({
        supabaseAdminClient,
        fileLists,
      });
    },
  });
  const removedSnapshotCount = await _deleteDataPageSnapshots(options);
  const { data: dataPageIds } = await supabaseAdminClient
    .rpc("rpc_workspaces__delete_returning_data_page_ids", {
      p_workspace_id: workspaceId,
    })
    .throwOnError();

  // The cascade waits for earlier picture writes. The private bucket's
  // insert guard refuses any later ones once the page is gone.
  let removedPictureCount = 0;
  await _runCleanup({
    step: "dataPagePictures",
    deleteOptions: options,
    fallback: undefined,
    run: () => {
      return WorkspaceDeletionStorage.sweepPictureFolders({
        supabaseAdminClient,
        dataPageIds,
        onBatchRemoved: (count) => {
          removedPictureCount += count;
        },
      });
    },
  });
  return {
    hadSubscription,
    removedFileCount:
      removedWorkspaceFileCount + removedSnapshotCount + removedPictureCount,
  };
}

/**
 * Deletes a workspace the way the product does: its subscription (revoked in
 * Polar first), its files in the `workspaces` bucket, and its data page
 * snapshots. The workspace deletion cascades through its tables and yields
 * the page IDs for the final draft picture sweep.
 *
 * Used by the workspace delete route and by `ava user delete`.
 */
export const WorkspaceDeletion = {
  /** Every stored file the workspace's deletion removes, by bucket. */
  listFiles: async (
    options: WorkspaceOptions,
  ): Promise<WorkspaceFileList[]> => {
    const [workspaceFiles, dataPageFiles] = await Promise.all([
      _listWorkspaceBucketFiles(options),
      _listDataPageFiles(options),
    ]);
    return [...workspaceFiles, ...dataPageFiles];
  },

  /**
   * Deletes the workspace. When `onCleanupFailure` is given, a failed Polar
   * revoke or Storage purge is reported to it and the deletion goes on.
   * Without it, the failure throws. A draft picture failure occurs after the
   * cascade and includes the affected folder prefixes for manual cleanup.
   */
  deleteWorkspace: _deleteWorkspace,
};
