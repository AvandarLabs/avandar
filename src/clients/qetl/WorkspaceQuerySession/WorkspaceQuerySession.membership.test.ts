/** Tests that workspace QETL queries are authorized before any query work. */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConceptSpineRestriction } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryClient } from "@tanstack/react-query";

const USER_ID = "66666666-6666-4666-8666-666666666666" as UserId;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const MEMBER_WORKSPACE_ID =
  "55555555-5555-4555-8555-555555555555" as Workspace.Id;
const FOREIGN_WORKSPACE_ID =
  "44444444-4444-4444-8444-444444444444" as Workspace.Id;

const WORKSPACES_QUERY_KEY = ["Workspace", "getWorkspacesOfCurrentUser"];
const CONCEPT_ID = "77777777-7777-4777-8777-777777777777" as Concept.Id;
const RESTRICTIONS: readonly ConceptSpineRestriction[] = [
  { conceptId: CONCEPT_ID, externalIds: ["p1"] },
];

const {
  createMediatorMock,
  fetchWorkspacesMock,
  getConceptRelationPlansFromSqlMock,
  getCurrentSessionMock,
  innerCollectAddressChainsMock,
  innerRunQueryMock,
  mediatorStateRef,
} = vi.hoisted(() => {
  return {
    createMediatorMock: vi.fn(),
    fetchWorkspacesMock: vi.fn(),
    getConceptRelationPlansFromSqlMock: vi.fn(),
    getCurrentSessionMock: vi.fn(),
    innerCollectAddressChainsMock: vi.fn(),
    innerRunQueryMock: vi.fn(),
    // The state the session builds its mediator with, so a test can inspect
    // runner policy and call the planner the session hands the mediator.
    mediatorStateRef: {
      current: undefined as Record<string, unknown> | undefined,
    },
  };
});

// Mirrors the `staleTime` and `networkMode` that ship in
// `src/config/AvaQueryClient.ts`, because authorization reads membership
// through this client and its freshness policy is part of the behavior. They
// are replicated rather than imported because importing the real module pulls
// in the whole `ServerApiClient` graph.
vi.mock("@/config/AvaQueryClient", async () => {
  const { QueryClient: TanstackQueryClient } =
    await import("@tanstack/react-query");
  const { getIsOnline } = await import("@avandar/browser-utils");
  return {
    AvaQueryClient: new TanstackQueryClient({
      defaultOptions: {
        queries: {
          staleTime: () => {
            return getIsOnline() ? 6 * 60 * 1000 : Number.POSITIVE_INFINITY;
          },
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
  return {
    WorkspaceClient: {
      QueryKeys: {
        getWorkspacesOfCurrentUser: () => {
          return WORKSPACES_QUERY_KEY;
        },
      },
      withCache: (queryClient: QueryClient) => {
        return {
          withFetchQuery: () => {
            return {
              getWorkspacesOfCurrentUser: async () => {
                return await queryClient.fetchQuery({
                  queryKey: WORKSPACES_QUERY_KEY,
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
  const reader = {
    getAll: vi.fn(async () => {
      return [{ id: DATASET_ID }];
    }),
  };
  return {
    DatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return reader;
          },
          withFetchQuery: () => {
            return reader;
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { bulkInsert: vi.fn() } };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { dropTableViewAndFile: vi.fn() } };
});

vi.mock("@/clients/qetl/QueryMediator/QueryMediator", () => {
  return {
    QueryMediatorFactory: {
      create: (
        _name: string,
        options: { state: Record<string, unknown> },
      ) => {
        createMediatorMock(options.state);
        mediatorStateRef.current = options.state;
        return {
          runQuery: innerRunQueryMock,
          collectAddressChains: innerCollectAddressChainsMock,
        };
      },
    },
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

async function getDenialCode(promise: Promise<unknown>): Promise<unknown> {
  const error = await promise.then(
    () => {
      return undefined;
    },
    (thrown: unknown) => {
      return thrown;
    },
  );
  expect(error).toBeInstanceOf(WorkspaceMembershipDeniedError);
  return (error as WorkspaceMembershipDeniedError).code;
}

beforeEach(() => {
  vi.clearAllMocks();
  LocationReadScope.resetForTest();

  // Start every test on a cold cache so authorization goes through the fetch
  // path the app takes outside a workspace route loader.
  AvaQueryClient.clear();
  innerRunQueryMock.mockResolvedValue({ data: [] });
  getCurrentSessionMock.mockResolvedValue({ user: { id: USER_ID } });
  fetchWorkspacesMock.mockResolvedValue([{ id: MEMBER_WORKSPACE_ID }]);
  getConceptRelationPlansFromSqlMock.mockResolvedValue([]);
});

describe("WorkspaceQuerySession membership authorization", () => {
  it("rejects a non-member before running a js query", async () => {
    const query = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: FOREIGN_WORKSPACE_ID,
    });
    await expect(getDenialCode(query)).resolves.toBe("not-a-member");
    expect(innerRunQueryMock).not.toHaveBeenCalled();
  });

  it("rejects a non-member before running a parquet query", async () => {
    const query = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: FOREIGN_WORKSPACE_ID,
      returnType: "parquet",
    });
    await expect(getDenialCode(query)).resolves.toBe("not-a-member");
    expect(innerRunQueryMock).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated caller before running a query", async () => {
    getCurrentSessionMock.mockResolvedValue(undefined);
    const query = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
    });
    await expect(getDenialCode(query)).resolves.toBe("not-authenticated");
    expect(innerRunQueryMock).not.toHaveBeenCalled();
    expect(fetchWorkspacesMock).not.toHaveBeenCalled();
  });

  it("reads the session once per query", async () => {
    await WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
    });

    // On desktop each session read is a keychain IPC round trip, so the
    // authorization result is reused rather than read again.
    expect(getCurrentSessionMock).toHaveBeenCalledTimes(1);
  });

  it("runs a js query for a member", async () => {
    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        workspaceId: MEMBER_WORKSPACE_ID,
      }),
    ).resolves.toEqual({ data: [] });

    expect(innerRunQueryMock).toHaveBeenCalledTimes(1);
    expect(innerRunQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ returnType: "js" }),
    );
  });

  it("passes a member's progress callback to the mediator", async () => {
    const onRelationFetched = vi.fn();

    await WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
      onRelationFetched,
    });

    expect(innerRunQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ onRelationFetched }),
    );
  });

  it("runs a parquet query for a member", async () => {
    const parquetBlob = new Blob(["parquet"]);
    innerRunQueryMock.mockResolvedValue(parquetBlob);

    await expect(
      WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        workspaceId: MEMBER_WORKSPACE_ID,
        returnType: "parquet",
      }),
    ).resolves.toBe(parquetBlob);

    expect(innerRunQueryMock).toHaveBeenCalledTimes(1);
    expect(innerRunQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ returnType: "parquet" }),
    );
  });

  it("passes a member's spine restrictions to the mediator", async () => {
    await WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
      conceptSpineRestrictions: RESTRICTIONS,
    });

    expect(innerRunQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ conceptSpineRestrictions: RESTRICTIONS }),
    );
  });

  it("plans concepts with the spine restrictions the mediator hands over", async () => {
    const rawSql = `SELECT * FROM "concept_${CONCEPT_ID}"`;
    await WorkspaceQuerySession.runQuery({
      rawSql,
      workspaceId: MEMBER_WORKSPACE_ID,
    });

    const planConceptRelations = mediatorStateRef.current
      ?.planConceptRelations as QetlRunnerOptions["planConceptRelations"];
    await planConceptRelations?.({
      rawSql,
      conceptSpineRestrictions: RESTRICTIONS,
    });

    expect(getConceptRelationPlansFromSqlMock).toHaveBeenCalledWith(
      expect.objectContaining({
        rawSql,
        conceptSpineRestrictions: RESTRICTIONS,
      }),
    );
  });

  it("passes the verified user, workspace, and session generation explicitly through runner policy", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_ID);
    const generation = LocationReadScope.getSessionGeneration();

    await WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
    });

    expect(mediatorStateRef.current?.workspaceAuthorization).toEqual({
      userId: USER_ID,
      workspaceId: MEMBER_WORKSPACE_ID,
      sessionGeneration: generation,
      workspaceEpoch: LocationReadScope.getWorkspaceEpoch(MEMBER_WORKSPACE_ID),
    });
    expect(typeof mediatorStateRef.current?.assertQueryDependencies).toBe(
      "function",
    );
  });

  it("evicts the cached mediator after same-user logout and login instead of reusing it", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_ID);
    const run = () => {
      return WorkspaceQuerySession.runQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        workspaceId: MEMBER_WORKSPACE_ID,
      });
    };
    await run();
    const firstCreateCount = createMediatorMock.mock.calls.length;
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    LocationReadScope.onAuthChange("SIGNED_IN", USER_ID);
    await run();
    expect(createMediatorMock.mock.calls.length).toBeGreaterThan(
      firstCreateCount,
    );
    expect(mediatorStateRef.current?.workspaceAuthorization).toEqual({
      userId: USER_ID,
      workspaceId: MEMBER_WORKSPACE_ID,
      sessionGeneration: LocationReadScope.getSessionGeneration(),
      workspaceEpoch: LocationReadScope.getWorkspaceEpoch(MEMBER_WORKSPACE_ID),
    });
  });

  it("rejects before running a query when sign-out occurs while reading the session", async () => {
    let resolveSession!: (value: { user: { id: UserId } }) => void;
    getCurrentSessionMock.mockReturnValueOnce(
      new Promise<{ user: { id: UserId } }>((resolve) => {
        resolveSession = resolve;
      }),
    );
    LocationReadScope.onAuthChange("SIGNED_IN", USER_ID);
    const queryPromise = WorkspaceQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      workspaceId: MEMBER_WORKSPACE_ID,
    });
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    resolveSession({ user: { id: USER_ID } });
    await expect(getDenialCode(queryPromise)).resolves.toBe(
      "not-authenticated",
    );
    expect(fetchWorkspacesMock).not.toHaveBeenCalled();
    expect(innerRunQueryMock).not.toHaveBeenCalled();
  });

  it("rejects non-members before creating a mediator for collectAddressChains", async () => {
    await expect(
      getDenialCode(
        WorkspaceQuerySession.collectAddressChains({
          workspaceId: FOREIGN_WORKSPACE_ID,
          datasetId: DATASET_ID,
          addressColumnOriginalNames: ["street"],
          countryName: "United Kingdom",
          onlyMissing: true,
        }),
      ),
    ).resolves.toBe("not-a-member");
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();
  });
});
