import {
  capitalize,
  excludeDeep,
  isEmptyObject,
  isFunction,
  isPlainObject,
  objectKeys,
  prefix,
} from "@avandar/utils";
import { useMutation } from "@query-hooks/useMutation/useMutation";
import { useQuery } from "@query-hooks/useQuery/useQuery";
import { createWithCacheFn } from "@query-hooks/withQueryHooks/createWithCacheFn";
import type { ServiceClient } from "@avandar/clients";
import type { AnyFunction } from "@avandar/utils";
import type { DefaultError, QueryKey } from "@query-hooks/core.types";
import type { UseMutationOptions } from "@query-hooks/useMutation/useMutation";
import type {
  ClientFnFirstParameter,
  ExtraUseClientMutationArgs,
  FnNameReturningPromise,
  QueryKeysRecord,
  UseClientQueryArg,
  UseMutationFunctionsRecord,
  UseQueryFunctionsRecord,
  WithQueryHooks,
} from "@query-hooks/withQueryHooks/withQueryHooks.types";

function _isSingletonObject(arg: unknown): arg is { arg: unknown } {
  return isPlainObject(arg) && "arg" in arg && objectKeys(arg).length === 1;
}

type ClientFnReturnType<
  Client extends ServiceClient,
  FnName extends keyof Client,
> = Client[FnName] extends AnyFunction ? ReturnType<Client[FnName]> : never;

function _makeQueryKey<
  Client extends ServiceClient,
  FnName extends keyof Client,
>({
  client,
  queryFnName,
  params,
}: {
  client: Client;
  queryFnName: FnName;
  params: ClientFnFirstParameter<Client, FnName>;
}): QueryKey {
  if (
    params === undefined ||
    (typeof params === "object" && isEmptyObject(params))
  ) {
    return [client.getClientName(), queryFnName];
  }
  // Exclude functions from params so keys stay serializable.
  const newParams = excludeDeep(params, isFunction);
  return [client.getClientName(), queryFnName, newParams];
}

function _buildUseClientQuery<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
>({
  boundClientFunction,
  queryKeyBuilder,
}: {
  boundClientFunction: AnyFunction;
  queryKeyBuilder: (
    param: ClientFnFirstParameter<Client, UseQueryFnName>,
  ) => QueryKey;
}) {
  const useClientQuery = (
    options: UseClientQueryArg<Client, UseQueryFnName>,
  ) => {
    const { useQueryOptions, ...clientFnParamsObj } = isPlainObject(options)
      ? options
      : { useQueryOptions: undefined };
    const clientFnParam = (
      _isSingletonObject(clientFnParamsObj)
        ? clientFnParamsObj.arg
        : objectKeys(clientFnParamsObj).length === 0
          ? undefined
          : clientFnParamsObj
    ) as ClientFnFirstParameter<Client, UseQueryFnName>;
    return useQuery({
      queryKey: queryKeyBuilder(clientFnParam),
      queryFn: async () => {
        return boundClientFunction(clientFnParam);
      },
      ...(isPlainObject(useQueryOptions) ? useQueryOptions : undefined),
    });
  };
  return useClientQuery;
}

function _buildQueryHooksAndKeys<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
>({
  client,
  callableQueryFnNames,
}: {
  client: Client;
  callableQueryFnNames: readonly UseQueryFnName[];
}): {
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
  useQueryFnsRecord: UseQueryFunctionsRecord<Client, UseQueryFnName>;
} {
  const queryKeyBuilders = {} as QueryKeysRecord<Client, UseQueryFnName>;
  const useQueryFnsRecord = {} as UseQueryFunctionsRecord<
    Client,
    UseQueryFnName
  >;
  callableQueryFnNames.forEach((queryFnName) => {
    const clientFunction = client[queryFnName];
    if (typeof clientFunction !== "function") {
      return;
    }
    const boundClientFunction = (clientFunction as AnyFunction).bind(client);
    const queryKeyBuilder = (
      param: ClientFnFirstParameter<Client, UseQueryFnName>,
    ) => {
      return _makeQueryKey({ client, queryFnName, params: param });
    };
    // @ts-expect-error This is safe
    queryKeyBuilders[queryFnName] = queryKeyBuilder;
    // @ts-expect-error This is safe
    useQueryFnsRecord[prefix("use", capitalize(queryFnName))] =
      _buildUseClientQuery<Client, UseQueryFnName>({
        boundClientFunction,
        queryKeyBuilder,
      });
  });
  return { queryKeyBuilders, useQueryFnsRecord };
}

function _buildInvalidationKeys<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
>({
  queryKeyBuilders,
  options,
}: {
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
  options: Readonly<{
    invalidateGetAllQuery?: boolean;
    queryToInvalidate?: QueryKey;
    queriesToInvalidate?: readonly QueryKey[];
  }>;
}): readonly QueryKey[] | undefined {
  const singletonQuery = options.queryToInvalidate
    ? [options.queryToInvalidate]
    : undefined;
  const baseKeys = options.queriesToInvalidate ?? singletonQuery ?? undefined;
  if (
    options.invalidateGetAllQuery &&
    "getAll" in queryKeyBuilders &&
    typeof queryKeyBuilders["getAll"] === "function"
  ) {
    return [...(baseKeys ?? []), queryKeyBuilders["getAll"]()];
  }
  return baseKeys;
}

/**
 * The options a client mutation hook accepts, without the `mutationFn` it
 * supplies.
 */
type _UseClientMutationOptions<
  Client extends ServiceClient,
  UseMutationFnName extends FnNameReturningPromise<Client>,
> = Omit<
  UseMutationOptions<
    ClientFnReturnType<Client, UseMutationFnName>,
    ClientFnFirstParameter<Client, UseMutationFnName>,
    DefaultError,
    unknown
  >,
  "mutationFn"
> &
  ExtraUseClientMutationArgs;

function _buildUseClientMutation<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>({
  boundClientFunction,
  queryKeyBuilders,
}: {
  boundClientFunction: AnyFunction;
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
}) {
  const useClientMutation = (
    useMutationOptions?: _UseClientMutationOptions<Client, UseMutationFnName>,
  ) => {
    const {
      invalidateGetAllQuery,
      queryToInvalidate,
      queriesToInvalidate,
      ...moreOptions
    } = useMutationOptions ?? {};
    const newQueriesToInvalidate = _buildInvalidationKeys({
      queryKeyBuilders,
      options: {
        invalidateGetAllQuery,
        queryToInvalidate,
        queriesToInvalidate,
      },
    });
    // Disables `react-doctor/query-mutation-missing-invalidation`.
    // This wrapper performs invalidation via `queriesToInvalidate` above.
    // react-doctor-disable-next-line
    return useMutation({
      mutationFn: async (
        params: ClientFnFirstParameter<Client, UseMutationFnName>,
      ): Promise<ClientFnReturnType<Client, UseMutationFnName>> => {
        return boundClientFunction(params);
      },
      queriesToInvalidate: newQueriesToInvalidate,
      ...moreOptions,
    });
  };
  return useClientMutation;
}

function _buildMutationHooksRecord<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>({
  client,
  mutationFns,
  queryKeyBuilders,
}: {
  client: Client;
  mutationFns: readonly UseMutationFnName[];
  queryKeyBuilders: QueryKeysRecord<Client, UseQueryFnName>;
}): UseMutationFunctionsRecord<Client, UseMutationFnName> {
  const useMutationFnsRecord = {} as UseMutationFunctionsRecord<
    Client,
    UseMutationFnName
  >;
  mutationFns.forEach((mutationFnName) => {
    const clientFunction = client[mutationFnName];
    if (typeof clientFunction !== "function") {
      return;
    }
    const boundClientFunction = (clientFunction as AnyFunction).bind(client);
    // @ts-expect-error This is safe
    useMutationFnsRecord[prefix("use", capitalize(mutationFnName))] =
      _buildUseClientMutation<Client, UseQueryFnName, UseMutationFnName>({
        boundClientFunction,
        queryKeyBuilders,
      });
  });
  return useMutationFnsRecord;
}

function _getCallableQueryFnNames<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
>({
  client,
  queryFns,
}: {
  client: Client;
  queryFns: readonly UseQueryFnName[];
}): UseQueryFnName[] {
  return queryFns.filter((queryFnName) => {
    return (
      queryFnName in client &&
      typeof client[queryFnName as UseQueryFnName] === "function"
    );
  });
}

// TODO(jpsyx): this should become a mixin in the @modules, @clients, or
// some other package
/**
 * Augments an object with `use` hooks that wrap any specified functions
 * with `useQuery` or `useMutation`. This hook is intended to augment clients
 * whose functions return promises, such as those that interact with an API,
 * such as a database or a REST API.
 *
 * @param client The client to add query hooks to.
 * @param options.queryFns The query functions to add hooks for.
 * @param options.mutationFns The mutation functions to add hooks for.
 *   Mutations do not invalidate any queries by default.
 *   You can pass the `invalidateGetAllQuery` option to invalidate
 *   the 'getAll' query of the client after the mutation.
 *   Other specific queries can be invalidated by passing
 *   `queriesToInvalidate` or `queryToInvalidate` options when
 *   calling the `Client.use[Mutation]` function.
 * @returns The client with query hooks added.
 */
export function withQueryHooks<
  Client extends ServiceClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>(
  client: Client,
  {
    queryFns = [],
    mutationFns = [],
  }: {
    queryFns?: readonly UseQueryFnName[];
    mutationFns?: readonly UseMutationFnName[];
  } = {},
): WithQueryHooks<Client, UseQueryFnName, UseMutationFnName> {
  const callableQueryFnNames = _getCallableQueryFnNames({ client, queryFns });
  const { queryKeyBuilders, useQueryFnsRecord } = _buildQueryHooksAndKeys({
    client,
    callableQueryFnNames,
  });
  const useMutationFnsRecord = _buildMutationHooksRecord({
    client,
    mutationFns,
    queryKeyBuilders,
  });

  const returnClient: WithQueryHooks<
    Client,
    UseQueryFnName,
    UseMutationFnName
  > = {
    ...client,
    ...useQueryFnsRecord,
    ...useMutationFnsRecord,
    QueryKeys: queryKeyBuilders,
    withCache: createWithCacheFn({
      client,
      callableQueryFnNames,
      queryKeyBuilders,
      getReturnClient: () => {
        return returnClient;
      },
    }),
  };

  return returnClient;
}
