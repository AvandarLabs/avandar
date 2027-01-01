/**
 * Shared test doubles, IDs, query keys, and scoped read helper for
 * `locationScope.integration.test.ts`.
 */

import { vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { QueryClient } from "@tanstack/react-query";

/** Primary test user ID shared across location scope integration suites. */
export const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;
/** Secondary test user ID for account-switch integration scenarios. */
export const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;
/** Primary workspace ID shared across location scope integration suites. */
export const WORKSPACE_1 =
  "33333333-3333-4333-8333-333333333333" as Workspace.Id;
/** Foreign workspace ID used to verify membership denial boundaries. */
export const FOREIGN_WORKSPACE =
  "33333333-3333-4333-8333-333333333399" as Workspace.Id;
/** Primary dataset ID belonging to `WORKSPACE_1`. */
export const DATASET_1 = "44444444-4444-4444-8444-444444444444" as Dataset.Id;
/** Foreign dataset ID outside `WORKSPACE_1` for relation-denial checks. */
export const FOREIGN_DATASET =
  "44444444-4444-4444-8444-444444444499" as Dataset.Id;
/** Primary concept ID belonging to `WORKSPACE_1`. */
export const CONCEPT_1 = "55555555-5555-4555-8555-555555555555" as Concept.Id;

/** TanStack Query key for the current user's workspace list. */
export const WORKSPACES_KEY = ["WorkspaceClient", "getWorkspacesOfCurrentUser"];
/** Builds the TanStack Query key for a workspace's dataset list. */
export function getDatasetsKey(workspaceId: Workspace.Id): unknown[] {
  return ["DatasetClient", "getAll", workspaceId];
}
/** Builds the TanStack Query key for a workspace's concept list. */
export function getConceptsKey(workspaceId: Workspace.Id): unknown[] {
  return ["ConceptClient", "getAll", workspaceId];
}
/** Builds the TanStack Query key for a dataset's geocoding binding entry. */
export function getBindingKey(datasetId: Dataset.Id): unknown[] {
  return ["DatasetGeocodingBindingClient", "getByDatasetId", { datasetId }];
}
/** Builds the TanStack Query key for a dataset's found locations entry. */
export function getFoundKey(datasetId: Dataset.Id): unknown[] {
  return ["GeocodedAddressClient", "getAllByDatasetId", { datasetId }];
}

/** Spy for `DuckDbClient.dropTableViewAndFile`. */
export const dropTableViewAndFileMock = vi.fn();
/** Spy for `ConceptClient` workspace list reads. */
export const fetchConceptsMock = vi.fn();
/** Spy for `DatasetClient` workspace list reads. */
export const fetchDatasetsMock = vi.fn();
/** Spy for `WorkspaceClient` current-user workspace list reads. */
export const fetchWorkspacesMock = vi.fn();
/** Spy for `getConceptRelationPlansFromSql` concept expansion reads. */
export const getConceptRelationPlansFromSqlMock = vi.fn();
/** Spy for `AuthClient.getCurrentSession`. */
export const getCurrentSessionMock = vi.fn();
/** Spy for `DuckDbClient.getTableOrViewNames`. */
export const getTableOrViewNamesMock = vi.fn();
/** Spy for scoped location transport reads. */
export const locationTransportMock = vi.fn();
/** Spy for `DuckDbClient.runRawQuery`. */
export const runRawQueryMock = vi.fn();
/** Spy for `waitForPlatform`. */
export const waitForPlatformMock = vi.fn();

/** Builds a deferred promise with explicit resolve/reject controls. */
export function createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type CachedWorkspaceListClient = {
  getClientName: () => string;
  withCache: (queryClient: QueryClient) => {
    withFetchQuery: () => {
      getAll: (filter?: {
        where?: { workspace_id?: { eq?: Workspace.Id } };
      }) => Promise<unknown>;
    };
    withEnsureQueryData: () => {
      getAll: (filter?: {
        where?: { workspace_id?: { eq?: Workspace.Id } };
      }) => Promise<unknown>;
    };
  };
};

/**
 * Builds a cached client double wired to `withFetchQuery` and
 * `withEnsureQueryData`.
 */
export function makeCachedWorkspaceListClient(
  options: Readonly<{
    clientName: string;
    makeKey: (workspaceId: Workspace.Id) => unknown[];
    fetchFn: (workspaceId: Workspace.Id) => Promise<unknown>;
  }>,
): CachedWorkspaceListClient {
  return {
    getClientName: () => {
      return options.clientName;
    },
    withCache: (queryClient: QueryClient) => {
      const readAll = (method: "fetchQuery" | "ensureQueryData") => {
        return async (filter?: {
          where?: { workspace_id?: { eq?: Workspace.Id } };
        }) => {
          const wsId = filter?.where?.workspace_id?.eq ?? WORKSPACE_1;
          const queryOptions = {
            queryKey: options.makeKey(wsId),
            queryFn: () => {
              return options.fetchFn(wsId);
            },
          };
          return method === "fetchQuery"
            ? await queryClient.fetchQuery(queryOptions)
            : await queryClient.ensureQueryData(queryOptions);
        };
      };
      return {
        withFetchQuery: () => {
          return { getAll: readAll("fetchQuery") };
        },
        withEnsureQueryData: () => {
          return { getAll: readAll("ensureQueryData") };
        },
      };
    },
  };
}

/**
 * Authorizes a location read, evicts any unowned entry, checks scope-verified
 * cache reuse, and otherwise fetches while asserting scope currency before
 * recording the query scope proof.
 */
export async function readScopedLocation(options: {
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
  keyKind?: "binding" | "found";
}): Promise<{ data: unknown; reused: boolean }> {
  const ticket = await LocationReadScope.authorizeDatasetRead({
    workspaceId: options.workspaceId,
    datasetId: options.datasetId,
  });
  const queryKey =
    ticket &&
    (options.keyKind === "found"
      ? getFoundKey(ticket.datasetId)
      : getBindingKey(ticket.datasetId));
  LocationReadScope.evictUnownedLocationEntry({
    queryClient: AvaQueryClient,
    queryKey,
    ticket,
  });
  const existing = AvaQueryClient.getQueryCache().find({ queryKey });
  const reused =
    existing !== undefined &&
    existing.state.status === "success" &&
    LocationReadScope.hasCurrentQueryScope({ query: existing, ticket });
  if (reused) {
    return { data: existing.state.data, reused: true };
  }
  const data = await AvaQueryClient.fetchQuery({
    queryKey,
    queryFn: async () => {
      const fetched = await locationTransportMock({
        userId: ticket.userId,
        workspaceId: ticket.workspaceId,
        datasetId: ticket.datasetId,
        platform: ticket.platform,
      });
      LocationReadScope.assertCurrent(ticket);
      return fetched;
    },
  });
  LocationReadScope.assertCurrent(ticket);
  const query = AvaQueryClient.getQueryCache().find({ queryKey })!;
  LocationReadScope.recordQueryScope({ query, ticket });
  return { data, reused: false };
}

/** Resets all mocks, caches, DuckDB coordinator state, and read scope state. */
export function resetLocationScopeIntegrationState(): void {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_1);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(FOREIGN_DATASET);

  waitForPlatformMock.mockResolvedValue("web" as Platform);
  getCurrentSessionMock.mockResolvedValue({ user: { id: USER_A } });
  fetchWorkspacesMock.mockResolvedValue([{ id: WORKSPACE_1 }]);
  fetchDatasetsMock.mockResolvedValue([{ id: DATASET_1 }]);
  fetchConceptsMock.mockResolvedValue([{ id: CONCEPT_1 }]);
  getConceptRelationPlansFromSqlMock.mockResolvedValue([]);
  getTableOrViewNamesMock.mockResolvedValue([DATASET_1]);
  dropTableViewAndFileMock.mockImplementation(
    async ({ tableOrViewName }: { tableOrViewName: string }) => {
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(tableOrViewName);
    },
  );
  runRawQueryMock.mockResolvedValue({ data: [{ ok: true }] });
  locationTransportMock.mockImplementation(
    async (params: { userId: string }) => {
      return { owner: params.userId };
    },
  );
}

/** Builds a cached `WorkspaceClient` mock backed by `fetchWorkspacesMock`. */
export function makeCachedWorkspaceClientMock(): Readonly<{
  getClientName: () => string;
  QueryKeys: Readonly<{ getWorkspacesOfCurrentUser: () => string[] }>;
  withCache: (queryClient: QueryClient) => Readonly<{
    withFetchQuery: () => Readonly<{
      getWorkspacesOfCurrentUser: () => Promise<unknown>;
    }>;
  }>;
}> {
  return {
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
  };
}
