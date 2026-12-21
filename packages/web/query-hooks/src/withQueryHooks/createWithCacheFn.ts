import type { ServiceClient } from "@avandar/clients";
import type { AnyFunction } from "@avandar/utils";
import type { QueryClient } from "@query-hooks/core.types";
import type {
  ClientFnFirstParameter,
  ClientWithCache,
  FnNameReturningPromise,
  QueryFnsRecord,
  QueryKeysRecord,
  WithQueryHooks,
} from "@query-hooks/withQueryHooks/withQueryHooks.types";

type CreateCachedClientOptions<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
> = {
  client: Client;
  returnClient: WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>;
  callableQueryFnNames: readonly UseQueryFnName[];
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
  queryClient: QueryClient;
};

type BuildWrappedQueryFnsOptions<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
> = {
  client: Client;
  callableQueryFnNames: readonly UseQueryFnName[];
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
  queryClient: QueryClient;
  queryClientFnName: keyof QueryClient;
};

function _buildWrappedQueryFns<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
>({
  client,
  callableQueryFnNames,
  queryKeyBuilders,
  queryClient,
  queryClientFnName,
}: Readonly<
  BuildWrappedQueryFnsOptions<Client, UseQueryFnName>
>): QueryFnsRecord<Client, UseQueryFnName> {
  const wrappedQueries = {} as QueryFnsRecord<Client, UseQueryFnName>;
  callableQueryFnNames.forEach((queryFnName) => {
    const clientFunction = client[queryFnName];
    if (typeof clientFunction !== "function") {
      return;
    }
    const boundClientFunction = (clientFunction as AnyFunction).bind(client);
    // @ts-expect-error This is safe
    wrappedQueries[queryFnName] = async (
      params: ClientFnFirstParameter<Client, UseQueryFnName>,
    ) => {
      const queryClientFn = queryClient[queryClientFnName];
      if (typeof queryClientFn !== "function") {
        throw new Error(
          `QueryClient does not have a function named ${String(queryClientFnName)}`,
        );
      }
      const boundQueryClientFn = queryClientFn.bind(queryClient);
      // @ts-expect-error Assumes QueryClient fn expects { queryKey, queryFn }
      return boundQueryClientFn({
        queryKey: queryKeyBuilders[queryFnName](params),
        queryFn: () => {
          return boundClientFunction(params);
        },
      });
    };
  });
  return wrappedQueries;
}

function _createClientWithCache<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>(
  options: Readonly<
    CreateCachedClientOptions<Client, UseQueryFnName, UseMutationFnName>
  >,
): ClientWithCache<WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>> {
  const cachedByFnName = new Map<
    keyof QueryClient,
    ClientWithCache<WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>>
  >();

  const getWrappedQueryFns = (queryClientFnName: keyof QueryClient) => {
    const existing = cachedByFnName.get(queryClientFnName);
    if (existing) {
      return existing;
    }
    const wrappedQueries = _buildWrappedQueryFns({
      ...options,
      queryClientFnName,
    });
    const withQueryClientFn = { ...clientWithCache, ...wrappedQueries };
    cachedByFnName.set(queryClientFnName, withQueryClientFn);
    return withQueryClientFn;
  };

  const clientWithCache: ClientWithCache<
    WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>
  > = {
    ...options.returnClient,
    withEnsureQueryData: () => {
      return getWrappedQueryFns("ensureQueryData");
    },
    withFetchQuery: () => {
      return getWrappedQueryFns("fetchQuery");
    },
  };
  return clientWithCache;
}

/**
 * Creates the memoized `.withCache(queryClient)` method attached to a client
 * returned by `withQueryHooks`.
 */
export function createWithCacheFn<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>(
  options: Readonly<
    Omit<
      CreateCachedClientOptions<Client, UseQueryFnName, UseMutationFnName>,
      "queryClient" | "returnClient"
    > & {
      getReturnClient: () => WithQueryHooks<
        Client,
        UseQueryFnName,
        UseMutationFnName
      >;
    }
  >,
): (
  queryClient: QueryClient,
) => ClientWithCache<
  WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>
> {
  const cachedClientsLookup = new WeakMap<
    QueryClient,
    ClientWithCache<WithQueryHooks<Client, UseQueryFnName, UseMutationFnName>>
  >();
  return (queryClient: QueryClient) => {
    const existing = cachedClientsLookup.get(queryClient);
    if (existing) {
      return existing;
    }
    const clientWithCache = _createClientWithCache({
      client: options.client,
      returnClient: options.getReturnClient(),
      callableQueryFnNames: options.callableQueryFnNames,
      queryKeyBuilders: options.queryKeyBuilders,
      queryClient,
    });
    cachedClientsLookup.set(queryClient, clientWithCache);
    return clientWithCache;
  };
}
