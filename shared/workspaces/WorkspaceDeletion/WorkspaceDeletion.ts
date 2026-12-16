import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

/** Entries per `storage.list()` page. */
const STORAGE_PAGE_SIZE = 100;

/** The most paths the Storage API removes in one call. */
const STORAGE_REMOVE_LIMIT = 1000;

/**
 * The most rows PostgREST returns for one request, its `max_rows` setting. A
 * longer result is cut short without an error.
 */
const POSTGREST_MAX_ROWS = 1000;

/** The bucket holding each workspace's files under `<workspaceId>/`. */
const WORKSPACES_BUCKET = "workspaces";

/**
 * Buckets holding published dashboard snapshots. A snapshot is named
 * `dashboards/<dashboardId>/...` with no workspace segment, so the
 * `workspaces` bucket sweep never reaches one.
 */
const DASHBOARD_SNAPSHOT_BUCKETS = ["published", "published-private"] as const;

/** Stored files in one bucket. */
export type WorkspaceFileList = Readonly<{
  bucket: string;
  paths: readonly string[];
}>;

/** A workspace deletion step whose failure need not stop the deletion. */
export type WorkspaceCleanupStep =
  | "polarRevoke"
  | "workspaceFiles"
  | "dashboardSnapshots";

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
 * Every dashboard id in the workspace, read in pages ordered by id so no row
 * past PostgREST's response cap is missed.
 */
async function _listDashboardIds(options: WorkspaceOptions): Promise<string[]> {
  const { supabaseAdminClient, workspaceId } = options;
  const dashboardIds = [];
  // Sequential because each page starts where the previous one ended.
  for (let fromRow = 0; ; fromRow += POSTGREST_MAX_ROWS) {
    const { data: page } = await supabaseAdminClient
      .from("dashboards")
      .select("id")
      .eq("workspace_id", workspaceId)
      .order("id")
      .range(fromRow, fromRow + POSTGREST_MAX_ROWS - 1)
      .throwOnError();
    const pageRows = page ?? [];
    dashboardIds.push(
      ...pageRows.map((dashboard) => {
        return dashboard.id;
      }),
    );
    if (pageRows.length < POSTGREST_MAX_ROWS) {
      break;
    }
  }
  return dashboardIds;
}

async function _listSnapshotFiles(
  options: WorkspaceOptions,
): Promise<WorkspaceFileList[]> {
  const { supabaseAdminClient } = options;
  const dashboardIds = await _listDashboardIds(options);
  const fileLists = await Promise.all(
    dashboardIds.flatMap((dashboardId) => {
      return DASHBOARD_SNAPSHOT_BUCKETS.map(async (bucket) => {
        return {
          bucket,
          paths: await _listFilePaths({
            supabaseAdminClient,
            bucket,
            prefix: `dashboards/${dashboardId}`,
          }),
        };
      });
    }),
  );
  return fileLists.filter((fileList) => {
    return fileList.paths.length > 0;
  });
}

/** Removes the files, at most 1,000 per call, and returns how many. */
async function _removeFiles(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    fileLists: readonly WorkspaceFileList[];
  }>,
): Promise<number> {
  const { supabaseAdminClient, fileLists } = options;
  // Sequential so a failure stops the removal at a known point.
  for (const { bucket, paths } of fileLists) {
    for (let start = 0; start < paths.length; start += STORAGE_REMOVE_LIMIT) {
      const { error } = await supabaseAdminClient.storage
        .from(bucket)
        .remove(paths.slice(start, start + STORAGE_REMOVE_LIMIT));
      if (error) {
        throw new Error(
          `Removing files from ${bucket} failed: ${error.message}`,
        );
      }
    }
  }
  return fileLists.reduce((total, fileList) => {
    return total + fileList.paths.length;
  }, 0);
}

/**
 * Runs one cleanup step. Without `onCleanupFailure` a failure throws. With it,
 * the failure is reported and `fallback` is returned so the deletion goes on.
 */
async function _runCleanup<TResult>(
  options: Readonly<{
    step: WorkspaceCleanupStep;
    deleteOptions: DeleteWorkspaceOptions;
    polarSubscriptionId?: string;
    fallback: TResult;
    run: () => Promise<TResult>;
  }>,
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
  // Snapshots go before the workspace row: the cascade drops the dashboards
  // that map snapshot paths to this workspace.
  const removedSnapshotCount = await _runCleanup({
    step: "dashboardSnapshots",
    deleteOptions: options,
    fallback: 0,
    run: async () => {
      const fileLists = await _listSnapshotFiles(options);
      return _removeFiles({ supabaseAdminClient, fileLists });
    },
  });
  // ON DELETE CASCADE removes every workspace-scoped row.
  await supabaseAdminClient
    .from("workspaces")
    .delete()
    .eq("id", workspaceId)
    .throwOnError();
  return {
    hadSubscription,
    removedFileCount: removedWorkspaceFileCount + removedSnapshotCount,
  };
}

/**
 * Deletes a workspace the way the product does: its subscription (revoked in
 * Polar first), its files in the `workspaces` bucket, its dashboard snapshots,
 * and then the row, which cascades to every workspace-scoped table.
 *
 * Used by the workspace delete route and by `ava user delete`.
 */
export const WorkspaceDeletion = {
  /** Every stored file the workspace's deletion removes, by bucket. */
  listFiles: async (
    options: WorkspaceOptions,
  ): Promise<WorkspaceFileList[]> => {
    const [workspaceFiles, snapshotFiles] = await Promise.all([
      _listWorkspaceBucketFiles(options),
      _listSnapshotFiles(options),
    ]);
    return [...workspaceFiles, ...snapshotFiles];
  },

  /**
   * Deletes the workspace. When `onCleanupFailure` is given, a failed Polar
   * revoke or Storage purge is reported to it and the deletion goes on. When
   * it is omitted, the first such failure throws before the workspace row is
   * deleted.
   */
  deleteWorkspace: _deleteWorkspace,
};
