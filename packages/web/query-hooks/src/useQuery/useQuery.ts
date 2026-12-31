import { isDevBuild } from "@query-hooks/isDevBuild";
import { useAvaQueryErrorReporter } from "@query-hooks/useAvaQueryErrorReporter";
import { useQuery as tanstackUseQuery } from "@tanstack/react-query";
import type {
  DefaultError,
  QueryFunction,
  QueryFunctionContext,
  QueryKey,
  UseQueryOptions as TanstackUseQueryOptions,
  UseQueryResult as TanstackUseQueryResult,
} from "@tanstack/react-query";
import type { Merge } from "type-fest";

/** Result returned by use query. */
export type UseQueryResult<TData> = TanstackUseQueryResult<TData, DefaultError>;
/** Inputs accepted by use query. */
export type UseQueryOptions<
  TQueryFnData = unknown,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> = Merge<
  TanstackUseQueryOptions<TQueryFnData, DefaultError, TData, TQueryKey>,
  {
    queryFn: QueryFunction<TQueryFnData, TQueryKey>;

    /**
     * When set, the previous data will be used as the placeholder data.
     * So if the query is being re-fetched, the previous data will be returned
     * until the query finishes, rather than returning `undefined`.
     *
     * This is the equivalent of passing the useQuery option:
     *
     * ```ts
     * placeholderData: (prevValue) => prevValue;
     * ```
     */
    usePreviousDataAsPlaceholder?: boolean;
  }
>;

/** A tuple containing [data, `isLoading` state, the query result object]. */
export type UseQueryResultTuple<TData> = [
  data: undefined | TData,
  isLoading: boolean,
  queryResult: TanstackUseQueryResult<TData, DefaultError>,
];

/**
 * A wrapper around Tanstack's useQuery that provides additional error handling.
 * @param options - The options for the query. These are the same as Tanstack's
 * useQuery options.
 * @returns A `useQuery` result object.
 */
export function useQuery<
  TQueryFnData = unknown,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UseQueryOptions<TQueryFnData, TData, TQueryKey>,
): UseQueryResultTuple<TData> {
  const reportError = useAvaQueryErrorReporter();
  const { queryFn, ...queryOptions } = options;
  const queryResult = tanstackUseQuery({
    ...queryOptions,
    queryFn: async (context: QueryFunctionContext<TQueryKey>) => {
      try {
        const results = await queryFn(context);
        return results;
      } catch (error) {
        // TODO(jpsyx): create an AvandarError class that is able to
        // reformat the most common types of errors we can catch into
        // a common unified format. Such as handling ZodErrors.

        // Catch the error so we can handle and log it better
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error encountered";

        if (isDevBuild()) {
          // only report this to the app if we're in dev mode
          reportError({
            title: "Error!",
            message: errorMessage,
            cause: error,
          });
        }

        throw error;
      }
    },
    placeholderData:
      options.placeholderData ??
      (options.usePreviousDataAsPlaceholder
        ? (prevValue) => {
            return prevValue;
          }
        : undefined),
  });

  return [
    queryResult.data,
    queryResult.isLoading,
    queryResult,
  ] as UseQueryResultTuple<TData>;
}
