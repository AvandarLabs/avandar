import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { readAllRows } from "$/db/supabase/readAllRows";
import type {
  PublishedPage,
  StoredFile,
} from "@ava-cli/DataPagesCli/CopyFilesCli/PublishedPageFiles/PublishedPageFiles";
import type { PublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";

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
const COLUMNS =
  "id, visibility, snapshot_revision, snapshot_transition_kind, config";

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

  async function _findPageTable(): Promise<PageTable> {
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

  async function _listFolder(
    bucket: Bucket,
    folderPath: string,
    offset = 0,
  ): Promise<StoredFile[]> {
    const { data, error } = await adminClient.storage
      .from(bucket)
      .list(folderPath, {
        limit: LIST_PAGE_SIZE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
    if (error) {
      throw error;
    }
    const files = await Promise.all(
      data.map(async (entry): Promise<StoredFile[]> => {
        const path = `${folderPath}/${entry.name}`;
        // A folder has no id
        return entry.id === null
          ? await _listFolder(bucket, path)
          : [
              {
                path,
                size: Number(entry.metadata?.["size"] ?? -1),
                eTag: String(entry.metadata?.["eTag"] ?? path),
              },
            ];
      }),
    );
    const laterFiles =
      data.length < LIST_PAGE_SIZE
        ? []
        : await _listFolder(bucket, folderPath, offset + LIST_PAGE_SIZE);
    return [...files.flat(), ...laterFiles];
  }

  return {
    readPages: async () => {
      const table = await _findPageTable();
      const rows = await readAllRows<PageRow>((fromRow, toRow) => {
        return adminClient
          .from(table)
          .select(COLUMNS)
          .order("id")
          .range(fromRow, toRow)
          .throwOnError();
      });
      return {
        openFolder: table === "data_pages" ? "data-pages" : "dashboards",
        busyPageIds: new Set(
          rows
            .filter((row) => {
              return row.snapshot_transition_kind !== null;
            })
            .map((row) => {
              return row.id;
            }),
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
    },

    listFiles: async ({ bucket, folder }) => {
      const files = await _listFolder(bucket, folder);
      return files.map((file) => {
        return { ...file, path: file.path.slice(folder.length + 1) };
      });
    },

    copyFile: async ({ bucket, from, to }) => {
      const { error } = await adminClient.storage.from(bucket).copy(from, to);
      if (error) {
        throw error;
      }
    },

    deleteFiles: async ({ bucket, paths }) => {
      for (let start = 0; start < paths.length; start += REMOVE_LIMIT) {
        const { error } = await adminClient.storage
          .from(bucket)
          .remove(paths.slice(start, start + REMOVE_LIMIT));
        if (error) {
          throw error;
        }
      }
    },

    readHash: async ({ bucket, folder, path }) => {
      const { data, error } = await adminClient.storage
        .from(bucket)
        .download(`${folder}/${path}`);
      if (error) {
        throw error;
      }
      const content = Buffer.from(await data.arrayBuffer());
      return createHash("sha256").update(content).digest("hex");
    },

    canVisitorOpen: async ({ bucket, folder, path }) => {
      const { data } = await visitorClient.storage
        .from(bucket)
        .download(`${folder}/${path}`);
      return data !== null && data.size > 0;
    },
  };
}
