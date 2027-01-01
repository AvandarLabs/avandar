/**
 * Cross-unit integration tests verifying warm-invalidated workspace membership,
 * relation, concept allowlist, and dataset-only authorization refetches reject
 * immediately when another workspace is revoked mid-refetch instead of
 * admitting reverted stale cached entries.
 */

import { where } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTwoAttemptDeferred,
  raceWithStallGuard,
} from "@/clients/__tests__/locationCatalog.authCancel.fixtures";
import {
  getScopeErrorCodeFromSettlement,
  seedInvalidatedQuery,
  waitForWebPlatform,
} from "@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_WORKSPACE_1,
  makeCatalogBinding,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { authorizeDatasetOnlyLocationRead } from "@/clients/qetl/QueryMediator/CatalogReads/catalogReadsAuthorization";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getNullableDatasetByIdQueryKey } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const WS_2 = "55555555-5555-4555-8555-555555555552" as Workspace.Id;
const CONCEPT_1 = "77777777-7777-4777-8777-777777777771" as Concept.Id;
const WORKSPACES_KEY = ["WorkspaceClient", "getWorkspacesOfCurrentUser"];
const WORKSPACE_LIST = [{ id: CATALOG_WORKSPACE_1 }, { id: WS_2 }];
const DATASET_LIST = [{ id: CATALOG_DATASET_1 }];
const CONCEPT_LIST = [{ id: CONCEPT_1 }];
const DATASET_RECORD = {
  id: CATALOG_DATASET_1,
  workspaceId: CATALOG_WORKSPACE_1,
} as Dataset.T;

const {
  getCurrentSessionMock,
  fetchWorkspacesMock,
  fetchDatasetsMock,
  fetchDatasetByIdMock,
  fetchConceptsMock,
  getConceptRelationPlansFromSqlMock,
  mediatorStateRef,
} = vi.hoisted(() => {
  return {
    getCurrentSessionMock: vi.fn(),
    fetchWorkspacesMock: vi.fn(),
    fetchDatasetsMock: vi.fn(),
    fetchDatasetByIdMock: vi.fn(),
    fetchConceptsMock: vi.fn(),
    getConceptRelationPlansFromSqlMock: vi.fn(),
    mediatorStateRef: {
      current: undefined as Record<string, unknown> | undefined,
    },
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", async () => {
  const { waitForWebPlatform: waitForPlatform } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return { waitForPlatform };
});

vi.mock("@/config/AvaQueryClient", async () => {
  const { createAuthRevocationQueryClient } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return { AvaQueryClient: createAuthRevocationQueryClient() };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getCurrentSessionMock } };
});

vi.mock("@/clients/WorkspaceClient", async () => {
  const { createWorkspaceClientDouble } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return { WorkspaceClient: createWorkspaceClientDouble(fetchWorkspacesMock) };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { createCachedListClientDouble } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return {
    DatasetClient: createCachedListClientDouble({
      prefix: "DatasetClient",
      fetchAll: fetchDatasetsMock,
      fetchById: fetchDatasetByIdMock,
    }),
  };
});

vi.mock("@/clients/ontology/ConceptClient", async () => {
  const { createCachedListClientDouble } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return {
    ConceptClient: createCachedListClientDouble({
      prefix: "ConceptClient",
      fetchAll: fetchConceptsMock,
    }),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) } };
});

vi.mock("@/clients/qetl/QueryMediator/QueryMediator", async () => {
  const { createQueryMediatorDouble } =
    await import("@/clients/__tests__/locationCatalog.authRevocationEpoch.fixtures");
  return {
    QueryMediatorFactory: createQueryMediatorDouble((state) => {
      mediatorStateRef.current = state;
    }),
  };
});

vi.mock(
  "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql",
  () => {
    return {
      getConceptRelationPlansFromSql: getConceptRelationPlansFromSqlMock,
    };
  },
);

beforeEach(() => {
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  mediatorStateRef.current = undefined;
  getCurrentSessionMock.mockResolvedValue({ user: { id: CATALOG_USER_A } });
  fetchWorkspacesMock.mockResolvedValue(WORKSPACE_LIST);
  fetchDatasetsMock.mockResolvedValue(DATASET_LIST);
  fetchDatasetByIdMock.mockResolvedValue(DATASET_RECORD);
  fetchConceptsMock.mockResolvedValue(CONCEPT_LIST);
  getConceptRelationPlansFromSqlMock.mockResolvedValue([]);
  LocationReadScope.setDependenciesForTest({
    queryClient: AvaQueryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: waitForWebPlatform,
    isDesktop: () => {
      return false;
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: AvaQueryClient,
    waitForPlatform: waitForWebPlatform,
    getGeocodingBindingByDatasetId: async ({ datasetId }) => {
      return makeCatalogBinding({ datasetId });
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  AvaQueryClient.clear();
  vi.clearAllMocks();
});

describe("workspace auth revocation epoch guards across warm refetches", () => {
  it("tracks workspace auth revocation epoch monotonically and rejects warm membership refetch on another workspace revoke", async () => {
    expect(LocationReadScope.getWorkspaceAuthRevocationEpoch()).toBe(0);
    await seedInvalidatedQuery({
      queryClient: AvaQueryClient,
      queryKey: WORKSPACES_KEY,
      data: WORKSPACE_LIST,
    });
    const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
    fetchWorkspacesMock.mockImplementation(ws.handler);

    const pending = assertWorkspaceMembership({
      workspaceId: CATALOG_WORKSPACE_1,
    });
    await ws.startedFirst.promise;
    LocationReadScope.revokeWorkspace(WS_2);
    expect(LocationReadScope.getWorkspaceAuthRevocationEpoch()).toBe(1);

    expect(
      getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
    ).toBe("workspace-epoch-mismatch");

    ws.resolveBoth(WORKSPACE_LIST);
    await expect(
      assertWorkspaceMembership({ workspaceId: CATALOG_WORKSPACE_1 }),
    ).resolves.toBe(CATALOG_USER_A);
  });

  it.each([
    ["same workspace", CATALOG_WORKSPACE_1, 1],
    ["another workspace", WS_2, 0],
  ] as const)(
    "rejects warm-invalidated empty membership refetch with workspace-epoch-mismatch when %s is revoked",
    async (_label, revokedWorkspaceId, expectedWs1Epoch) => {
      await seedInvalidatedQuery({
        queryClient: AvaQueryClient,
        queryKey: WORKSPACES_KEY,
        data: [],
      });
      const ws = createTwoAttemptDeferred<Array<{ id: Workspace.Id }>>();
      fetchWorkspacesMock.mockImplementation(ws.handler);

      const pending = assertWorkspaceMembership({
        workspaceId: CATALOG_WORKSPACE_1,
      });
      await ws.startedFirst.promise;
      LocationReadScope.revokeWorkspace(revokedWorkspaceId);

      expect(
        getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
      ).toBe("workspace-epoch-mismatch");
      expect(LocationReadScope.getWorkspaceEpoch(CATALOG_WORKSPACE_1)).toBe(
        expectedWs1Epoch,
      );
      ws.resolveBoth([]);
    },
  );

  it("rejects warm-invalidated relations refetch when another workspace is revoked mid-refetch", async () => {
    await seedInvalidatedQuery({
      queryClient: AvaQueryClient,
      queryKey: DatasetClient.QueryKeys.getAll(
        where("workspace_id", "eq", CATALOG_WORKSPACE_1),
      ),
      data: DATASET_LIST,
    });
    const ds = createTwoAttemptDeferred<Array<{ id: Dataset.Id }>>();
    fetchDatasetsMock.mockImplementation(ds.handler);

    const pending = assertWorkspaceRelations({
      workspaceId: CATALOG_WORKSPACE_1,
      referencedDatasetIds: [CATALOG_DATASET_1],
    });
    await ds.startedFirst.promise;
    LocationReadScope.revokeWorkspace(WS_2);

    expect(
      getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
    ).toBe("workspace-epoch-mismatch");

    ds.resolveBoth(DATASET_LIST);
    await expect(
      assertWorkspaceRelations({
        workspaceId: CATALOG_WORKSPACE_1,
        referencedDatasetIds: [CATALOG_DATASET_1],
      }),
    ).resolves.toEqual([CATALOG_DATASET_1]);
  });

  it.each(["datasets", "concepts"] as const)(
    "rejects warm-invalidated WorkspaceQuerySession %s allowlist refetch when another workspace is revoked",
    async (allowlistKind) => {
      const rawSql = `SELECT * FROM "concept_${CONCEPT_1}"`;
      await WorkspaceQuerySession.runQuery({
        rawSql,
        workspaceId: CATALOG_WORKSPACE_1,
      });
      const planConceptRelations = mediatorStateRef.current
        ?.planConceptRelations as QetlRunnerOptions["planConceptRelations"];
      const filter = where("workspace_id", "eq", CATALOG_WORKSPACE_1);
      const isDatasets = allowlistKind === "datasets";
      await seedInvalidatedQuery({
        queryClient: AvaQueryClient,
        queryKey: isDatasets
          ? DatasetClient.QueryKeys.getAll(filter)
          : ConceptClient.QueryKeys.getAll(filter),
        data: isDatasets ? DATASET_LIST : CONCEPT_LIST,
      });
      const deferred = createTwoAttemptDeferred<Array<{ id: string }>>();
      (isDatasets ? fetchDatasetsMock : fetchConceptsMock).mockImplementation(
        deferred.handler,
      );
      const runAllowlist = async ({
        allowlist,
      }: {
        allowlist: {
          getAllowedDatasetIds: () => Promise<Dataset.Id[]>;
          getAllowedConceptIds: () => Promise<Concept.Id[]>;
        };
      }) => {
        return isDatasets
          ? await allowlist.getAllowedDatasetIds()
          : await allowlist.getAllowedConceptIds();
      };
      getConceptRelationPlansFromSqlMock.mockImplementationOnce(runAllowlist);

      const pending = planConceptRelations!({
        rawSql,
        conceptSpineRestrictions: [],
      });
      await deferred.startedFirst.promise;
      LocationReadScope.revokeWorkspace(WS_2);

      expect(
        getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
      ).toBe("workspace-epoch-mismatch");
      expect(LocationReadScope.getWorkspaceEpoch(CATALOG_WORKSPACE_1)).toBe(0);
      deferred.resolveBoth(isDatasets ? DATASET_LIST : CONCEPT_LIST);

      getConceptRelationPlansFromSqlMock.mockImplementationOnce(runAllowlist);
      await expect(
        planConceptRelations!({ rawSql, conceptSpineRestrictions: [] }),
      ).resolves.toEqual([isDatasets ? CATALOG_DATASET_1 : CONCEPT_1]);
    },
  );

  it.each([
    ["another workspace", WS_2],
    ["same workspace with untracked dataset", CATALOG_WORKSPACE_1],
  ] as const)(
    "rejects warm-invalidated DatasetClient.getById in authorizeDatasetOnlyLocationRead when %s is revoked",
    async (_label, revokedWorkspaceId) => {
      await seedInvalidatedQuery({
        queryClient: AvaQueryClient,
        queryKey: getNullableDatasetByIdQueryKey(CATALOG_DATASET_1),
        data: DATASET_RECORD,
      });
      const byId = createTwoAttemptDeferred<Dataset.T | undefined>();
      fetchDatasetByIdMock.mockImplementation(byId.handler);
      const assertMembershipFn = vi.fn(async () => {
        return CATALOG_USER_A;
      });
      const assertRelationsFn = vi.fn(async () => {
        return [CATALOG_DATASET_1];
      });

      const pending = authorizeDatasetOnlyLocationRead({
        datasetId: CATALOG_DATASET_1,
        queryClient: AvaQueryClient,
        dependencies: {
          waitForPlatform: waitForWebPlatform,
          assertMembershipFn,
          assertRelationsFn,
        },
      });
      await byId.startedFirst.promise;
      LocationReadScope.revokeWorkspace(revokedWorkspaceId);

      expect(
        getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
      ).toBe("workspace-epoch-mismatch");
      expect(assertMembershipFn).not.toHaveBeenCalled();
      expect(assertRelationsFn).not.toHaveBeenCalled();
      byId.resolveBoth(DATASET_RECORD);
    },
  );

  it("rejects CatalogReads.getGeocodingBindingQuery before downstream auth when warm DatasetClient.getById is cancelled by another workspace revocation", async () => {
    const firstBinding = await AvaQueryClient.fetchQuery(
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    expect(firstBinding?.datasetId).toBe(CATALOG_DATASET_1);
    fetchWorkspacesMock.mockClear();
    fetchDatasetsMock.mockClear();

    await AvaQueryClient.invalidateQueries({
      queryKey: getNullableDatasetByIdQueryKey(CATALOG_DATASET_1),
      refetchType: "none",
    });
    const byId = createTwoAttemptDeferred<Dataset.T | undefined>();
    fetchDatasetByIdMock.mockImplementation(byId.handler);

    const pending = AvaQueryClient.fetchQuery(
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    await byId.startedFirst.promise;
    LocationReadScope.revokeWorkspace(WS_2);

    expect(
      getScopeErrorCodeFromSettlement(await raceWithStallGuard(pending)),
    ).toBe("workspace-epoch-mismatch");
    expect(fetchWorkspacesMock).not.toHaveBeenCalled();
    expect(fetchDatasetsMock).not.toHaveBeenCalled();
    byId.resolveBoth(DATASET_RECORD);
  });
});
