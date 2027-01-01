/**
 * Zero-app-import TanStack Query client mock builders for `vi.mock` factories
 * in `locationCatalog` integration tests.
 */

import type { QueryClient } from "@tanstack/react-query";

/** Builds a cached `WorkspaceClient` mock backed by `fetchWorkspaces`. */
export function createCachedWorkspaceClientMock(
  fetchWorkspaces: () => Promise<unknown>,
): Readonly<{
  QueryKeys: Readonly<{ getWorkspacesOfCurrentUser: () => string[] }>;
  withCache: (qc: QueryClient) => Readonly<{
    withFetchQuery: () => Readonly<{
      getWorkspacesOfCurrentUser: () => Promise<unknown>;
    }>;
  }>;
}> {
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
              return qc.fetchQuery({ queryKey: key, queryFn: fetchWorkspaces });
            },
          };
        },
      };
    },
  };
}

/** Builds a cached `DatasetClient` mock backed by `fetchDatasets`. */
export function createCachedDatasetClientMock(
  fetchDatasets: (params: unknown) => Promise<unknown>,
): Readonly<{
  QueryKeys: Readonly<{ getAll: (params: unknown) => unknown[] }>;
  withCache: (qc: QueryClient) => Readonly<{
    withFetchQuery: () => Readonly<{
      getAll: (params: unknown) => Promise<unknown>;
    }>;
  }>;
}> {
  return {
    QueryKeys: {
      getAll: (params: unknown) => {
        return ["DatasetClient", "getAll", params];
      },
    },
    withCache: (qc: QueryClient) => {
      return {
        withFetchQuery: () => {
          return {
            getAll: (params: unknown) => {
              return qc.fetchQuery({
                queryKey: ["DatasetClient", "getAll", params],
                queryFn: () => {
                  return fetchDatasets(params);
                },
              });
            },
          };
        },
      };
    },
  };
}
