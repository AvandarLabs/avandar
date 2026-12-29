/**
 * Unit tests for `WorkspaceQuerySession.collectAddressChains` platform
 * readiness, sequential membership and relation authorization, populated-cache
 * repeated denials, owner-scoped client forwarding, and deferred failures.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createDeferred } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryClient } from "@tanstack/react-query";

const USER_A = "66666666-6666-4666-8666-666666666666" as User.Id;
const USER_B = "66666666-6666-4666-8666-666666666667" as User.Id;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const FOREIGN_DATASET_ID =
  "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const MEMBER_WORKSPACE_ID =
  "55555555-5555-4555-8555-555555555555" as Workspace.Id;
const FOREIGN_WORKSPACE_ID =
  "44444444-4444-4444-8444-444444444444" as Workspace.Id;

const WORKSPACES_QUERY_KEY = ["Workspace", "getWorkspacesOfCurrentUser"];
const DATASETS_QUERY_KEY = ["Dataset", "getAll"];

const SAMPLE_RESULT: CollectAddressChainsResult = {
  chains: [],
  rowCountByAddressKey: {},
  rowCount: 0,
  distinctAddressCount: 0,
  missingAddressCount: 0,
};

const {
  createMediatorMock,
  fetchDatasetsMock,
  fetchWorkspacesMock,
  getCurrentSessionMock,
  innerCollectAddressChainsMock,
  waitForPlatformMock,
} = vi.hoisted(() => {
  return {
    createMediatorMock: vi.fn(),
    fetchDatasetsMock: vi.fn(),
    fetchWorkspacesMock: vi.fn(),
    getCurrentSessionMock: vi.fn(),
    innerCollectAddressChainsMock: vi.fn(),
    waitForPlatformMock: vi.fn(),
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return { waitForPlatform: waitForPlatformMock };
});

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
  return {
    DatasetClient: {
      withCache: (queryClient: QueryClient) => {
        return {
          withEnsureQueryData: () => {
            return {
              getAll: async (filter?: unknown) => {
                return await queryClient.ensureQueryData({
                  queryKey: [...DATASETS_QUERY_KEY, filter],
                  queryFn: () => {
                    return fetchDatasetsMock(filter);
                  },
                });
              },
            };
          },
          withFetchQuery: () => {
            return {
              getAll: async (filter?: unknown) => {
                return await queryClient.fetchQuery({
                  queryKey: [...DATASETS_QUERY_KEY, filter],
                  queryFn: () => {
                    return fetchDatasetsMock(filter);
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
        return {
          runQuery: vi.fn(),
          collectAddressChains: (collectOptions: unknown) => {
            return innerCollectAddressChainsMock(options.state, collectOptions);
          },
        };
      },
    },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  LocationReadScope.resetForTest();
  AvaQueryClient.clear();
  waitForPlatformMock.mockResolvedValue("web");
  getCurrentSessionMock.mockResolvedValue({ user: { id: USER_A } });
  fetchWorkspacesMock.mockResolvedValue([{ id: MEMBER_WORKSPACE_ID }]);
  fetchDatasetsMock.mockResolvedValue([{ id: DATASET_ID }]);
  innerCollectAddressChainsMock.mockResolvedValue(SAMPLE_RESULT);
});

describe("WorkspaceQuerySession.collectAddressChains authorization", () => {
  it("awaits platform, membership, and relations sequentially before creating a mediator or forwarding", async () => {
    const platformDeferred = createDeferred<Platform>();
    const workspacesDeferred = createDeferred<Array<{ id: Workspace.Id }>>();
    const datasetsDeferred = createDeferred<Array<{ id: Dataset.Id }>>();
    waitForPlatformMock.mockReturnValueOnce(platformDeferred.promise);
    fetchWorkspacesMock.mockReturnValueOnce(workspacesDeferred.promise);
    fetchDatasetsMock.mockReturnValueOnce(datasetsDeferred.promise);

    const pending = WorkspaceQuerySession.collectAddressChains({
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
      limit: 5,
    });
    await Promise.resolve();
    expect(getCurrentSessionMock).not.toHaveBeenCalled();
    expect(fetchDatasetsMock).not.toHaveBeenCalled();
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();

    platformDeferred.resolve("web");
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchDatasetsMock).not.toHaveBeenCalled();
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();

    workspacesDeferred.resolve([{ id: MEMBER_WORKSPACE_ID }]);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();

    datasetsDeferred.resolve([{ id: DATASET_ID }]);
    await expect(pending).resolves.toEqual(SAMPLE_RESULT);

    expect(createMediatorMock).toHaveBeenCalledTimes(1);
    const forwardedOptions = innerCollectAddressChainsMock.mock.calls[0]?.[1];
    expect(forwardedOptions).toEqual({
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
      limit: 5,
    });
    expect("workspaceId" in (forwardedOptions as Record<string, unknown>)).toBe(
      false,
    );
  });

  it("creates no mediator on failed membership and repeats denials cleanly from a populated cache", async () => {
    await expect(
      WorkspaceQuerySession.collectAddressChains({
        workspaceId: FOREIGN_WORKSPACE_ID,
        datasetId: DATASET_ID,
        addressColumnOriginalNames: ["street"],
        countryName: "United Kingdom",
        onlyMissing: true,
      }),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(fetchDatasetsMock).not.toHaveBeenCalled();

    await WorkspaceQuerySession.collectAddressChains({
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: true,
    });
    vi.clearAllMocks();

    const deniedRelation = {
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: FOREIGN_DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: false,
    };
    await expect(
      WorkspaceQuerySession.collectAddressChains(deniedRelation),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    await expect(
      WorkspaceQuerySession.collectAddressChains(deniedRelation),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();

    vi.clearAllMocks();
    const deniedMembership = {
      workspaceId: FOREIGN_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: false,
    };
    await expect(
      WorkspaceQuerySession.collectAddressChains(deniedMembership),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    await expect(
      WorkspaceQuerySession.collectAddressChains(deniedMembership),
    ).rejects.toBeInstanceOf(WorkspaceMembershipDeniedError);
    expect(createMediatorMock).not.toHaveBeenCalled();
    expect(fetchDatasetsMock).not.toHaveBeenCalled();
    expect(innerCollectAddressChainsMock).not.toHaveBeenCalled();
  });

  it("forwards to the new owner client after an account switch and rejects mid-relation revocation", async () => {
    await WorkspaceQuerySession.collectAddressChains({
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: true,
    });

    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_B } });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    await WorkspaceQuerySession.collectAddressChains({
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: true,
    });

    const firstState = innerCollectAddressChainsMock.mock.calls[0]?.[0] as {
      workspaceAuthorization?: { userId: string };
    };
    const secondState = innerCollectAddressChainsMock.mock.calls[1]?.[0] as {
      workspaceAuthorization?: { userId: string };
    };
    expect(firstState.workspaceAuthorization?.userId).toBe(USER_A);
    expect(secondState.workspaceAuthorization?.userId).toBe(USER_B);

    const datasetsStarted = createDeferred();
    const datasetsDeferred = createDeferred<Array<{ id: Dataset.Id }>>();
    await AvaQueryClient.invalidateQueries();
    fetchDatasetsMock.mockImplementationOnce(() => {
      datasetsStarted.resolve();
      return datasetsDeferred.promise;
    });
    const pending = WorkspaceQuerySession.collectAddressChains({
      workspaceId: MEMBER_WORKSPACE_ID,
      datasetId: DATASET_ID,
      addressColumnOriginalNames: ["street"],
      countryName: "United Kingdom",
      onlyMissing: true,
    });
    await datasetsStarted.promise;
    LocationReadScope.revoke(DATASET_ID);
    datasetsDeferred.resolve([{ id: DATASET_ID }]);

    await expect(pending).rejects.toBeInstanceOf(LocationReadScopeError);
  });
});
