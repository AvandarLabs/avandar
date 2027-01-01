/**
 * Cross-unit integration tests verifying auth and column query cancellation
 * avoids silent promise chaining across user switches or revocations, idles
 * unobserved queries cleanly, and restarts only active fetching observers on
 * same-user refresh or reconnect.
 */

import { where } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTwoAttemptDeferred,
  fireNonRestartTrigger,
  flushMacrotask,
  ignoreRejection,
  mountDatasetObserver,
  raceWithStallGuard,
} from "@/clients/__tests__/locationCatalog.authCancel.fixtures";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
import { makeLocatedColumnsForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

const WS_2 = "55555555-5555-4555-8555-555555555552" as Workspace.Id;
const WS_3 = "55555555-5555-4555-8555-555555555553" as Workspace.Id;
const WS_4 = "55555555-5555-4555-8555-555555555554" as Workspace.Id;
const WORKSPACES_KEY = ["WorkspaceClient", "getWorkspacesOfCurrentUser"];
const WORKSPACE_LIST = [{ id: CATALOG_WORKSPACE_1 }];
const DATASET_LIST = [{ id: CATALOG_DATASET_1 }];

const { getCurrentSessionMock, fetchWorkspacesMock, fetchDatasetsMock } =
  vi.hoisted(() => {
    return {
      getCurrentSessionMock: vi.fn(),
      fetchWorkspacesMock: vi.fn(),
      fetchDatasetsMock: vi.fn(),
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
          refetchOnReconnect: false,
          retry: false,
        },
      },
    }),
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getCurrentSessionMock } };
});

vi.mock("@/clients/WorkspaceClient", async () => {
  const { createCachedWorkspaceClientMock } =
    await import("@/clients/__tests__/locationCatalog.cachedClientMocks.fixtures");
  return {
    WorkspaceClient: createCachedWorkspaceClientMock(fetchWorkspacesMock),
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { createCachedDatasetClientMock } =
    await import("@/clients/__tests__/locationCatalog.cachedClientMocks.fixtures");
  return {
    DatasetClient: createCachedDatasetClientMock(fetchDatasetsMock),
  };
});

beforeEach(() => {
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  getCurrentSessionMock.mockResolvedValue({ user: { id: CATALOG_USER_A } });
  fetchWorkspacesMock.mockResolvedValue(WORKSPACE_LIST);
  fetchDatasetsMock.mockResolvedValue(DATASET_LIST);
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
  CatalogReads.setDependenciesForTest({ queryClient: AvaQueryClient });
  LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  AvaQueryClient.clear();
  vi.clearAllMocks();
});

describe("auth and column query cancellation without silent chaining", () => {
  it("blocks cross-user column leakage and idles unobserved queries on SIGNED_OUT", async () => {
    const colA = makeLocatedColumnsForTest({ street: { name: "user_a_col" } });
    const colB = makeLocatedColumnsForTest({
      street: { name: "user_b_secret_col" },
    });
    const cols = createTwoAttemptDeferred<DatasetColumn.T[]>();
    const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
    CatalogReads.setDependenciesForTest({ getDatasetColumns: cols.handler });
    fetchWorkspacesMock.mockImplementationOnce(ws.handler);

    const readA = CatalogReads.readDatasetColumns([CATALOG_DATASET_1]);
    const unobservedWs = ignoreRejection(
      WorkspaceClient.withCache(AvaQueryClient)
        .withFetchQuery()
        .getWorkspacesOfCurrentUser(),
    );
    await Promise.all([cols.startedFirst.promise, ws.startedFirst.promise]);

    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
    cols.second.resolve(colB);
    const readB = CatalogReads.readDatasetColumns([CATALOG_DATASET_1]);

    expect(await readA).toBeUndefined();
    expect(await readB).toEqual(colB);
    const wsState = AvaQueryClient.getQueryCache().find({
      queryKey: WORKSPACES_KEY,
    })?.state;
    expect(wsState?.fetchStatus).toBe("idle");
    expect(wsState?.isInvalidated).toBe(true);

    cols.first.resolve(colA);
    ws.first.resolve(WORKSPACE_LIST);
    await Promise.all([unobservedWs, flushMacrotask()]);
    expect(await CatalogReads.readDatasetColumns([CATALOG_DATASET_1])).toEqual(
      colB,
    );
  });

  it.each(["SIGNED_OUT", "revokeWorkspace"] as const)(
    "rejects in-flight membership and relation checks immediately on %s despite hanging fetches",
    async (triggerKind) => {
      const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
      const ds = createTwoAttemptDeferred<Array<{ id: Dataset.Id }>>();
      fetchWorkspacesMock.mockImplementation(ws.handler);
      fetchDatasetsMock.mockImplementation(ds.handler);

      const membershipA = assertWorkspaceMembership({
        workspaceId: CATALOG_WORKSPACE_1,
      });
      const relationsA = assertWorkspaceRelations({
        workspaceId: CATALOG_WORKSPACE_1,
        referencedDatasetIds: [CATALOG_DATASET_1],
      });
      await Promise.all([ws.startedFirst.promise, ds.startedFirst.promise]);

      if (triggerKind === "SIGNED_OUT") {
        LocationReadScope.onAuthChange("SIGNED_OUT", null);
        LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
      } else {
        LocationReadScope.revokeWorkspace(CATALOG_WORKSPACE_1);
      }
      const hangingWs = ignoreRejection(
        WorkspaceClient.withCache(AvaQueryClient)
          .withFetchQuery()
          .getWorkspacesOfCurrentUser(),
      );
      const hangingDs = ignoreRejection(
        DatasetClient.withCache(AvaQueryClient)
          .withFetchQuery()
          .getAll(where("workspace_id", "eq", CATALOG_WORKSPACE_1)),
      );
      await Promise.all([ws.startedSecond.promise, ds.startedSecond.promise]);

      const [membershipRes, relationsRes] = await Promise.all([
        raceWithStallGuard(membershipA),
        raceWithStallGuard(relationsA),
      ]);
      expect(membershipRes.outcome).toBe("rejected");
      expect(relationsRes.outcome).toBe("rejected");
      ws.resolveBoth(WORKSPACE_LIST);
      ds.resolveBoth(DATASET_LIST);
      await Promise.all([hangingWs, hangingDs]);
    },
  );

  it("rejects warm membership and relation refetches on revokeWorkspace", async () => {
    const dsKey = DatasetClient.QueryKeys.getAll(
      where("workspace_id", "eq", CATALOG_WORKSPACE_1),
    );
    AvaQueryClient.setQueryData(WORKSPACES_KEY, WORKSPACE_LIST);
    AvaQueryClient.setQueryData(dsKey, DATASET_LIST);
    await AvaQueryClient.invalidateQueries({ refetchType: "none" });
    const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
    const ds = createTwoAttemptDeferred<Array<{ id: Dataset.Id }>>();
    fetchWorkspacesMock.mockImplementation(ws.handler);
    fetchDatasetsMock.mockImplementation(ds.handler);

    const membershipA = assertWorkspaceMembership({
      workspaceId: CATALOG_WORKSPACE_1,
    });
    const relationsA = assertWorkspaceRelations({
      workspaceId: CATALOG_WORKSPACE_1,
      referencedDatasetIds: [CATALOG_DATASET_1],
    });
    await Promise.all([ws.startedFirst.promise, ds.startedFirst.promise]);

    LocationReadScope.revokeWorkspace(CATALOG_WORKSPACE_1);

    const [membershipRes, relationsRes] = await Promise.all([
      raceWithStallGuard(membershipA),
      raceWithStallGuard(relationsA),
    ]);
    expect(membershipRes.outcome).toBe("rejected");
    expect(relationsRes.outcome).toBe("rejected");
    ws.resolveBoth(WORKSPACE_LIST);
    ds.resolveBoth(DATASET_LIST);
  });

  it("rejects membership check on unannounced owner switch despite hang", async () => {
    const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
    fetchWorkspacesMock.mockImplementation(ws.handler);
    const membershipA = assertWorkspaceMembership({
      workspaceId: CATALOG_WORKSPACE_1,
    });
    await ws.startedFirst.promise;

    getCurrentSessionMock.mockResolvedValue({ user: { id: CATALOG_USER_B } });
    const membershipB = ignoreRejection(
      assertWorkspaceMembership({ workspaceId: CATALOG_WORKSPACE_1 }),
    );
    await ws.startedSecond.promise;

    expect((await raceWithStallGuard(membershipA)).outcome).toBe("rejected");
    ws.resolveBoth(WORKSPACE_LIST);
    await membershipB;
  });

  it.each(["SIGNED_IN", "mirror-refresh"] as const)(
    "recovers actively fetching DatasetClient observers across %s without refetching idle ones",
    async (triggerKind) => {
      const idleFn = vi.fn(async () => {
        return [{ id: "idle-ds" }];
      });
      const idle = mountDatasetObserver({
        queryClient: AvaQueryClient,
        workspaceId: WS_2,
        queryFn: idleFn,
      });
      await vi.waitFor(() => {
        expect(idle.observer.getCurrentResult().data).toEqual([
          { id: "idle-ds" },
        ]);
      });

      const active = createTwoAttemptDeferred<Array<{ id: string }>>();
      const fresh = [{ id: `fresh-${triggerKind}` }];
      active.second.resolve(fresh);
      const mounted = mountDatasetObserver({
        queryClient: AvaQueryClient,
        workspaceId: CATALOG_WORKSPACE_1,
        queryFn: active.handler,
      });
      await active.startedFirst.promise;

      if (triggerKind === "mirror-refresh") {
        LocationReadScope.onAuthChange("TOKEN_REFRESHED", CATALOG_USER_A, {
          mirrorRefreshed: true,
        });
      } else {
        LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
      }
      await vi.waitFor(() => {
        expect(mounted.observer.getCurrentResult().fetchStatus).toBe("idle");
        expect(mounted.observer.getCurrentResult().data).toEqual(fresh);
      });
      expect(idleFn).toHaveBeenCalledTimes(1);
      expect(
        AvaQueryClient.getQueryCache().find({ queryKey: idle.queryKey })?.state
          .isInvalidated,
      ).toBe(true);

      active.first.resolve([{ id: "stale" }]);
      await flushMacrotask();
      expect(mounted.observer.getCurrentResult().data).toEqual(fresh);
      mounted.unsub();
      idle.unsub();
    },
  );

  it("keeps in-flight DatasetClient fetches alive on bare web TOKEN_REFRESHED and onReconnect while invalidating on reconnect", async () => {
    const active = createTwoAttemptDeferred<Array<{ id: string }>>();
    const mounted = mountDatasetObserver({
      queryClient: AvaQueryClient,
      workspaceId: CATALOG_WORKSPACE_1,
      queryFn: active.handler,
    });
    await active.startedFirst.promise;

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", CATALOG_USER_A);
    expect(mounted.observer.getCurrentResult().fetchStatus).toBe("fetching");
    expect(
      AvaQueryClient.getQueryCache().find({ queryKey: mounted.queryKey })?.state
        .isInvalidated,
    ).toBe(false);

    LocationReadScope.onReconnect();
    expect(mounted.observer.getCurrentResult().fetchStatus).toBe("fetching");
    expect(
      AvaQueryClient.getQueryCache().find({ queryKey: mounted.queryKey })?.state
        .isInvalidated,
    ).toBe(true);

    active.first.resolve([{ id: "in-flight-ok" }]);
    await vi.waitFor(() => {
      expect(mounted.observer.getCurrentResult().data).toEqual([
        { id: "in-flight-ok" },
      ]);
    });
    mounted.unsub();
  });

  it.each([
    ["SIGNED_OUT", CATALOG_WORKSPACE_1],
    ["missing-identity", WS_2],
    ["account-switch", WS_3],
    ["revokeWorkspace", WS_4],
  ] as const)(
    "idles without restarting active DatasetClient observers on %s",
    async (kind, workspaceId) => {
      const active = createTwoAttemptDeferred<Array<{ id: string }>>();
      let calls = 0;
      const mounted = mountDatasetObserver({
        queryClient: AvaQueryClient,
        workspaceId,
        queryFn: () => {
          calls += 1;
          return active.handler();
        },
      });
      await active.startedFirst.promise;

      fireNonRestartTrigger({ kind, workspaceId });
      await flushMacrotask();

      expect(calls).toBe(1);
      expect(mounted.observer.getCurrentResult().fetchStatus).toBe("idle");
      expect(
        AvaQueryClient.getQueryCache().find({ queryKey: mounted.queryKey })
          ?.state.isInvalidated,
      ).toBe(true);
      active.first.resolve([{ id: "late" }]);
      mounted.unsub();
    },
  );
});
