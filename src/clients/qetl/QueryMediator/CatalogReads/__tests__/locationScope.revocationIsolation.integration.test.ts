/**
 * Integration regressions for public-snapshot isolation after workspace
 * revocation, workspace-epoch mediator invalidation, await-boundary epoch
 * guards, and automatic owner-switch cache invalidation.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import {
  CONCEPT_1,
  createDeferred,
  DATASET_1,
  dropTableViewAndFileMock,
  fetchConceptsMock,
  fetchDatasetsMock,
  fetchWorkspacesMock,
  getConceptRelationPlansFromSqlMock,
  getConceptsKey,
  getCurrentSessionMock,
  getDatasetsKey,
  getTableOrViewNamesMock,
  makeCachedWorkspaceListClient,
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
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { QueryClient } from "@tanstack/react-query";

const DASHBOARD_1 = "66666666-6666-4666-8666-666666666666" as Dashboard.Id;
const PUBLIC_OWNER = {
  bucket: "published" as const,
  dashboardId: DASHBOARD_1,
  snapshotRevision: "77777777-7777-4777-8777-777777777777",
};

const { loadParquetMock, loadQueryRelationsMock } = vi.hoisted(() => {
  return {
    loadParquetMock: vi.fn(async () => {
      return {};
    }),
    loadQueryRelationsMock: vi.fn(async () => {}),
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
  return {
    WorkspaceClient: {
      getClientName: () => {
        return "WorkspaceClient";
      },
      QueryKeys: {
        getWorkspacesOfCurrentUser: () => {
          return WORKSPACES_KEY;
        },
      },
      withCache: (queryClient: QueryClient) => {
        return {
          withFetchQuery: () => {
            return {
              getWorkspacesOfCurrentUser: () => {
                return queryClient.fetchQuery({
                  queryKey: WORKSPACES_KEY,
                  queryFn: () => {
                    return fetchWorkspacesMock();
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
      loadParquet: loadParquetMock,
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
  return { loadQueryRelations: loadQueryRelationsMock };
});

vi.mock(
  "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations",
  () => {
    return { loadConceptRelations: vi.fn(async () => {}) };
  },
);

beforeEach(() => {
  resetLocationScopeIntegrationState();
  loadParquetMock.mockClear();
  loadQueryRelationsMock.mockReset();
  loadQueryRelationsMock.mockResolvedValue(undefined);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  resetLocationScopeIntegrationState();
});

describe("locationScope revocation and isolation regressions", () => {
  it("never forces reload on an active valid public snapshot after workspace sign-out", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    QueryableRelationColumns.remember({
      datasetId: DATASET_1,
      columns: "all",
      staleAt: undefined,
      projectionKey: "workspace-ordinary",
    });

    // Sign out marks the ordinary workspace dataset reloadRequired.
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    // Public snapshot then loads and owns the bare DuckDB table.
    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: DATASET_1,
      owner: PUBLIC_OWNER,
    });
    getTableOrViewNamesMock.mockResolvedValue([DATASET_1]);

    // Even if another workspace revocation marks reloadRequired again,
    // probeRelationCache treats the active valid public snapshot as a hit.
    await expect(probeRelationCache([DATASET_1])).resolves.toEqual([]);
    expect(
      DatasetDuckDbCoordinator.isPublicSnapshotDatasetOwner({
        datasetId: DATASET_1,
        owner: PUBLIC_OWNER,
      }),
    ).toBe(true);
  });

  it("revokes retained and in-flight QueryMediator instances and invalidates workspace caches on not-a-member denial", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    AvaQueryClient.setQueryData(getDatasetsKey(WORKSPACE_1), [
      { id: DATASET_1 },
    ]);
    AvaQueryClient.setQueryData(getConceptsKey(WORKSPACE_1), [
      { id: CONCEPT_1 },
    ]);

    const retainedMediator = QueryMediatorFactory.create("QueryMediator", {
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

    // Start an in-flight query paused inside loadQueryRelations.
    const loadStarted = createDeferred<void>();
    const releaseLoad = createDeferred<void>();
    loadQueryRelationsMock.mockImplementationOnce(async () => {
      loadStarted.resolve();
      await releaseLoad.promise;
    });
    const inFlightQuery = retainedMediator.runQuery({
      rawSql: `SELECT * FROM "${DATASET_1}"`,
    });
    await loadStarted.promise;

    // Trigger real not-a-member denial for WORKSPACE_1 while inFlightQuery runs.
    fetchWorkspacesMock.mockResolvedValueOnce([]);
    await AvaQueryClient.invalidateQueries({
      queryKey: WORKSPACES_KEY,
      refetchType: "none",
    });
    await expect(
      assertWorkspaceMembership({ workspaceId: WORKSPACE_1 }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);

    releaseLoad.resolve();
    await expect(inFlightQuery).rejects.toBeInstanceOf(LocationReadScopeError);
    await expect(
      retainedMediator.runQuery({ rawSql: `SELECT * FROM "${DATASET_1}"` }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(runRawQueryMock).not.toHaveBeenCalled();

    // Workspace relation and concept caches must be invalidated on denial.
    expect(
      AvaQueryClient.getQueryCache().find({
        queryKey: getDatasetsKey(WORKSPACE_1),
      })?.state.isInvalidated,
    ).toBe(true);
    expect(
      AvaQueryClient.getQueryCache().find({
        queryKey: getConceptsKey(WORKSPACE_1),
      })?.state.isInvalidated,
    ).toBe(true);
  });

  it("rejects when a named dataset is revoked while concept planning awaits", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const conceptPlanStarted = createDeferred<void>();
    const deferredPlans = createDeferred<ConceptRelationPlan[]>();
    getConceptRelationPlansFromSqlMock.mockImplementationOnce(() => {
      conceptPlanStarted.resolve();
      return deferredPlans.promise;
    });

    const queryPromise = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_1}"`,
      workspaceId: WORKSPACE_1,
    });
    await conceptPlanStarted.promise;

    // Revoke DATASET_1 (advancing datasetEpoch without advancing sessionGeneration)
    // while concept planning is still awaiting.
    LocationReadScope.revoke(DATASET_1);
    deferredPlans.resolve([]);

    await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("rejects workspace entry when a generation advance occurs across assertWorkspaceMembership and invalidates stale lists on owner switch", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    await WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_1}"`,
      workspaceId: WORKSPACE_1,
    });
    expect(runRawQueryMock).toHaveBeenCalledTimes(1);
    runRawQueryMock.mockClear();

    // Switch to User B without manually invalidating AvaQueryClient: User A's
    // warm WorkspaceClient/DatasetClient lists must be invalidated automatically.
    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_B } });
    fetchWorkspacesMock.mockResolvedValueOnce([]);
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_1}"`,
        workspaceId: WORKSPACE_1,
      }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    expect(runRawQueryMock).not.toHaveBeenCalled();

    // Generation advance while _authorizeWorkspaceSessionEntry continuation is
    // pending (after assertWorkspaceMembership already passed at gen N) must
    // still reject before creating a mediator or running DuckDB.
    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_A } });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const workspacesStarted = createDeferred<void>();
    const deferredWorkspaces = createDeferred<Array<{ id: typeof WORKSPACE_1 }>>();
    fetchWorkspacesMock.mockImplementationOnce(() => {
      workspacesStarted.resolve();
      return deferredWorkspaces.promise;
    });
    const entryPromise = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_1}"`,
      workspaceId: WORKSPACE_1,
    });
    await workspacesStarted.promise;
    // Schedule TOKEN_REFRESHED in the microtask after assertWorkspaceMembership
    // finishes its own check, right before _authorizeWorkspaceSessionEntry resumes.
    const workspacesQuery = AvaQueryClient.getQueryCache().find({
      queryKey: WORKSPACES_KEY,
    });
    deferredWorkspaces.resolve([{ id: WORKSPACE_1 }]);
    void Promise.resolve(workspacesQuery?.promise).then(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    });

    await expect(entryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("invalidates stale authorization caches when assertWorkspaceMembership detects an unannounced owner switch on principal mismatch", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    AvaQueryClient.setQueryData(WORKSPACES_KEY, [{ id: WORKSPACE_1 }]);
    AvaQueryClient.setQueryData(getDatasetsKey(WORKSPACE_1), [
      { id: DATASET_1 },
    ]);

    // Session switched to USER_B without onAuthChange firing yet.
    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_B } });
    await expect(
      assertWorkspaceMembership({
        workspaceId: WORKSPACE_1,
        userId: USER_A,
      }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);

    expect(
      AvaQueryClient.getQueryCache().find({ queryKey: WORKSPACES_KEY })?.state
        .isInvalidated,
    ).toBe(true);
    expect(
      AvaQueryClient.getQueryCache().find({
        queryKey: getDatasetsKey(WORKSPACE_1),
      })?.state.isInvalidated,
    ).toBe(true);
  });
});
