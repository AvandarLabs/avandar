import { withSupabaseClient } from "@clients/mixins/withSupabaseClient.ts";
import { createModelCrudClient } from "@clients/ModelCrudClient/createModelCrudClient.ts";
import { createSupabaseCrudFunctions } from "@clients/SupabaseCrudClient/createSupabaseCrudFunctions.ts";
import type { ILogger } from "@avandar/logger";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type { ClientReturningOnlyPromises } from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type {
  AnySupabaseCrudModelSpec,
  SupabaseCrudClient,
} from "@clients/SupabaseCrudClient/SupabaseCrudClient.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmptyObject } from "type-fest";

type CreateSupabaseCrudClientOptions<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises,
  ExtendedMutationsClient extends ClientReturningOnlyPromises,
> = {
  modelName: M["modelName"];
  tableName: M["tableName"];

  /**
   * A registry of parsers for converting between model variants and
   * database variants.
   */
  parsers: ModelCrudParserRegistry<M>;
  dbTablePrimaryKey: M["dbTablePrimaryKey"];

  /**
   * Additional query functions to add to the client. These functions
   * will get wrapped in `useQuery` hooks.
   */
  queries?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedQueriesClient;

  /**
   * Additional mutation functions to add to the client. These functions
   * will get wrapped in `useMutation` hooks.
   */
  mutations?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedMutationsClient;

  /**
   * The database client to use for interacting with Supabase.
   * Defaults to our global `AvaSupabase`.
   * We override this when we want to test or seed data with an admin client.
   */
  dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
};

/**
 * Creates a CRUD client for a model backed by a Supabase table.
 * Use it, for example, when defining a reusable client for a table-backed
 * model.
 */
export function createSupabaseCrudClient<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  options: CreateSupabaseCrudClientOptions<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >,
): SupabaseCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const {
    modelName,
    tableName,
    parsers,
    dbTablePrimaryKey,
    queries,
    mutations,
    dbClient,
  } = options;

  const modelClient = createModelCrudClient({
    modelName,
    parsers,
    additionalQueries: (config) => {
      return (queries?.({ ...config, dbClient, parsers }) ??
        {}) as ExtendedQueriesClient;
    },
    additionalMutations: (config) => {
      return (mutations?.({ ...config, dbClient, parsers }) ??
        {}) as ExtendedMutationsClient;
    },
    crudFunctions: createSupabaseCrudFunctions<M>({
      tableName,
      dbTablePrimaryKey,
      dbClient,
    }),
  });

  /* oxlint-disable-next-line avandar/no-double-assertion --
     The mixin's Module type does not declare the parsers and CRUD members that
     SupabaseCrudClient adds at runtime, so TypeScript cannot relate the two. */
  return modelClient.mixin(
    withSupabaseClient(dbClient),
  ) as unknown as SupabaseCrudClient<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >;
}
