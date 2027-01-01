import { isDefined, promiseMapSequential, prop } from "@avandar/utils";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

/** Entries per `storage.list()` page. */
const STORAGE_PAGE_SIZE = 100;

/** The most paths the Storage API removes in one call. */
const STORAGE_REMOVE_LIMIT = 1000;

/** The bucket holding unpublished pictures under `<dataPageId>/`. */
export const DATA_PAGE_PICTURES_BUCKET = "data-page-pictures";

/** Stored files in one bucket. */
export type WorkspaceFileList = {
  bucket: string;
  paths: string[];
};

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

/**
 * Returns the number of requested paths after all batches succeed. The
 * callback reports only the deletions Storage confirms in each batch.
 */
async function _removeFiles(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    fileLists: ReadonlyArray<
      Readonly<{ bucket: string; paths: readonly string[] }>
    >;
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
        return new Error(
          `Draft picture folder ${dataPageIds[index]}: ${message}`,
          { cause },
        );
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

/** Lists and clears Storage folders for WorkspaceDeletion. */
export const WorkspaceDeletionStorage = {
  /** Lists every file beneath one Storage prefix, including subfolders. */
  listPaths: _listFilePaths,
  /** Lists existing files under a set of bucket and prefix pairs. */
  listFolders: _listFilesInFolders,
  /** Removes listed files in batches and reports confirmed removals. */
  remove: _removeFiles,
  /** Lists and removes the files beneath the given Storage prefixes. */
  removeFolders: _removeFilesInFolders,
  /** Clears drafted pictures for deleted pages and reports failed prefixes. */
  sweepPictureFolders: _sweepDataPagePictures,
};
