import { isDevBuild } from "@query-hooks/isDevBuild";
import { useAvaQueryErrorReporter } from "@query-hooks/useAvaQueryErrorReporter";
import {
  useMutation as tanstackUseMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  DefaultError,
  QueryKey,
  UseMutateAsyncFunction as TanstackUseMutateAsyncFunction,
  UseMutateFunction as TanstackUseMutateFunction,
  UseMutationOptions as TanstackUseMutationOptions,
  UseMutationResult as TanstackUseMutationResult,
} from "@tanstack/react-query";
import type { Simplify } from "type-fest";

/** Result returned by use mutation. */
export type UseMutationResult<
  TData = unknown,
  TFnVariables = unknown,
  TError = DefaultError,
  TContext = unknown,
> = TanstackUseMutationResult<TData, TError, TFnVariables, TContext>;

/** Public type for use mutate function. */
export type UseMutateFunction<
  TData = unknown,
  TFnVariables = void,
  TError = DefaultError,
  TContext = unknown,
> = TanstackUseMutateFunction<TData, TError, TFnVariables, TContext> & {
  async: TanstackUseMutateAsyncFunction<TData, TError, TFnVariables, TContext>;
};

/** Inputs accepted by use mutation. */
export type UseMutationOptions<
  TData = unknown,
  TFnVariables = void,
  TError = DefaultError,
  TContext = unknown,
> = TanstackUseMutationOptions<TData, TError, TFnVariables, TContext> & {
  /** Invalidate the specified query after the mutation is successful. */
  queryToInvalidate?: QueryKey;

  /**
   * Invalidate the specified queries after the mutation is successful.
   * If this is set, it takes precedence over the singular `queryToInvalidate`
   */
  queriesToInvalidate?: readonly QueryKey[];

  /** Refetch the specified query after the mutation is successful. */
  queryToRefetch?: QueryKey;

  /**
   * Refetch the specified queries after the mutation is successful.
   * If this is set, it takes precedence over the singular `queryToRefetch`
   */
  queriesToRefetch?: readonly QueryKey[];
};

/** Public type for use mutation result tuple. */
export type UseMutationResultTuple<
  TData = unknown,
  TFnVariables = void,
  TError = DefaultError,
  TContext = unknown,
> = [
  doMutationFn: UseMutateFunction<TData, TFnVariables, TError, TContext>,
  isMutatePending: boolean,
  useMutateResultObj: UseMutationResult<TData, TFnVariables, TError, TContext>,
];

function _invalidateAndRefetchQueries({
  queryClient,
  options,
}: {
  queryClient: ReturnType<typeof useQueryClient>;
  options: Readonly<
    Pick<
      UseMutationOptions,
      | "queriesToInvalidate"
      | "queryToInvalidate"
      | "queriesToRefetch"
      | "queryToRefetch"
    >
  >;
}): void {
  const {
    queriesToInvalidate,
    queryToInvalidate,
    queriesToRefetch,
    queryToRefetch,
  } = options;
  if (queriesToInvalidate) {
    queriesToInvalidate.forEach((queryKey) => {
      queryClient.invalidateQueries({ queryKey });
    });
  } else if (queryToInvalidate) {
    queryClient.invalidateQueries({ queryKey: queryToInvalidate });
  }
  if (queriesToRefetch) {
    queriesToRefetch.forEach((queryKey) => {
      queryClient.refetchQueries({ queryKey });
    });
  } else if (queryToRefetch) {
    queryClient.refetchQueries({ queryKey: queryToRefetch });
  }
}

type DefaultMutationErrorLabels = Readonly<{
  devTitle: string;
  unknownErrorMessage: string;
  fallbackTitle: string;
  fallbackMessage: string;
}>;

function _reportDefaultMutationError({
  reportError,
  error,
  labels,
}: {
  reportError: ReturnType<typeof useAvaQueryErrorReporter>;
  error: unknown;
  labels: DefaultMutationErrorLabels;
}): void {
  const errorMessage =
    error instanceof Error ? error.message : labels.unknownErrorMessage;
  if (isDevBuild()) {
    reportError({
      title: labels.devTitle,
      message: errorMessage,
      cause: error,
    });
    return;
  }
  reportError({
    title: labels.fallbackTitle,
    message: labels.fallbackMessage,
    cause: error,
  });
}

/** Copy for the error notification shown when a mutation has no `onError`. */
const DEFAULT_MUTATION_ERROR_LABELS = {
  devTitle: "Error!",
  unknownErrorMessage: "Unknown error encountered",
  fallbackTitle: "An unexpected error occurred",
  fallbackMessage: "Please contact support for assistance.",
};

/**
 * A wrapper around Tanstack's useMutation that provides a more convenient
 * tuple of [doMutationFn, isMutatePending, useMutateResultObj] as the
 * return value.
 * @param options - The options for the mutation. These are the same as
 * Tanstack's useMutation options.
 * @returns A `useMutation` result object.
 */
export function useMutation<
  TData = unknown,
  TFnVariables = void,
  TError = DefaultError,
  TContext = unknown,
>(
  options: Simplify<UseMutationOptions<TData, TFnVariables, TError, TContext>>,
): UseMutationResultTuple<TData, TFnVariables, TError, TContext> {
  const queryClient = useQueryClient();
  const reportError = useAvaQueryErrorReporter();
  const mutationObj = tanstackUseMutation(
    {
      ...options,
      onSuccess: (data, variables, onMutateResult, context) => {
        _invalidateAndRefetchQueries({ queryClient, options });
        options.onSuccess?.(data, variables, onMutateResult, context);
      },
      onError: (error, variables, onMutateResult, context) => {
        if (options.onError) {
          options.onError(error, variables, onMutateResult, context);
          return;
        }
        _reportDefaultMutationError({
          reportError,
          error,
          labels: DEFAULT_MUTATION_ERROR_LABELS,
        });
      },
    },
    queryClient,
  );

  /* oxlint-disable-next-line typescript/no-explicit-any --
     Attaches `async` to React Query's `mutate`, whose type lacks it */
  (mutationObj.mutate as any).async = mutationObj.mutateAsync;

  return [
    mutationObj.mutate as UseMutateFunction<
      TData,
      TFnVariables,
      TError,
      TContext
    >,
    mutationObj.isPending,
    mutationObj,
  ];
}
