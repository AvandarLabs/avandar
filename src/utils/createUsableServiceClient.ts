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

/** Creates usable service client. */
export function createUsableServiceClient<
  /* oxlint-disable typescript/no-explicit-any --
     Accepts a CRUD client of any model spec */
  Client extends ModelCrudClient<any> | LocalModelCrudClient<any>,
  /* oxlint-enable typescript/no-explicit-any */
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
