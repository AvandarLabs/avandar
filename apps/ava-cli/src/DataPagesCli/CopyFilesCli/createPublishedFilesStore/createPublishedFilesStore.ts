import { createHash, randomUUID } from "node:crypto";
import {
  limitParallel,
  MAX_PARALLEL_CALLS,
} from "@ava-cli/DataPagesCli/CopyFilesCli/limitParallel/limitParallel";
import { prop } from "@avandar/utils";
import { createClient } from "@supabase/supabase-js";
import { readAllRows } from "$/db/supabase/readAllRows";
import type {
  FilesFolder,
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import type { SupabaseClient } from "@supabase/supabase-js";

type PageTable = "dashboards" | "data_pages";
type Bucket = "published" | "published-private";

/** The columns this command reads, which have one name before and after. */
type PageRow = Readonly<{
  id: string;
  visibility: "draft" | "workspace" | "public";
  snapshot_revision: string | null;
  snapshot_transition_kind: string | null;
  config: unknown;
}>;

/** Entries per `storage.list()` page. */
const LIST_PAGE_SIZE = 1000;
/** The most paths the Storage API removes in one call. */
const REMOVE_LIMIT = 1000;
/** PostgREST's answer for a table it does not know. */
const UNKNOWN_TABLE_CODE = "PGRST205";
/**
 * Storage's answer for a file that the rules keep from the caller, the same as
 * for a file that is not there. Its HTTP status is shared with a wrong key, so
 * only this code tells a refusal apart.
 */
const REFUSED_FILE_CODE = "NoSuchKey";
const COLUMNS =
  "id, visibility, snapshot_revision, snapshot_transition_kind, config";

/** A failed call, as a line that names what was tried and why it failed. */
function _describeFailure(
  options: Readonly<{ action: string; error: unknown }>,
): string {
  const { action, error } = options;
  const reason = error instanceof Error ? error.message : String(error);
  return `Could not ${action}: ${reason}`;
}

/** Whether Storage turned a request down because of its access rules. */
function _isRefusal(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === REFUSED_FILE_CODE
  );
}

async function _findPageTable(adminClient: SupabaseClient): Promise<PageTable> {
  // Not a `head` request: its answer for an unknown table has no body, and
  // the client reads that as an empty table.
  const { error } = await adminClient.from("data_pages").select("id").limit(1);
  if (!error) {
    return "data_pages";
  }
  if (error.code !== UNKNOWN_TABLE_CODE) {
    // A plain object, which would print as nothing a person can read
    throw new Error(`Could not read the published pages: ${error.message}`);
  }
  return "dashboards";
}

type ListFolderOptions = Readonly<{
  adminClient: SupabaseClient;
  runList: ReturnType<typeof limitParallel>;
  bucket: Bucket;
  folderPath: string;
  offset?: number;
}>;

async function _listFolder(options: ListFolderOptions): Promise<StoredFile[]> {
  const { adminClient, bucket, folderPath, offset = 0, runList } = options;
  const { data, error } = await runList(() => {
    return adminClient.storage.from(bucket).list(folderPath, {
      limit: LIST_PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
  });
  if (error) {
    throw new Error(
      _describeFailure({ action: `list ${bucket}/${folderPath}/`, error }),
      { cause: error },
    );
  }
  const files = await Promise.all(
    data.map(async (entry): Promise<StoredFile[]> => {
      const path = `${folderPath}/${entry.name}`;
      // A folder has no id
      return entry.id === null
        ? await _listFolder({ adminClient, runList, bucket, folderPath: path })
        : [
            {
              path,
              size: Number(entry.metadata?.["size"] ?? -1),
              eTag: String(entry.metadata?.["eTag"] ?? path),
            },
          ];
    }),
  );
  if (data.length < LIST_PAGE_SIZE) {
    return files.flat();
  }
  const laterFiles = await _listFolder({
    ...options,
    offset: offset + LIST_PAGE_SIZE,
  });
  return [...files.flat(), ...laterFiles];
}

async function _queryRows(
  options: Readonly<{ adminClient: SupabaseClient; table: PageTable }>,
): Promise<Readonly<{ count: number | null; rows: PageRow[] }>> {
  const { adminClient, table } = options;
  const { count } = await adminClient
    .from(table)
    .select("id", { count: "exact", head: true })
    .throwOnError();
  const rows = await readAllRows<PageRow>((fromRow, toRow) => {
    return adminClient
      .from(table)
      .select(COLUMNS)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  return { count, rows };
}

/**
 * Reads every row, and makes sure of it. A page that is left out would look
 * unpublished, and its files would be deleted.
 */
async function _readRows(
  options: Readonly<{ adminClient: SupabaseClient; table: PageTable }>,
): Promise<PageRow[]> {
  const { count, rows } = await _queryRows(options).catch((error: unknown) => {
    throw new Error(
      _describeFailure({ action: "read the published pages", error }),
      { cause: error },
    );
  });
  const numRead = new Set(rows.map(prop("id"))).size;
  if (numRead !== count) {
    throw new Error(
      `Could not read every published page: read ${numRead} of ${count}. ` +
        "Check that the Data API setting Max rows is at least 1000. If it " +
        "is, a page was added or deleted during the read.",
    );
  }
  return rows;
}

async function _readPages(adminClient: SupabaseClient) {
  const table = await _findPageTable(adminClient);
  const rows = await _readRows({ adminClient, table });
  return {
    openFolder: (table === "data_pages"
      ? "data-pages"
      : "dashboards") as FilesFolder,
    busyPageIds: new Set(
      rows
        .filter((row) => {
          return row.snapshot_transition_kind !== null;
        })
        .map(prop("id")),
    ),
    pages: rows.flatMap((row): PublishedPage[] => {
      return row.visibility === "draft" || row.snapshot_revision === null
        ? []
        : [
            {
              id: row.id,
              visibility: row.visibility,
              snapshotRevision: row.snapshot_revision,
              config: row.config,
            },
          ];
    }),
  };
}

async function _deleteFiles(
  options: Readonly<{
    adminClient: SupabaseClient;
    bucket: Bucket;
    paths: readonly string[];
  }>,
): Promise<Readonly<{ removedPaths: readonly string[]; failure?: string }>> {
  const { adminClient, bucket, paths } = options;
  const removedPaths: string[] = [];
  for (let start = 0; start < paths.length; start += REMOVE_LIMIT) {
    const group = paths.slice(start, start + REMOVE_LIMIT);
    const { data, error } = await adminClient.storage
      .from(bucket)
      .remove(group);
    if (error) {
      return {
        removedPaths,
        failure: _describeFailure({
          action:
            `delete ${group.length} files from ${bucket}, starting at ` +
            `${group[0]}`,
          error,
        }),
      };
    }
    removedPaths.push(...data.map(prop("name")));
  }
  return { removedPaths };
}

async function _readHash(
  options: Readonly<{
    adminClient: SupabaseClient;
    bucket: Bucket;
    folder: FilesFolder;
    path: string;
  }>,
): Promise<string> {
  const { adminClient, bucket, folder, path } = options;
  try {
    // Past any cache: a replaced file must not look like the one before
    const { data, error } = await adminClient.storage
      .from(bucket)
      .download(`${folder}/${path}`, { cacheNonce: randomUUID() });
    if (error) {
      throw error;
    }
    const content = Buffer.from(await data.arrayBuffer());
    return createHash("sha256").update(content).digest("hex");
  } catch (error: unknown) {
    throw new Error(
      _describeFailure({
        action: `download ${bucket}/${folder}/${path} to compare it`,
        error,
      }),
      { cause: error },
    );
  }
}

async function _canVisitorOpen(
  options: Readonly<{
    visitorClient: SupabaseClient;
    bucket: Bucket;
    folder: FilesFolder;
    path: string;
  }>,
): Promise<boolean> {
  const { bucket, folder, path, visitorClient } = options;
  try {
    // Past any cache: a CDN keeps answers given under earlier rules
    const { error } = await visitorClient.storage
      .from(bucket)
      .download(`${folder}/${path}`, { cacheNonce: randomUUID() });
    if (error) {
      throw error;
    }
    return true;
  } catch (error: unknown) {
    // Anything but a refusal says nothing about the rules
    if (_isRefusal(error)) {
      return false;
    }
    throw new Error(
      _describeFailure({
        action: `check ${bucket}/${folder}/${path} as a visitor`,
        error,
      }),
      { cause: error },
    );
  }
}

async function _copyFile(
  options: Readonly<{
    adminClient: SupabaseClient;
    bucket: Bucket;
    from: string;
    to: string;
  }>,
): Promise<void> {
  const { adminClient, bucket, from, to } = options;
  const { error } = await adminClient.storage.from(bucket).copy(from, to);
  if (error) {
    throw new Error(
      _describeFailure({
        action: `copy ${bucket}/${from} to ${bucket}/${to}`,
        error,
      }),
      { cause: error },
    );
  }
}

/**
 * Connects the copy command to one Supabase project.
 *
 * @param options.adminKey Reads and changes files whatever the rules say.
 * @param options.visitorKey The public key, to open files as a visitor.
 */
export function createPublishedFilesStore(
  options: Readonly<{ apiUrl: string; adminKey: string; visitorKey: string }>,
): PublishedFilesStore {
  const auth = { persistSession: false, autoRefreshToken: false };
  // Without types: the table has one name before the change, another after it.
  const adminClient = createClient(options.apiUrl, options.adminKey, { auth });
  const visitorClient = createClient(options.apiUrl, options.visitorKey, {
    auth,
    global: {
      // One byte proves that a visitor may open the file. Not more: the local
      // Storage API never finishes an answer that is shorter than the range.
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("Range", "bytes=0-0");
        return fetch(input, { ...init, headers });
      },
    },
  });
  const runList = limitParallel(MAX_PARALLEL_CALLS);

  return {
    readPages: () => {
      return _readPages(adminClient);
    },
    listFiles: async ({ bucket, folder }) => {
      const files = await _listFolder({
        adminClient,
        runList,
        bucket,
        folderPath: folder,
      });
      return files.map((file) => {
        return { ...file, path: file.path.slice(folder.length + 1) };
      });
    },
    copyFile: (params) => {
      return _copyFile({ adminClient, ...params });
    },
    deleteFiles: (params) => {
      return _deleteFiles({ adminClient, ...params });
    },
    readHash: (location) => {
      return _readHash({ adminClient, ...location });
    },
    canVisitorOpen: (location) => {
      return _canVisitorOpen({ visitorClient, ...location });
    },
  };
}
