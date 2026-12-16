import type {
  CrudModelSpec,
  ModelCrudClient,
  ServiceClient,
} from "@avandar/clients";
import type {
  AnyFunction,
  AnyFunctionWithReturn,
  AnyFunctionWithSignature,
} from "@avandar/utils";
import type {
  DefaultError,
  QueryClient,
  QueryKey,
} from "@query-hooks/core.types";
import type {
  UseMutationOptions,
  UseMutationResultTuple,
} from "@query-hooks/useMutation/useMutation";
import type {
  UseQueryOptions,
  UseQueryResultTuple,
} from "@query-hooks/useQuery/useQuery";
import type { ConditionalKeys, Simplify } from "type-fest";

/**
 * A union of all function names that have a *single* argument and
 * return a Promise. These functions are eligible to be wrapped in
 * `useQuery` or `useMutation` hooks.
 */
export type FnNameReturningPromise<T extends object> = Extract<
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Matches every one-argument async function; parameters are contravariant */
  ConditionalKeys<T, AnyFunctionWithSignature<[any], Promise<any>>>,
  string
>;

/** Get the first parameter of a function's array of parameters. */
export type ClientFnFirstParameter<
  Client extends ServiceClient,
  FnName extends keyof Client,
  Fn extends Client[FnName] = Client[FnName],
> = Fn extends AnyFunction
  ? undefined extends Parameters<Fn>[0]
    ? void | Parameters<Fn>[0]
    : Parameters<Fn>[0]
  : never;

type RefinedQueryOptions = Omit<UseQueryOptions, "queryFn" | "queryKey">;

/**
 * Helper type to generate the argument for a client's `useQuery` wrapper
 * function.
 */
export type UseClientQueryArg<
  Client extends ServiceClient,
  FnName extends keyof Client,
  ClientParam extends ClientFnFirstParameter<Client, FnName> =
    ClientFnFirstParameter<Client, FnName>,
> = [Exclude<ClientParam, void>] extends [never]
  ? { useQueryOptions?: RefinedQueryOptions } | void
  : undefined extends ClientParam
    ? Simplify<
        NonNullable<ClientParam> extends object
          ?
              | (NonNullable<ClientParam> & {
                  useQueryOptions?: RefinedQueryOptions;
                })
              | void
          :
              | ({ arg?: NonNullable<ClientParam> } & {
                  useQueryOptions?: RefinedQueryOptions;
                })
              | void
      >
    : ClientParam extends object
      ? ClientParam & { useQueryOptions?: RefinedQueryOptions }
      : { arg: ClientParam } & { useQueryOptions?: RefinedQueryOptions };

/**
 * Helper type to generate a function that returns a `QueryKey`
 * given a client function parameter.
 */
export type ClientQueryKeyBuilderFn<
  Client extends ServiceClient,
  FnName extends keyof Client,
> = (param: ClientFnFirstParameter<Client, FnName>) => QueryKey;

/** Public type for extra use client mutation args. */
export type ExtraUseClientMutationArgs = {
  /**
   * If this gets passed, the 'getAll' query of the client
   * will be invalidated after the mutation.
   *
   * Other specific queries can be invalidated by passing
   * `queriesToInvalidate` or `queryToInvalidate` options when
   * calling the `Client.use[Mutation]` function.
   */
  invalidateGetAllQuery?: boolean;
};

/** Public type for use query functions record. */
export type UseQueryFunctionsRecord<
  Client extends ServiceClient,
  QueryFnName extends FnNameReturningPromise<Client>,
> = {
  [
    QName in QueryFnName as `use${Capitalize<QName>}`
  ]: Client[QName] extends AnyFunctionWithReturn<Promise<infer Result>>
    ? (options: UseClientQueryArg<Client, QName>) => UseQueryResultTuple<Result>
    : never;
};

/** Public type for use mutation functions record. */
export type UseMutationFunctionsRecord<
  Client extends ServiceClient,
  MutationFnName extends FnNameReturningPromise<Client>,
> = {
  [
    MutName in MutationFnName as `use${Capitalize<MutName>}`
  ]: Client[MutName] extends AnyFunctionWithSignature<
    infer Params,
    Promise<infer Result>
  >
    ? (
        useMutationOptions?: Simplify<
          Omit<
            UseMutationOptions<Result, Params[0], DefaultError, unknown>,
            "mutationFn"
          > &
            ExtraUseClientMutationArgs
        >,
      ) => UseMutationResultTuple<Result, Params[0], DefaultError, unknown>
    : never;
};

/** Public type for query keys record. */
export type QueryKeysRecord<
  Client extends ServiceClient,
  QueryFnName extends FnNameReturningPromise<Client>,
> = {
  [QName in QueryFnName]: Client[QName] extends AnyFunctionWithReturn<
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Matches a client function whatever type its promise resolves to */
    Promise<any>
  >
    ? ClientQueryKeyBuilderFn<Client, QName>
    : never;
};

/** Public type for query fns record. */
export type QueryFnsRecord<
  Client extends ServiceClient,
  QueryFnName extends FnNameReturningPromise<Client>,
> = {
  [QName in QueryFnName]: Client[QName] extends AnyFunctionWithReturn<
    Promise<infer Result>
  >
    ? (options: ClientFnFirstParameter<Client, QName>) => Promise<Result>
    : never;
};

/**
 * Augments a CRUD Model Client instance with `use` hooks that call
 * `useQuery` or `useMutation` and return the appropriate types.
 * We only convert functions that return a Promise to a `use` hook.
 *
 * In addition, we also attach a `withQueryClient(queryClient)` function
 * that returns a new record of all the query functions, except they
 * will internally use the @tanstack/react-query `queryClient` to
 * fetch the data. This means it will automatically use the queryClient's
 * internal caching logic.
 */
export type WithQueryHooks<
  Client extends ServiceClient,
  QueryFnName extends FnNameReturningPromise<Client>,
  MutationFnName extends FnNameReturningPromise<Client>,
> = Client &
  UseQueryFunctionsRecord<Client, QueryFnName> &
  UseMutationFunctionsRecord<Client, MutationFnName> & {
    QueryKeys: QueryKeysRecord<Client, QueryFnName>;

    /**
     * Connects this client to the react-query `QueryClient` so that the
     * non-hook queries can use the query client's internal caching logic.
     *
     * This returns an object of `with[QueryClientFunctionName]` functions
     * that create new clients where all non-hook queries are wrapped in
     * the specified queryClient function.
     *
     * This is helpful so you can use your clients in a route's loader
     * and also in the React components, but have them use the same cache.
     *
     * **NOTE**: this function is only wrapping the query functions, not the
     * mutation functions.
     *
     * Examples:
     * ```ts
     *   await MyClient
     *     .withCache(queryClient)
     *     .withEnsureQueryData()
     *     .getAll();
     * ```
     *
     * The above will call `.getAll()`, but will wrap it in
     * `queryClient.ensureQueryData` so it can use react-query's caching logic.
     *
     * ```ts
     *   await MyClient
     *     .withCache(queryClient)
     *     .withFetchQuery()
     *     .getAll();
     * ```
     *
     * The above will call `.getAll()` but will wrap it in
     * `queryClient.fetchQuery` so it can use react-query's caching logic.
     *
     * @param queryClient The query client to use.
     * @returns A new client with query functions wrapped in
     *   `queryClient` methods.
     */
    withCache: (
      queryClient: QueryClient,
    ) => ClientWithCache<WithQueryHooks<Client, QueryFnName, MutationFnName>>;
  };

/** Public type for client with cache. */
export type ClientWithCache<
  ClientWithQueries extends WithQueryHooks<
    ServiceClient,
    FnNameReturningPromise<ServiceClient>,
    FnNameReturningPromise<ServiceClient>
  >,
> = ClientWithQueries & {
  /**
   * Return a new client with all query functions wrapped in
   * `queryClient.ensureQueryData()`.
   *
   * `ensureQueryData` will always return data if it exists
   * in the cache, even if the data is stale. Data will only
   * be refetched if the query does not exist in the cache.
   *
   * For a deeper explanation of how `ensureQueryData` works, see the
   * [Tanstack Query documentation](https://tanstack.com/query/v4/docs/reference/QueryClient#queryclientensurequerydata)
   */
  withEnsureQueryData: () => ClientWithQueries;

  /**
   * Return a new client with all query functions wrapped in
   * `queryClient.fetchQuery()`.
   *
   * `fetchQuery` will return data from the cache **only**
   * if the query has not been invalidated and the data is not
   * stale. Otherwise it will refetch.
   *
   * For a deeper explanation of how `fetchQuery` works, see the
   * [Tanstack Query documentation](https://tanstack.com/query/v4/docs/reference/QueryClient#queryclientfetchquery)
   */
  withFetchQuery: () => ClientWithQueries;
};

/**
 * A default list of query functions to turn into `use` hooks in a CRUD client.
 * They will wrap `useQuery`.
 */
export const DEFAULT_QUERY_FN_NAMES = [
  "getById",
  "getPage",
  "getAll",
  "getOne",
  "getCount",
] as const satisfies ReadonlyArray<
  FnNameReturningPromise<ModelCrudClient<CrudModelSpec>>
>;
/** Public type for default query fn name. */
export type DefaultQueryFnName = (typeof DEFAULT_QUERY_FN_NAMES)[number];

/**
 * A default list of mutation functions to turn into `use` hooks in a CRUD
 * client. They will wrap `useMutation`.
 */
export const DEFAULT_MUTATION_FN_NAMES = [
  "insert",
  "bulkInsert",
  "update",
  "delete",
  "bulkDelete",
] as const satisfies ReadonlyArray<
  FnNameReturningPromise<ModelCrudClient<CrudModelSpec>>
>;

/** Public type for default mutation fn name. */
export type DefaultMutationFnName = (typeof DEFAULT_MUTATION_FN_NAMES)[number];

/*
export type UsableModelCrudClient<
  // These args should be passed explicitly
  M extends CrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
  FullClient extends BaseModelCrudClient<M> &
    ExtendedQueriesClient &
    ExtendedMutationsClient = BaseModelCrudClient<M> &
    ExtendedQueriesClient &
    ExtendedMutationsClient,
> = WithLogger<
  WithQueryHooks<
    FullClient,
    Exclude<
      FnNameReturningPromise<FullClient>,
      DefaultMutationFnName | FnNameReturningPromise<ExtendedMutationsClient>
    >,
    Exclude<
      FnNameReturningPromise<FullClient>,
      DefaultQueryFnName | FnNameReturningPromise<ExtendedQueriesClient>
    >
  >
>;
*/
