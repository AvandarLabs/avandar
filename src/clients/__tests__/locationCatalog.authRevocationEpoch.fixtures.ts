/**
 * Pure test doubles and cache/assertion helpers for workspace auth revocation
 * epoch integration tests. Imports no app singletons so `vi.mock` factories
 * can import it without circular module initialization.
 */

import { QueryClient } from "@tanstack/react-query";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import type { RaceSettlement } from "@/clients/__tests__/locationCatalog.authCancel.fixtures";

/** Creates a `QueryClient` matching `AvaQueryClient`'s online cache policy. */
export function createAuthRevocationQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 6 * 60 * 1000,
        gcTime: 5 * 60 * 1000,
        networkMode: "offlineFirst",
        refetchOnReconnect: false,
        retry: false,
      },
    },
  });
}

function _buildFetchQueryMethods(
  options: Readonly<{
    qc: QueryClient;
    prefix: string;
    fetchAll: (params: unknown) => Promise<unknown>;
    fetchById?: (params: unknown) => Promise<unknown>;
  }>,
) {
  const { qc, prefix, fetchAll, fetchById } = options;
  return {
    getAll: (params: unknown) => {
      return qc.fetchQuery({
        queryKey: [prefix, "getAll", params],
        queryFn: () => {
          return fetchAll(params);
        },
      });
    },
    getById: (params: unknown) => {
      return qc.fetchQuery({
        queryKey: [prefix, "getById", params],
        queryFn: () => {
          return fetchById?.(params);
        },
      });
    },
  };
}

type CachedListClientDouble = {
  getById?: (params: unknown) => Promise<unknown>;
  QueryKeys: {
    getAll: (params: unknown) => [string, "getAll", unknown];
    getById: (params: unknown) => [string, "getById", unknown];
  };
  withCache: (qc: QueryClient) => {
    withFetchQuery: () => {
      getAll: (params: unknown) => Promise<unknown>;
      getById: (params: unknown) => Promise<unknown>;
    };
    withEnsureQueryData: () => {
      getAll: (params: unknown) => Promise<unknown>;
    };
  };
};

type WorkspaceClientDouble = {
  QueryKeys: {
    getWorkspacesOfCurrentUser: () => string[];
  };
  withCache: (qc: QueryClient) => {
    withFetchQuery: () => {
      getWorkspacesOfCurrentUser: () => Promise<unknown>;
    };
  };
};

type QueryMediatorFactoryDouble = {
  create: (
    name: string,
    options: { state: Record<string, unknown> },
  ) => { runQuery: () => Promise<{ data: unknown[] }> };
};

/** Builds a cached client double with `getAll` and optional `getById`. */
export function createCachedListClientDouble(
  options: Readonly<{
    prefix: string;
    fetchAll: (params: unknown) => Promise<unknown>;
    fetchById?: (params: unknown) => Promise<unknown>;
  }>,
): CachedListClientDouble {
  const { prefix, fetchAll, fetchById } = options;
  return {
    ...(fetchById !== undefined ? { getById: fetchById } : {}),
    QueryKeys: {
      getAll: (params: unknown) => {
        return [prefix, "getAll", params];
      },
      getById: (params: unknown) => {
        return [prefix, "getById", params];
      },
    },
    withCache: (qc: QueryClient) => {
      return {
        withFetchQuery: () => {
          return _buildFetchQueryMethods({ qc, prefix, fetchAll, fetchById });
        },
        withEnsureQueryData: () => {
          return {
            getAll: (params: unknown) => {
              return qc.ensureQueryData({
                queryKey: [prefix, "getAll", params],
                queryFn: () => {
                  return fetchAll(params);
                },
              });
            },
          };
        },
      };
    },
  };
}

/** Builds a cached `WorkspaceClient` double backed by `fetchWorkspaces`. */
export function createWorkspaceClientDouble(
  fetchWorkspaces: () => Promise<unknown>,
): WorkspaceClientDouble {
  const key = ["WorkspaceClient", "getWorkspacesOfCurrentUser"];
  return {
    QueryKeys: {
      getWorkspacesOfCurrentUser: () => {
        return key;
      },
    },
    withCache: (qc: QueryClient) => {
      return {
        withFetchQuery: () => {
          return {
            getWorkspacesOfCurrentUser: () => {
              return qc.fetchQuery({
                queryKey: key,
                queryFn: fetchWorkspaces,
              });
            },
          };
        },
      };
    },
  };
}

/** Resolves immediately to the web platform for test mocks. */
export async function waitForWebPlatform(): Promise<"web"> {
  return "web";
}

/** Builds a `QueryMediatorFactory` test double capturing created state. */
export function createQueryMediatorDouble(
  onCreate: (state: Record<string, unknown>) => void,
): QueryMediatorFactoryDouble {
  return {
    create: (_name: string, options: { state: Record<string, unknown> }) => {
      onCreate(options.state);
      return {
        runQuery: async () => {
          return { data: [] };
        },
      };
    },
  };
}

/** Seeds a warm cache entry and marks it invalidated without refetching. */
export async function seedInvalidatedQuery(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: readonly unknown[];
    data: unknown;
  }>,
): Promise<void> {
  options.queryClient.setQueryData(options.queryKey, options.data);
  await options.queryClient.invalidateQueries({
    queryKey: options.queryKey,
    refetchType: "none",
  });
}

/** Extracts a scope error code or mismatch label from `settled`. */
export function getScopeErrorCodeFromSettlement(
  settled: RaceSettlement,
): string {
  if (settled.outcome !== "rejected") {
    return settled.outcome;
  }
  if (settled.error instanceof LocationReadScopeError) {
    return settled.error.code;
  }
  return settled.error instanceof Error
    ? settled.error.name
    : String(settled.error);
}
