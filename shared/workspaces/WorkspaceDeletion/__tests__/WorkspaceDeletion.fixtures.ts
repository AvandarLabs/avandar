/** In-memory database and storage for workspace deletion tests. */
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

/** Workspace whose contents the tests list or delete. */
export const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";

/** Page with private draft pictures and no publication. */
export const DRAFT_ONLY_PAGE_ID = "33333333-3333-4333-8333-333333333333";

/** A stored data page in the workspace under test. */
export const DATA_PAGE_ID = "22222222-2222-4222-8222-222222222222";

/** A second page in the workspace under test. */
export const ANOTHER_DATA_PAGE_ID = "44444444-4444-4444-8444-444444444444";

/** Bucket containing private draft pictures. */
export const PICTURE_BUCKET = "data-page-pictures";

/** The most rows PostgREST returns for one request, its `max_rows` setting. */
export const POSTGREST_MAX_ROWS = 1000;

type FakeStore = {
  subscription: { id: string; polar_subscription_id: string | null } | null;
  dataPageIds: string[];
  picturesAddedAtCascade: string[];
  workspaceDeleteFailure: Error | undefined;
  failingListPrefix: string | undefined;
  filesByBucket: Record<string, string[]>;
  failingListBucket: string | undefined;
  failingRemoveBucket: string | undefined;
  failingRemovePath: string | undefined;
  pathRemovedAfterListing: string | undefined;
  calls: string[];
};

type FakeStorageRemoveResult =
  | { data: Array<{ name: string; id: string }>; error: null }
  | { data: null; error: { message: string } };

/** Creates the records and files a workspace cleanup can read. */
export function createStore(overrides: Partial<FakeStore> = {}): FakeStore {
  return {
    subscription: null,
    dataPageIds: [],
    picturesAddedAtCascade: [],
    workspaceDeleteFailure: undefined,
    failingListPrefix: undefined,
    filesByBucket: {},
    failingListBucket: undefined,
    failingRemoveBucket: undefined,
    failingRemovePath: undefined,
    pathRemovedAfterListing: undefined,
    calls: [],
    ...overrides,
  };
}

/** The direct children of `prefix` among flat paths, as `list()` returns. */
function _listChildren({
  paths,
  prefix,
}: Readonly<{
  paths: readonly string[];
  prefix: string;
}>) {
  const isFileByName = new Map<string, boolean>();
  paths
    .filter((path) => {
      return path.startsWith(`${prefix}/`);
    })
    .forEach((path) => {
      const [name = "", ...deeperSegments] = path
        .slice(prefix.length + 1)
        .split("/");
      isFileByName.set(name, deeperSegments.length === 0);
    });
  return [...isFileByName.entries()]
    .toSorted(([leftName], [rightName]) => {
      return leftName.localeCompare(rightName);
    })
    .map(([name, isFile]) => {
      return { name, id: isFile ? `file-${name}` : null };
    });
}

function _removeStoragePaths(
  options: Readonly<{ store: FakeStore; bucket: string; paths: string[] }>,
): FakeStorageRemoveResult {
  const { store, bucket, paths } = options;
  store.calls.push(`remove:${bucket}:${paths.length}`);
  if (
    store.failingRemoveBucket === bucket ||
    (store.failingRemovePath !== undefined &&
      paths.includes(store.failingRemovePath))
  ) {
    return { data: null, error: { message: "storage is down" } };
  }
  const files = new Set(store.filesByBucket[bucket]);
  if (store.pathRemovedAfterListing !== undefined) {
    files.delete(store.pathRemovedAfterListing);
  }
  const data = paths.flatMap((name) => {
    return files.delete(name) ? [{ name, id: `file-${name}` }] : [];
  });
  store.filesByBucket[bucket] = [...files];
  return { data, error: null };
}

function _createFakeStorage(store: FakeStore) {
  return {
    from: (bucket: string) => {
      return {
        list: async (
          prefix: string,
          options: { limit: number; offset: number },
        ) => {
          if (bucket === "data-page-pictures") {
            store.calls.push(`list:${bucket}:${prefix}`);
          }
          if (
            store.failingListBucket === bucket ||
            store.failingListPrefix === prefix
          ) {
            return { data: null, error: { message: "storage is down" } };
          }
          const children = _listChildren({
            paths: store.filesByBucket[bucket] ?? [],
            prefix,
          });
          return {
            data: children.slice(
              options.offset,
              options.offset + options.limit,
            ),
            error: null,
          };
        },
        remove: async (paths: string[]) => {
          return _removeStoragePaths({ store, bucket, paths });
        },
      };
    },
  };
}

/**
 * Data page rows `fromRow` to `toRow` inclusive, cut short at PostgREST's
 * 1,000-row cap without an error, as a real response is.
 */
function _readDataPageRows({
  dataPageIds,
  fromRow,
  toRow,
}: Readonly<{
  dataPageIds: readonly string[];
  fromRow: number;
  toRow: number;
}>) {
  const endRow = Math.min(toRow + 1, fromRow + POSTGREST_MAX_ROWS);
  return {
    data: dataPageIds.slice(fromRow, endRow).map((id) => {
      return { id };
    }),
  };
}

function _createFakeFilteredQuery(store: FakeStore) {
  return {
    maybeSingle: () => {
      return {
        throwOnError: async () => {
          return { data: store.subscription };
        },
      };
    },
    order: () => {
      const sortedIds = store.dataPageIds.toSorted();
      return {
        range: (fromRow: number, toRow: number) => {
          return {
            throwOnError: async () => {
              return _readDataPageRows({
                dataPageIds: sortedIds,
                fromRow,
                toRow,
              });
            },
          };
        },
      };
    },
    throwOnError: async () => {
      return _readDataPageRows({
        dataPageIds: store.dataPageIds,
        fromRow: 0,
        toRow: Number.POSITIVE_INFINITY,
      });
    },
  };
}

function _createFakeTables(store: FakeStore) {
  return (table: string) => {
    return {
      select: () => {
        return {
          eq: () => {
            return _createFakeFilteredQuery(store);
          },
        };
      },
      delete: () => {
        return {
          eq: () => {
            return {
              throwOnError: async () => {
                store.calls.push(`delete:${table}`);
                return { data: null };
              },
            };
          },
        };
      },
    };
  };
}

function _createFakeWorkspaceRpc(store: FakeStore) {
  return (name: string, args: { p_workspace_id: string }) => {
    return {
      throwOnError: async () => {
        if (
          name !== "rpc_workspaces__delete_returning_data_page_ids" ||
          args.p_workspace_id !== WORKSPACE_ID
        ) {
          throw new Error("Unexpected workspace RPC");
        }
        if (store.workspaceDeleteFailure) {
          throw store.workspaceDeleteFailure;
        }
        store.calls.push("delete:workspaces");
        const data = store.dataPageIds.splice(0);
        if (store.picturesAddedAtCascade.length > 0) {
          const pictures = store.filesByBucket["data-page-pictures"] ?? [];
          pictures.push(...store.picturesAddedAtCascade);
          store.filesByBucket["data-page-pictures"] = pictures;
          data.push(
            ...new Set(
              store.picturesAddedAtCascade.map((path) => {
                return path.split("/")[0]!;
              }),
            ),
          );
        }
        return { data: [...new Set(data)] };
      },
    };
  };
}

/** Connects workspace cleanup to the fixture's records and files. */
export function createFakeClient(store: FakeStore): AvaSupabaseDBClient {
  return createPartialDoubleForTest<AvaSupabaseDBClient>({
    from: _createFakeTables(store),
    rpc: _createFakeWorkspaceRpc(store),
    storage: _createFakeStorage(store),
  });
}

/** Records subscription revoke calls with other cleanup operations. */
export function createRevoker(
  store: FakeStore,
): (polarSubscriptionId: string) => Promise<void> {
  return async (polarSubscriptionId: string): Promise<void> => {
    store.calls.push(`revoke:${polarSubscriptionId}`);
  };
}
