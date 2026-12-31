import { isDefined, promiseMapSequential, prop } from "@avandar/utils";
import { readAllRows } from "$/db/supabase/readAllRows.ts";
import { OLD_SNAPSHOT_FOLDER } from "$/models/DataPage/translateStoredNames/translateStoredNames.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

/** Entries per `storage.list()` page. */
const STORAGE_PAGE_SIZE = 100;

/** The most paths the Storage API removes in one call. */
const STORAGE_REMOVE_LIMIT = 1000;

/** The bucket holding each workspace's files under `<workspaceId>/`. */
const WORKSPACES_BUCKET = "workspaces";

/** The bucket holding unpublished pictures under `<dataPageId>/`. */
const DATA_PAGE_PICTURES_BUCKET = "data-page-pictures";

/**
 * Buckets holding published data page snapshots. A snapshot is named
 * `data-pages/<dataPageId>/...` with no workspace segment, so the
 * `workspaces` bucket sweep never reaches one.
 */
const DATA_PAGE_SNAPSHOT_BUCKETS = ["published", "published-private"] as const;

/** The folders a page's published files can be in, in each of the buckets. */
const DATA_PAGE_SNAPSHOT_FOLDERS = ["data-pages", OLD_SNAPSHOT_FOLDER] as const;

/** Stored files in one bucket. */
export type WorkspaceFileList = Readonly<{
  bucket: string;
  paths: readonly string[];
}>;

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

/**
 * Every file path under `prefix`, descending into folders and paginating each
 * level. `storage.list()` is non-recursive and pages at `limit`.
 */
async function _listFilePaths(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    bucket: string;
    prefix: string;
  }>,
): Promise<string[]> {
  const { supabaseAdminClient, bucket, prefix } = options;
  const entries = [];
  // Sequential because each page depends on the previous offset.
  for (let offset = 0; ; offset += STORAGE_PAGE_SIZE) {
    const { data: page, error } = await supabaseAdminClient.storage
      .from(bucket)
      .list(prefix, { limit: STORAGE_PAGE_SIZE, offset });
    if (error) {
      throw new Error(`Listing ${bucket}/${prefix} failed: ${error.message}`);
    }
    entries.push(...page);
    if (page.length < STORAGE_PAGE_SIZE) {
      break;
    }
  }
  // Supabase returns id === null for folders, a string for files.
  const paths = await Promise.all(
    entries.map((entry) => {
      return entry.id === null
        ? _listFilePaths({
            supabaseAdminClient,
            bucket,
            prefix: `${prefix}/${entry.name}`,
          })
        : Promise.resolve([`${prefix}/${entry.name}`]);
    }),
  );
  return paths.flat();
}

async function _listWorkspaceBucketFiles(
  options: WorkspaceOptions,
): Promise<WorkspaceFileList[]> {
  const paths = await _listFilePaths({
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

async function _listFilesInFolders(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    folders: ReadonlyArray<{ bucket: string; prefix: string }>;
  }>,
): Promise<WorkspaceFileList[]> {
  const { supabaseAdminClient, folders } = options;
  const fileLists = await Promise.all(
    folders.map(async ({ bucket, prefix }) => {
      const paths = await _listFilePaths({
        supabaseAdminClient,
        bucket,
        prefix,
      });
      return { bucket, paths };
    }),
  );
  return fileLists.filter((fileList) => {
    return fileList.paths.length > 0;
  });
}

async function _listDataPageFiles(
  options: WorkspaceOptions,
): Promise<WorkspaceFileList[]> {
  const dataPageIds = await _listDataPageIds(options);
  const { snapshots, pictures } = _getDataPageFolders(dataPageIds);
  return _listFilesInFolders({
    supabaseAdminClient: options.supabaseAdminClient,
    folders: [...snapshots, ...pictures],
  });
}

/**
 * Returns the number of requested paths after all batches succeed. The
 * callback reports only the deletions Storage confirms in each batch.
 */
async function _removeFiles(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    fileLists: readonly WorkspaceFileList[];
    onBatchRemoved?: (count: number) => void;
  }>,
): Promise<number> {
  const { supabaseAdminClient, fileLists, onBatchRemoved } = options;
  // Sequential so a failure stops the removal at a known point.
  for (const { bucket, paths } of fileLists) {
    for (let start = 0; start < paths.length; start += STORAGE_REMOVE_LIMIT) {
      const batch = paths.slice(start, start + STORAGE_REMOVE_LIMIT);
      const { data, error } = await supabaseAdminClient.storage
        .from(bucket)
        .remove(batch);
      if (error) {
        throw new Error(
          `Removing files from ${bucket} failed: ${error.message}`,
        );
      }
      onBatchRemoved?.(data.length);
    }
  }
  return fileLists.reduce((total, fileList) => {
    return total + fileList.paths.length;
  }, 0);
}

async function _removeFilesInFolders(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    folders: ReadonlyArray<{ bucket: string; prefix: string }>;
    onBatchRemoved?: (count: number) => void;
  }>,
): Promise<number> {
  const { supabaseAdminClient, folders, onBatchRemoved } = options;
  const fileLists = await _listFilesInFolders({
    supabaseAdminClient,
    folders,
  });
  return _removeFiles({ supabaseAdminClient, fileLists, onBatchRemoved });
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
      return _removeFilesInFolders({
        supabaseAdminClient,
        folders: snapshots,
      });
    },
  });
}

async function _sweepDataPagePictures(options: {
  supabaseAdminClient: AvaSupabaseDBClient;
  dataPageIds: readonly string[];
  onBatchRemoved: (count: number) => void;
}): Promise<void> {
  const { supabaseAdminClient, dataPageIds, onBatchRemoved } = options;
  const bucket = DATA_PAGE_PICTURES_BUCKET;
  const listings = await Promise.allSettled(
    dataPageIds.map((prefix) => {
      return _listFilePaths({ supabaseAdminClient, bucket, prefix });
    }),
  );
  const results = await promiseMapSequential(
    [...listings.entries()],
    async ([index, listing]) => {
      try {
        if (listing.status === "rejected") {
          throw listing.reason;
        }
        await _removeFiles({
          supabaseAdminClient,
          fileLists: [{ bucket, paths: listing.value }],
          onBatchRemoved,
        });
      } catch (cause: unknown) {
        const message = cause instanceof Error ? cause.message : String(cause);
        return new Error(`Draft picture folder ${dataPageIds[index]}: ${message}`, {
          cause,
        });
      }
      return undefined;
    },
  );
  const failures = results.filter(isDefined);
  if (failures.length > 0) {
    // The database no longer has these IDs. Include every failed prefix so
    // an administrator can finish the sweep.
    throw new AggregateError(
      failures,
      `The workspace was deleted. ${failures.map(prop("message")).join("\n")}`,
    );
  }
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
      return _removeFiles({ supabaseAdminClient, fileLists });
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
      return _sweepDataPagePictures({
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
