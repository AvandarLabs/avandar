import {
  DEFAULT_MUTATION_FN_NAMES,
  DEFAULT_QUERY_FN_NAMES,
  withQueryHooks,
} from "@avandar/query-hooks";
import type { LocalModelCrudClient, ModelCrudClient } from "@avandar/clients";
import type {
  DefaultMutationFnName,
  DefaultQueryFnName,
  FnNameReturningPromise,
  WithQueryHooks,
} from "@avandar/query-hooks";

/**
 * A CRUD client of any model spec. `crudFunctions` is left out because its
 * function types only accept the exact spec they were made for.
 */
type AnyModelCrudClient =
  /* oxlint-disable typescript/no-explicit-any --
     Accepts a CRUD client of any model spec */
  | Omit<ModelCrudClient<any>, "crudFunctions">
  | Omit<LocalModelCrudClient<any>, "crudFunctions">;
/* oxlint-enable typescript/no-explicit-any */

/** Creates usable service client. */
export function createUsableServiceClient<
  Client extends AnyModelCrudClient,
  UseQueryFnName extends FnNameReturningPromise<Client>,
  UseMutationFnName extends FnNameReturningPromise<Client>,
>(
  model: Client,
  {
    queryFns = [],
    mutationFns = [],
  }: {
    queryFns?: readonly UseQueryFnName[];
    mutationFns?: readonly UseMutationFnName[];
  } = {},
): WithQueryHooks<
  Client,
  Extract<UseQueryFnName | DefaultQueryFnName, FnNameReturningPromise<Client>>,
  Extract<
    UseMutationFnName | DefaultMutationFnName,
    FnNameReturningPromise<Client>
  >
> {
  return withQueryHooks(model, {
    queryFns: [...DEFAULT_QUERY_FN_NAMES, ...queryFns] as Array<
      Extract<
        UseQueryFnName | DefaultQueryFnName,
        FnNameReturningPromise<Client>
      >
    >,
    mutationFns: [...DEFAULT_MUTATION_FN_NAMES, ...mutationFns] as Array<
      Extract<
        UseMutationFnName | DefaultMutationFnName,
        FnNameReturningPromise<Client>
      >
    >,
  });
}
