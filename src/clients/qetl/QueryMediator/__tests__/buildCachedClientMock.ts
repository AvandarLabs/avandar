import type { QueryClient } from "@tanstack/react-query";

type QueryCache = Pick<QueryClient, "ensureQueryData" | "fetchQuery">;
type MockQueryFn = (params?: unknown) => Promise<unknown>;
type WrappedQueryMethods = Record<
  string,
  (params?: unknown) => Promise<unknown>
>;

type CachedQueryRead = (
  options: Readonly<{
    queryKey: readonly unknown[];
    queryFn: () => Promise<unknown>;
  }>,
) => Promise<unknown>;

type CachedClientMock<Methods extends Record<string, MockQueryFn>> = Methods & {
  QueryKeys: Record<string, (params?: unknown) => readonly unknown[]>;
  withCache: (queryClient: QueryCache) => {
    withEnsureQueryData: () => WrappedQueryMethods;
    withFetchQuery: () => WrappedQueryMethods;
  };
};

/**
 * A key with no params is a prefix of every key of the method, as in the app.
 */
function _makeQueryKey(
  options: Readonly<{
    clientName: string;
    methodName: string;
    params: unknown;
  }>,
): readonly unknown[] {
  const { clientName, methodName, params } = options;
  return params === undefined
    ? [clientName, methodName]
    : [clientName, methodName, params];
}

function _wrapCachedMethods(
  options: Readonly<{
    clientName: string;
    methods: Readonly<Record<string, MockQueryFn>>;
    read: CachedQueryRead;
  }>,
): WrappedQueryMethods {
  return Object.fromEntries(
    Object.entries(options.methods).map(([methodName, fn]) => {
      return [
        methodName,
        (params?: unknown) => {
          return options.read({
            queryKey: _makeQueryKey({
              clientName: options.clientName,
              methodName,
              params,
            }),
            queryFn: () => {
              return fn(params);
            },
          });
        },
      ] as const;
    }),
  );
}

/**
 * Builds a TanStack Query-backed client test double exposing direct methods,
 * `QueryKeys`, and `withCache(...).withEnsureQueryData()` / `withFetchQuery()`.
 *
 * Used by `locationColumnsOnLoad` integration tests and fixtures to exercise
 * real `AvaQueryClient` caching against controlled mock fetchers.
 */
export function buildCachedClientMock<
  Methods extends Record<string, MockQueryFn>,
>(
  options: Readonly<{ clientName: string; methods: Methods }>,
): CachedClientMock<Methods> {
  const { clientName, methods } = options;
  return {
    ...methods,
    QueryKeys: Object.fromEntries(
      Object.keys(methods).map((methodName) => {
        return [
          methodName,
          (params?: unknown) => {
            return _makeQueryKey({ clientName, methodName, params });
          },
        ] as const;
      }),
    ),
    withCache: (queryClient: QueryCache) => {
      return {
        withEnsureQueryData: () => {
          return _wrapCachedMethods({
            clientName,
            methods,
            read: (queryOptions) => {
              return queryClient.ensureQueryData(queryOptions);
            },
          });
        },
        withFetchQuery: () => {
          return _wrapCachedMethods({
            clientName,
            methods,
            read: (queryOptions) => {
              return queryClient.fetchQuery(queryOptions);
            },
          });
        },
      };
    },
  };
}
