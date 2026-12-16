import { describe, expect, it } from "vitest";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";
import type { WorkspaceCleanupFailure } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
const DASHBOARD_ID = "22222222-2222-4222-8222-222222222222";

type FakeStore = {
  subscription: { id: string; polar_subscription_id: string | null } | null;
  dashboardIds: string[];
  filesByBucket: Record<string, string[]>;
  failingRemoveBucket: string | undefined;
  calls: string[];
};

function _createStore(overrides: Partial<FakeStore> = {}): FakeStore {
  return {
    subscription: null,
    dashboardIds: [],
    filesByBucket: {},
    failingRemoveBucket: undefined,
    calls: [],
    ...overrides,
  };
}

/** The direct children of `prefix` among flat paths, as `list()` returns. */
function _listChildren(paths: readonly string[], prefix: string) {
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
          const children = _listChildren(
            store.filesByBucket[bucket] ?? [],
            prefix,
          );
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
          if (store.failingRemoveBucket === bucket) {
            return { data: null, error: { message: "storage is down" } };
          }
          const removedPaths = new Set(paths);
          store.filesByBucket[bucket] = (
            store.filesByBucket[bucket] ?? []
          ).filter((path) => {
            return !removedPaths.has(path);
          });
          return { data: [], error: null };
        },
      };
    },
  };
}

function _createFakeTables(store: FakeStore) {
  return (table: string) => {
    return {
      select: () => {
        return {
          eq: () => {
            return {
              maybeSingle: () => {
                return {
                  throwOnError: async () => {
                    return { data: store.subscription };
                  },
                };
              },
              throwOnError: async () => {
                return {
                  data: store.dashboardIds.map((id) => {
                    return { id };
                  }),
                };
              },
            };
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
  // A fake of only the calls WorkspaceDeletion makes. SupabaseClient is far
  // too large to implement in a test, so this one cast is unavoidable.
  return {
    from: _createFakeTables(store),
    storage: _createFakeStorage(store),
  } as unknown as AvaSupabaseDBClient;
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
      dashboardIds: [DASHBOARD_ID],
      filesByBucket: {
        workspaces: [`${WORKSPACE_ID}/datasets/a.parquet`],
        published: [`dashboards/${DASHBOARD_ID}/snapshot.json`],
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
