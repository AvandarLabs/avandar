import { describe, expect, it } from "vitest";
import { OLD_SNAPSHOT_FOLDER } from "$/models/DataPage/translateStoredNames/translateStoredNames.ts";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";
import type { WorkspaceCleanupFailure } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
const DATA_PAGE_ID = "22222222-2222-4222-8222-222222222222";
const DRAFT_ONLY_PAGE_ID = "33333333-3333-4333-8333-333333333333";
const ANOTHER_DATA_PAGE_ID = "44444444-4444-4444-8444-444444444444";
const PICTURE_BUCKET = "data-page-pictures";
const PICTURE_FAILURES = [
  {
    operation: "listing",
    failure: { failingListBucket: PICTURE_BUCKET },
    message: /^Listing data-page-pictures\/.*storage is down/u,
  },
  {
    operation: "removing",
    failure: { failingRemoveBucket: PICTURE_BUCKET },
    message: /^Removing files from data-page-pictures.*storage is down/u,
  },
] as const;

/** The most rows PostgREST returns for one request, its `max_rows` setting. */
const POSTGREST_MAX_ROWS = 1000;

type FakeStore = {
  subscription: { id: string; polar_subscription_id: string | null } | null;
  dataPageIds: string[];
  filesByBucket: Record<string, string[]>;
  failingListBucket: string | undefined;
  failingRemoveBucket: string | undefined;
  failingRemovePath: string | undefined;
  pathRemovedAfterListing: string | undefined;
  calls: string[];
};

function _createStore(overrides: Partial<FakeStore> = {}): FakeStore {
  return {
    subscription: null,
    dataPageIds: [],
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

function _createFakeStorage(store: FakeStore) {
  return {
    from: (bucket: string) => {
      return {
        list: async (
          prefix: string,
          options: { limit: number; offset: number },
        ) => {
          if (store.failingListBucket === bucket) {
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

function _createFakeClient(store: FakeStore): AvaSupabaseDBClient {
  return createPartialDoubleForTest<AvaSupabaseDBClient>({
    from: _createFakeTables(store),
    storage: _createFakeStorage(store),
  });
}

function _createRevoker(store: FakeStore) {
  return async (polarSubscriptionId: string): Promise<void> => {
    store.calls.push(`revoke:${polarSubscriptionId}`);
  };
}

describe("WorkspaceDeletion.deleteWorkspace", () => {
  it("revokes and deletes the subscription, removes files and snapshots, then deletes the workspace row", async () => {
    const store = _createStore({
      subscription: { id: "subscription-1", polar_subscription_id: "polar-1" },
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`],
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
      },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(store.calls).toEqual([
      "revoke:polar-1",
      "delete:subscriptions",
      "remove:workspaces:1",
      "remove:published:1",
      "delete:workspaces",
    ]);
  });

  it("removes the closed copies in the folder pages were published to before", async () => {
    const store = _createStore({
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        published: [
          `data-pages/${DATA_PAGE_ID}/snapshot.json`,
          `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
        ],
        "published-private": [
          `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
        ],
      },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(store.filesByBucket).toEqual({
      published: [],
      "published-private": [],
    });
  });

  it("counts pictures removed for both published and draft-only pages", async () => {
    const otherPagePicture = "another-page/cover.png";
    const store = _createStore({
      dataPageIds: [DATA_PAGE_ID, DRAFT_ONLY_PAGE_ID],
      filesByBucket: {
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        "data-page-pictures": [
          `${DATA_PAGE_ID}/cover.png`,
          `${DRAFT_ONLY_PAGE_ID}/logo.webp`,
          otherPagePicture,
        ],
      },
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(result.removedFileCount).toBe(3);
    expect(store.filesByBucket).toEqual({
      published: [],
      "data-page-pictures": [otherPagePicture],
    });
  });

  it("excludes a draft picture removed by another cleanup after listing", async () => {
    const unusedPicture = `${DRAFT_ONLY_PAGE_ID}/unused.png`;
    const store = _createStore({
      dataPageIds: [DRAFT_ONLY_PAGE_ID],
      filesByBucket: {
        [PICTURE_BUCKET]: [unusedPicture, `${DRAFT_ONLY_PAGE_ID}/cover.png`],
      },
      pathRemovedAfterListing: unusedPicture,
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(result.removedFileCount).toBe(1);
    expect(store.filesByBucket[PICTURE_BUCKET]).toEqual([]);
  });

  it("removes more than 1,000 files in calls of at most 1,000 paths", async () => {
    const paths = Array.from({ length: 2345 }, (_, index) => {
      return `${WORKSPACE_ID}/datasets/file-${index}.parquet`;
    });
    const store = _createStore({ filesByBucket: { workspaces: paths } });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(
      store.calls.filter((call) => {
        return call.startsWith("remove:");
      }),
    ).toEqual([
      "remove:workspaces:1000",
      "remove:workspaces:1000",
      "remove:workspaces:345",
    ]);
    expect(result.removedFileCount).toBe(2345);
  });

  it("removes the snapshot of a dashboard past PostgREST's 1,000-row cap", async () => {
    const dataPageIds = Array.from(
      { length: POSTGREST_MAX_ROWS + 1 },
      (_, index) => {
        return `data-page-${String(index).padStart(4, "0")}`;
      },
    );
    // The last id in both stored and sorted order, so a single unpaged read
    // never returns it.
    const beyondCapDataPageId = `data-page-${POSTGREST_MAX_ROWS}`;
    const store = _createStore({
      dataPageIds,
      filesByBucket: {
        published: [`data-pages/${beyondCapDataPageId}/snapshot.json`],
      },
    });

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(store.filesByBucket.published).toEqual([]);
    expect(result.removedFileCount).toBe(1);
  });

  it("throws before deleting the workspace row when a file removal fails and no failure handler is given", async () => {
    const store = _createStore({
      filesByBucket: { workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`] },
      failingRemoveBucket: "workspaces",
    });

    await expect(
      WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: _createFakeClient(store),
        workspaceId: WORKSPACE_ID,
        revokePolarSubscription: _createRevoker(store),
      }),
    ).rejects.toThrow("storage is down");
    expect(store.calls).not.toContain("delete:workspaces");
  });

  it("reports a file removal failure to the handler and still deletes the workspace row", async () => {
    const store = _createStore({
      filesByBucket: { workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`] },
      failingRemoveBucket: "workspaces",
    });
    const failures: WorkspaceCleanupFailure[] = [];

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
      onCleanupFailure: (failure) => {
        failures.push(failure);
      },
    });

    expect(
      failures.map((failure) => {
        return failure.step;
      }),
    ).toEqual(["workspaceFiles"]);
    expect(store.calls).toContain("delete:workspaces");
  });

  it.each(PICTURE_FAILURES)(
    "removes and counts both published buckets when $operation draft pictures fails with a failure handler",
    async ({ failure, message }) => {
      const picture = `${DATA_PAGE_ID}/cover.png`;
      const store = _createStore({
        ...failure,
        dataPageIds: [DATA_PAGE_ID, ANOTHER_DATA_PAGE_ID],
        filesByBucket: {
          published: [
            `data-pages/${DATA_PAGE_ID}/snapshot.json`,
            `data-pages/${ANOTHER_DATA_PAGE_ID}/snapshot.json`,
          ],
          "published-private": [
            `${OLD_SNAPSHOT_FOLDER}/${DATA_PAGE_ID}/snapshot.json`,
            `data-pages/${ANOTHER_DATA_PAGE_ID}/snapshot.json`,
          ],
          [PICTURE_BUCKET]: [picture],
        },
      });
      const failures: WorkspaceCleanupFailure[] = [];

      const result = await WorkspaceDeletion.deleteWorkspace({
        supabaseAdminClient: _createFakeClient(store),
        workspaceId: WORKSPACE_ID,
        revokePolarSubscription: _createRevoker(store),
        onCleanupFailure: (cleanupFailure) => {
          failures.push(cleanupFailure);
        },
      });

      expect(store.filesByBucket).toEqual({
        published: [],
        "published-private": [],
        [PICTURE_BUCKET]: [picture],
      });
      expect(result.removedFileCount).toBe(4);
      expect(failures).toMatchObject([
        {
          step: "dataPagePictures",
          workspaceId: WORKSPACE_ID,
          error: { message: expect.stringMatching(message) },
        },
      ]);
      expect(store.calls.at(-1)).toBe("delete:workspaces");
    },
  );

  it("counts the completed picture batch and published files when a later picture batch fails", async () => {
    const removedPictures = Array.from({ length: 1000 }, (_, index) => {
      return `${DATA_PAGE_ID}/picture-${String(index).padStart(4, "0")}.png`;
    });
    const remainingPicture = `${DATA_PAGE_ID}/picture-1000.png`;
    const store = _createStore({
      failingRemovePath: remainingPicture,
      dataPageIds: [DATA_PAGE_ID],
      filesByBucket: {
        published: [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        "published-private": [`data-pages/${DATA_PAGE_ID}/snapshot.json`],
        [PICTURE_BUCKET]: [...removedPictures, remainingPicture],
      },
    });
    const failures: WorkspaceCleanupFailure[] = [];

    const result = await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
      onCleanupFailure: (failure) => {
        failures.push(failure);
      },
    });

    expect(result.removedFileCount).toBe(1002);
    expect(store.filesByBucket).toEqual({
      published: [],
      "published-private": [],
      [PICTURE_BUCKET]: [remainingPicture],
    });
    expect(failures).toMatchObject([{ step: "dataPagePictures" }]);
    expect(store.calls.at(-1)).toBe("delete:workspaces");
  });

  it.each(PICTURE_FAILURES)(
    "preserves the workspace row when $operation draft pictures fails without a failure handler",
    async ({ failure, message }) => {
      const store = _createStore({
        ...failure,
        dataPageIds: [DATA_PAGE_ID],
        filesByBucket: { [PICTURE_BUCKET]: [`${DATA_PAGE_ID}/cover.png`] },
      });

      await expect(
        WorkspaceDeletion.deleteWorkspace({
          supabaseAdminClient: _createFakeClient(store),
          workspaceId: WORKSPACE_ID,
          revokePolarSubscription: _createRevoker(store),
        }),
      ).rejects.toThrow(message);
      expect(store.calls).not.toContain("delete:workspaces");
    },
  );

  it("deletes a native free subscription without calling Polar", async () => {
    const store = _createStore({
      subscription: { id: "subscription-1", polar_subscription_id: null },
    });

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
      revokePolarSubscription: _createRevoker(store),
    });

    expect(store.calls).toEqual(["delete:subscriptions", "delete:workspaces"]);
  });
});

describe("WorkspaceDeletion.listFiles", () => {
  it("lists a draft-only page's pictures for the deletion preview", async () => {
    const path = `${DRAFT_ONLY_PAGE_ID}/cover.png`;
    const store = _createStore({
      dataPageIds: [DRAFT_ONLY_PAGE_ID],
      filesByBucket: { "data-page-pictures": [path] },
    });

    await expect(
      WorkspaceDeletion.listFiles({
        supabaseAdminClient: _createFakeClient(store),
        workspaceId: WORKSPACE_ID,
      }),
    ).resolves.toEqual([{ bucket: "data-page-pictures", paths: [path] }]);
  });

  it("lists every file in a nested folder that spans several pages", async () => {
    const paths = Array.from({ length: 250 }, (_, index) => {
      return `${WORKSPACE_ID}/datasets/nested/file-${index}.parquet`;
    });
    const store = _createStore({ filesByBucket: { workspaces: paths } });

    const fileLists = await WorkspaceDeletion.listFiles({
      supabaseAdminClient: _createFakeClient(store),
      workspaceId: WORKSPACE_ID,
    });

    expect(
      fileLists
        .flatMap((fileList) => {
          return fileList.paths;
        })
        .toSorted(),
    ).toEqual(paths.toSorted());
  });
});
