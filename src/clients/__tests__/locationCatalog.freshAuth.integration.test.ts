/**
 * Integration tests verifying that fresh location snapshots (`staleTime: 6m`)
 * never bypass live membership, per-relation, dataset-workspace, or session
 * authorization when `WorkspaceClient`, `DatasetClient`, or `AuthClient`
 * updates without explicitly invoking `LocationReadScope`.
 */

import { where } from "@avandar/utils";
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  CATALOG_USER_A,
  CATALOG_WORKSPACE_1,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { createAsyncPagedFoundClient } from "@/clients/__tests__/locationCatalog.transport.fixtures";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getNullableDatasetByIdQueryKey } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

const FOREIGN_WORKSPACE_ID =
  "99999999-9999-4999-8999-999999999999" as Workspace.Id;
const ROW_1 = makeCatalogDbRow({
  id: "c2700011-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});

const {
  getCurrentSessionMock,
  fetchWorkspacesMock,
  fetchWorkspaceDatasetsMock,
  fetchDatasetByIdMock,
} = vi.hoisted(() => {
  return {
    getCurrentSessionMock: vi.fn(),
    fetchWorkspacesMock: vi.fn(),
    fetchWorkspaceDatasetsMock: vi.fn(),
    fetchDatasetByIdMock: vi.fn(),
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return {
    waitForPlatform: vi.fn(async () => {
      return "web";
    }),
  };
});

vi.mock("@/config/AvaQueryClient", async () => {
  const { QueryClient: TanstackQueryClient } =
    await import("@tanstack/react-query");
  return {
    AvaQueryClient: new TanstackQueryClient({
      defaultOptions: {
        queries: {
          staleTime: 6 * 60 * 1000,
          gcTime: 5 * 60 * 1000,
          networkMode: "offlineFirst",
          retry: false,
        },
      },
    }),
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getCurrentSessionMock } };
});

vi.mock("@/clients/WorkspaceClient", () => {
  const queryKey = ["WorkspaceClient", "getWorkspacesOfCurrentUser"];
  return {
    WorkspaceClient: {
      QueryKeys: {
        getWorkspacesOfCurrentUser: () => {
          return queryKey;
        },
      },
      withCache: (queryClient: QueryClient) => {
        return {
          withFetchQuery: () => {
            return {
              getWorkspacesOfCurrentUser: async () => {
                return await queryClient.fetchQuery({
                  queryKey,
                  queryFn: fetchWorkspacesMock,
                });
              },
            };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      getById: (params: Readonly<{ id: Dataset.Id }>) => {
        return fetchDatasetByIdMock(params);
      },
      QueryKeys: {
        getById: (params: Readonly<{ id: Dataset.Id }>) => {
          return ["DatasetClient", "getById", params];
        },
        getAll: (params: unknown) => {
          return ["DatasetClient", "getAll", params];
        },
      },
      withCache: (queryClient: QueryClient) => {
        return {
          withFetchQuery: () => {
            return {
              getById: async (params: Readonly<{ id: Dataset.Id }>) => {
                return await queryClient.fetchQuery({
                  queryKey: ["DatasetClient", "getById", params],
                  queryFn: () => {
                    return fetchDatasetByIdMock(params);
                  },
                });
              },
              getAll: async (params: unknown) => {
                return await queryClient.fetchQuery({
                  queryKey: ["DatasetClient", "getAll", params],
                  queryFn: () => {
                    return fetchWorkspaceDatasetsMock(params);
                  },
                });
              },
            };
          },
        };
      },
    },
  };
});

let bindingCalls = 0;
let foundHarness: ReturnType<typeof createAsyncPagedFoundClient>;

async function _warmBothSnapshots(): Promise<void> {
  const binding = await AvaQueryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
  );
  const found = await AvaQueryClient.fetchQuery(
    CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
  );
  expect(binding).toEqual(makeCatalogBinding());
  expect(found).toEqual(parseDbRows([ROW_1]));
}

function _expectLocationCachesCleared(): void {
  expect(
    AvaQueryClient.getQueryData(
      DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
    ),
  ).toBeUndefined();
  expect(
    AvaQueryClient.getQueryData(
      GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
    ),
  ).toBeUndefined();
}

beforeEach(() => {
  bindingCalls = 0;
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  QueryableRelationColumns.clear();

  foundHarness = createAsyncPagedFoundClient({
    getPlatform: () => {
      return "web";
    },
    getOnline: () => {
      return true;
    },
    onPage: (lastId) => {
      return lastId === undefined ? [ROW_1] : [];
    },
  });

  getCurrentSessionMock.mockResolvedValue({ user: { id: CATALOG_USER_A } });
  fetchWorkspacesMock.mockResolvedValue([{ id: CATALOG_WORKSPACE_1 }]);
  fetchWorkspaceDatasetsMock.mockResolvedValue([
    { id: CATALOG_DATASET_1, workspaceId: CATALOG_WORKSPACE_1 },
  ]);
  fetchDatasetByIdMock.mockResolvedValue({
    id: CATALOG_DATASET_1,
    workspaceId: CATALOG_WORKSPACE_1,
  });

  LocationReadScope.setDependenciesForTest({
    queryClient: AvaQueryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  // Intentionally install zero auth overrides so production authorization runs.
  CatalogReads.setDependenciesForTest({
    queryClient: AvaQueryClient,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getGeocodingBindingByDatasetId: async () => {
      bindingCalls += 1;
      return makeCatalogBinding();
    },
    getFoundLocationsByDatasetId: async ({ datasetId }) => {
      return await foundHarness.client.getAllByDatasetId({ datasetId });
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  AvaQueryClient.clear();
  vi.clearAllMocks();
});

describe("locationCatalog fresh-hit authorization (staleTime 6m, production auth path)", () => {
  it("reuses fresh verified snapshots without re-hitting location transports while auth stays valid", async () => {
    await _warmBothSnapshots();
    expect(bindingCalls).toBe(1);
    expect(foundHarness.webQueries.length).toBe(1);

    const repeatedBinding = await AvaQueryClient.fetchQuery(
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const repeatedFound = await AvaQueryClient.fetchQuery(
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    expect(repeatedBinding).toEqual(makeCatalogBinding());
    expect(repeatedFound).toEqual(parseDbRows([ROW_1]));
    expect(bindingCalls).toBe(1);
    expect(foundHarness.webQueries.length).toBe(1);
  });

  it.each(["component", "runner"] as const)(
    "rejects and clears warm snapshots when WorkspaceClient refetches empty membership (%s)",
    async (mode) => {
      await _warmBothSnapshots();
      AvaQueryClient.setQueryData(
        WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
        [],
      );

      if (mode === "component") {
        await expect(
          AvaQueryClient.fetchQuery(
            CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
          ),
        ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
        _expectLocationCachesCleared();

        // Re-warm and verify found query also denies on fresh membership cache.
        AvaQueryClient.setQueryData(
          WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
          [{ id: CATALOG_WORKSPACE_1 }],
        );
        await _warmBothSnapshots();
        AvaQueryClient.setQueryData(
          WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
          [],
        );
        await expect(
          AvaQueryClient.fetchQuery(
            CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
          ),
        ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
      } else {
        await expect(
          LocationReadScope.authorizeDatasetRead({
            workspaceId: CATALOG_WORKSPACE_1,
            datasetId: CATALOG_DATASET_1,
            queryClient: AvaQueryClient,
          }),
        ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
      }
      _expectLocationCachesCleared();
    },
  );

  it.each(["component", "runner"] as const)(
    "rejects and clears warm snapshots when DatasetClient workspace list refetches empty relations (%s)",
    async (mode) => {
      await _warmBothSnapshots();
      AvaQueryClient.setQueryData(
        DatasetClient.QueryKeys.getAll(
          where("workspace_id", "eq", CATALOG_WORKSPACE_1),
        ),
        [],
      );

      if (mode === "component") {
        await expect(
          AvaQueryClient.fetchQuery(
            CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
          ),
        ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
      } else {
        await expect(
          LocationReadScope.authorizeDatasetRead({
            workspaceId: CATALOG_WORKSPACE_1,
            datasetId: CATALOG_DATASET_1,
            queryClient: AvaQueryClient,
          }),
        ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
      }
      _expectLocationCachesCleared();
    },
  );

  it("rejects and clears warm snapshots when DatasetClient.getById refetches mismatched workspace or dataset ID, or session clears", async () => {
    const nullableKey = getNullableDatasetByIdQueryKey(CATALOG_DATASET_1);
    await _warmBothSnapshots();
    AvaQueryClient.setQueryData(nullableKey, {
      id: CATALOG_DATASET_1,
      workspaceId: FOREIGN_WORKSPACE_ID,
    });
    await expect(
      AvaQueryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    _expectLocationCachesCleared();

    AvaQueryClient.setQueryData(nullableKey, {
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    });
    await _warmBothSnapshots();
    AvaQueryClient.setQueryData(nullableKey, {
      id: CATALOG_DATASET_2,
      workspaceId: CATALOG_WORKSPACE_1,
    });
    await expect(
      AvaQueryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    _expectLocationCachesCleared();

    AvaQueryClient.setQueryData(nullableKey, {
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    });
    await _warmBothSnapshots();
    getCurrentSessionMock.mockResolvedValue(null);
    const observer = new QueryObserver(
      AvaQueryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsub = observer.subscribe(() => {});
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().isError).toBe(true);
    });
    expect(observer.getCurrentResult().data).toBeUndefined();
    _expectLocationCachesCleared();
    unsub();
  });
});
