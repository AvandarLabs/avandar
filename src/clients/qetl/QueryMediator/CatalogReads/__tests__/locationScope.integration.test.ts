/**
 * Integration tests binding workspace authorization, QueryMediator execution,
 * real TanStack QueryCache lifetime, and DuckDB view invalidation to
 * `LocationReadScope`.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { markLocationLookupTracked } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { NO_LOADED_QUERY_RELATIONS } from "@/clients/qetl/QueryMediator/__tests__/loadedQueryRelations.fixtures";
import {
  CONCEPT_1,
  createDeferred,
  DATASET_1,
  dropTableViewAndFileMock,
  fetchConceptsMock,
  fetchDatasetsMock,
  fetchWorkspacesMock,
  FOREIGN_DATASET,
  FOREIGN_WORKSPACE,
  getBindingKey,
  getConceptRelationPlansFromSqlMock,
  getConceptsKey,
  getCurrentSessionMock,
  getDatasetsKey,
  getFoundKey,
  getTableOrViewNamesMock,
  locationTransportMock,
  makeCachedWorkspaceClientMock,
  makeCachedWorkspaceListClient,
  readScopedLocation,
  resetLocationScopeIntegrationState,
  runRawQueryMock,
  USER_A,
  USER_B,
  waitForPlatformMock,
  WORKSPACE_1,
  WORKSPACES_KEY,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/locationScope.integration.fixtures";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { probeRelationCache } from "@/clients/qetl/QueryMediator/getRelationSources";
import { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";

vi.mock("@/config/AvaQueryClient", async () => {
  const { QueryClient: TanstackQueryClient } =
    await import("@tanstack/react-query");
  return {
    AvaQueryClient: new TanstackQueryClient({
      defaultOptions: {
        queries: {
          staleTime: 6 * 60 * 1000,
          networkMode: "offlineFirst",
          retry: false,
        },
      },
    }),
  };
});
vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return {
    waitForPlatform: () => {
      return waitForPlatformMock();
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: () => {
        return getCurrentSessionMock();
      },
    },
  };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return { WorkspaceClient: makeCachedWorkspaceClientMock() };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: makeCachedWorkspaceListClient({
      clientName: "DatasetClient",
      makeKey: getDatasetsKey,
      fetchFn: fetchDatasetsMock,
    }),
  };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: makeCachedWorkspaceListClient({
      clientName: "ConceptClient",
      makeKey: getConceptsKey,
      fetchFn: fetchConceptsMock,
    }),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: (args: unknown) => {
        return dropTableViewAndFileMock(args);
      },
      getTableOrViewNames: () => {
        return getTableOrViewNamesMock();
      },
      loadParquet: vi.fn(async () => {
        return {};
      }),
      runRawQuery: (sql: unknown, opts: unknown) => {
        return runRawQueryMock(sql, opts);
      },
    },
  };
});

vi.mock(
  "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql",
  () => {
    return {
      getConceptRelationPlansFromSql: (args: unknown) => {
        return getConceptRelationPlansFromSqlMock(args);
      },
    };
  },
);

vi.mock("@/clients/qetl/QueryMediator/queryRunnerRelationLoading", () => {
  return {
    loadQueryRelations: vi.fn(async () => {
      return NO_LOADED_QUERY_RELATIONS;
    }),
  };
});

vi.mock(
  "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations",
  () => {
    return {
      loadConceptRelations: vi.fn(async () => {}),
    };
  },
);

beforeEach(() => {
  resetLocationScopeIntegrationState();
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  resetLocationScopeIntegrationState();
});

function _readDataset1(keyKind?: "binding" | "found") {
  return readScopedLocation({
    workspaceId: WORKSPACE_1,
    datasetId: DATASET_1,
    keyKind,
  });
}

describe("locationScope integration", () => {
  it("never reuses warm A entries after A -> B -> A in the same workspace or after same-user logout/login", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    expect((await _readDataset1()).reused).toBe(false);

    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: getBindingKey(DATASET_1),
      enabled: false,
    });
    const unsub = observer.subscribe(() => {});
    expect(observer.getCurrentResult().data).toEqual({ owner: USER_A });

    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_B } });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    expect(observer.getCurrentResult().data).toBeUndefined();

    const readB = await _readDataset1();
    expect(readB.reused).toBe(false);
    expect(readB.data).toEqual({ owner: USER_B });

    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_A } });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const readAAgain = await _readDataset1();
    expect(readAAgain.reused).toBe(false);
    expect(readAAgain.data).toEqual({ owner: USER_A });

    getCurrentSessionMock.mockResolvedValue(undefined);
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    expect(observer.getCurrentResult().data).toBeUndefined();

    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_A } });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    expect((await _readDataset1()).reused).toBe(false);
    unsub();
  });

  it("denies foreign workspace and revoked membership/dataset before warm hits and blocks still-resident views", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    await _readDataset1();
    markLocationLookupTracked(DATASET_1);
    LocationReadScope.trackJoinedDataset({
      datasetId: DATASET_1,
      workspaceId: WORKSPACE_1,
    });
    locationTransportMock.mockClear();

    await expect(
      readScopedLocation({
        workspaceId: FOREIGN_WORKSPACE,
        datasetId: DATASET_1,
      }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    expect(locationTransportMock).not.toHaveBeenCalled();

    fetchDatasetsMock.mockResolvedValue([]);
    await AvaQueryClient.invalidateQueries({
      queryKey: getDatasetsKey(WORKSPACE_1),
      refetchType: "none",
    });
    await expect(_readDataset1()).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    expect(locationTransportMock).not.toHaveBeenCalled();
    expect(
      AvaQueryClient.getQueryData(getBindingKey(DATASET_1)),
    ).toBeUndefined();

    getTableOrViewNamesMock.mockResolvedValue([DATASET_1]);
    await expect(probeRelationCache([DATASET_1])).resolves.toEqual([DATASET_1]);
    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_1}"`,
        workspaceId: WORKSPACE_1,
      }),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("rejects stale permission results, unowned hydrated entries, obsolete mediators, and sign-out while waiting for IPC", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const obsoleteMediator = QueryMediatorFactory.create("QueryMediator", {
      state: {
        workspaceAuthorization: {
          userId: USER_A,
          workspaceId: WORKSPACE_1,
          sessionGeneration: LocationReadScope.getSessionGeneration(),
          workspaceEpoch: LocationReadScope.getWorkspaceEpoch(WORKSPACE_1),
        },
        getQueryDependencies: async () => {
          return [DATASET_1];
        },
        relationCache: createInMemoryRelationCache(),
        principalKey: `w:${WORKSPACE_1}:${USER_A}`,
      },
    });

    AvaQueryClient.setQueryData(getBindingKey(DATASET_1), {
      owner: "hydrated",
    });
    const afterHydrated = await _readDataset1();
    expect(afterHydrated.reused).toBe(false);
    expect(afterHydrated.data).toEqual({ owner: USER_A });

    const workspacesStarted = createDeferred<void>();
    const deferredWorkspaces = createDeferred<Array<{ id: Workspace.Id }>>();
    fetchWorkspacesMock.mockImplementationOnce(() => {
      workspacesStarted.resolve();
      return deferredWorkspaces.promise;
    });
    await AvaQueryClient.invalidateQueries({
      queryKey: WORKSPACES_KEY,
      refetchType: "none",
    });
    locationTransportMock.mockClear();

    const inFlightAuth = _readDataset1("found");
    await workspacesStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    deferredWorkspaces.resolve([{ id: WORKSPACE_1 }]);

    await expect(inFlightAuth).rejects.toBeInstanceOf(Error);
    await expect(
      obsoleteMediator.runQuery({ rawSql: `SELECT * FROM "${DATASET_1}"` }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(locationTransportMock).not.toHaveBeenCalled();
    expect(AvaQueryClient.getQueryData(getFoundKey(DATASET_1))).toBeUndefined();

    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ipcDeferred = createDeferred<Platform>();
    waitForPlatformMock.mockImplementationOnce(() => {
      return ipcDeferred.promise;
    });
    getCurrentSessionMock.mockClear();

    const pendingIpcQuery = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_1}"`,
      workspaceId: WORKSPACE_1,
    });
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    ipcDeferred.resolve("desktop");

    await expect(pendingIpcQuery).rejects.toBeInstanceOf(
      WorkspaceMembershipDeniedError,
    );
    expect(getCurrentSessionMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("validates expanded concept inputs, safely reloads revoked views, and requires fresh mirror reads after desktop refresh", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    getConceptRelationPlansFromSqlMock.mockResolvedValue([
      {
        ref: { kind: "concept", id: CONCEPT_1 },
        contributingDatasetIds: [FOREIGN_DATASET],
        spineRows: [],
        attributeColumns: [],
      },
    ]);
    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_1}"`,
        workspaceId: WORKSPACE_1,
      }),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(runRawQueryMock).not.toHaveBeenCalled();

    getConceptRelationPlansFromSqlMock.mockResolvedValue([]);
    LocationReadScope.revoke(DATASET_1);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_1),
    ).toBe(true);
    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_1}"`,
        workspaceId: WORKSPACE_1,
      }),
    ).resolves.toEqual({ data: [{ ok: true }] });
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: DATASET_1 }),
    );

    waitForPlatformMock.mockResolvedValue("desktop");
    expect((await _readDataset1("found")).reused).toBe(false);
    expect((await _readDataset1("found")).reused).toBe(true);

    // Bare web TOKEN_REFRESHED preserves warm tickets and cached reads;
    // desktop mirrorRefreshed invalidates the cache for a fresh mirror read.
    const genBeforeRefresh = LocationReadScope.getSessionGeneration();
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    expect(LocationReadScope.getSessionGeneration()).toBe(genBeforeRefresh);
    expect((await _readDataset1("found")).reused).toBe(true);

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
      mirrorRefreshed: true,
    });
    expect(LocationReadScope.getSessionGeneration()).toBe(genBeforeRefresh);
    expect((await _readDataset1("found")).reused).toBe(false);

    const datasetsStarted = createDeferred<void>();
    const deferredDatasets = createDeferred<Array<{ id: typeof DATASET_1 }>>();
    fetchDatasetsMock.mockImplementationOnce(() => {
      datasetsStarted.resolve();
      return deferredDatasets.promise;
    });
    await AvaQueryClient.invalidateQueries({
      queryKey: getDatasetsKey(WORKSPACE_1),
      refetchType: "none",
    });
    const inFlightRelation = _readDataset1();
    await datasetsStarted.promise;
    LocationReadScope.revoke(DATASET_1);
    deferredDatasets.resolve([{ id: DATASET_1 }]);
    await expect(inFlightRelation).rejects.toBeInstanceOf(
      LocationReadScopeError,
    );
  });
});
