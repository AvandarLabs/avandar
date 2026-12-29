import type { QueryClient } from "@tanstack/react-query";

type QueryCache = Pick<QueryClient, "ensureQueryData" | "fetchQuery">;
type MockQueryFn = (params?: unknown) => Promise<unknown>;
type WrappedQueryMethods = Record<
  string,
  (params?: unknown) => Promise<unknown>
>;

type CachedClientMock<Methods extends Record<string, MockQueryFn>> = Methods & {
  QueryKeys: Record<string, (params?: unknown) => readonly unknown[]>;
  withCache: (queryClient: QueryCache) => {
    withEnsureQueryData: () => WrappedQueryMethods;
    withFetchQuery: () => WrappedQueryMethods;
  };
};

function _wrapCachedMethods(
  options: Readonly<{
    clientName: string;
    methods: Readonly<Record<string, MockQueryFn>>;
    read: QueryCache["fetchQuery"];
  }>,
): WrappedQueryMethods {
  return Object.fromEntries(
    Object.entries(options.methods).map(([methodName, fn]) => {
      return [
        methodName,
        (params?: unknown) => {
          return options.read({
            queryKey: [options.clientName, methodName, params],
            queryFn: () => {
              return fn(params);
            },
          });
        },
      ];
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
            return [clientName, methodName, params];
          },
        ];
      }),
    ),
    withCache: (queryClient: QueryCache) => {
      return {
        withEnsureQueryData: () => {
          const read = queryClient.ensureQueryData.bind(queryClient);
          return _wrapCachedMethods({ clientName, methods, read });
        },
        withFetchQuery: () => {
          const read = queryClient.fetchQuery.bind(queryClient);
          return _wrapCachedMethods({ clientName, methods, read });
        },
      };
    },
  };
}
