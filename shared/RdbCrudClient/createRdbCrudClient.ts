import {
  createModelCrudClient,
  createSqliteCrudClient,
  createSupabaseCrudClient,
  withSupabaseClient,
} from "@avandar/clients";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform.ts";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport.ts";
import type { RdbCrudModelSpec } from "$/RdbCrudClient/RdbCrudClient.types.ts";
import type {
  AnySupabaseCrudModelSpec,
  ClientReturningOnlyPromises,
  SupabaseCrudClient,
} from "@avandar/clients";
import type { EmptyObject } from "type-fest";

type RdbCrudFunctions<M extends AnySupabaseCrudModelSpec> = SupabaseCrudClient<
  M,
  EmptyObject,
  EmptyObject
>["crudFunctions"];

/**
 * Builds a function that waits for the page's platform and returns the CRUD
 * functions of its backend: SQLite in the desktop shell, REST on web.
 */
function _createBackendGetter<M extends AnySupabaseCrudModelSpec>(
  modelSpec: Readonly<RdbCrudModelSpec<M>>,
): () => Promise<RdbCrudFunctions<M>> {
  const { modelName, tableName, parsers, dbTablePrimaryKey } = modelSpec;
  const options = {
    modelName,
    tableName,
    parsers,
    dbTablePrimaryKey,
    dbClient: AvaSupabase.db(),
  };
  const supabaseClient = createSupabaseCrudClient<M>(options);
  const sqliteClient = createSqliteCrudClient<M>({
    ...options,
    sqliteTransport: ipcSqliteTransport,
  });
  return async () => {
    return (await waitForPlatform()) === "desktop"
      ? sqliteClient.crudFunctions
      : supabaseClient.crudFunctions;
  };
}

/** Builds CRUD functions that ask for their backend on every call. */
function _createPlatformCrudFunctions<M extends AnySupabaseCrudModelSpec>(
  getBackend: () => Promise<RdbCrudFunctions<M>>,
): RdbCrudFunctions<M> {
  return {
    getById: async (params) => {
      return (await getBackend()).getById(params);
    },
    getCount: async (params) => {
      return (await getBackend()).getCount(params);
    },
    getPage: async (params) => {
      return (await getBackend()).getPage(params);
    },
    insert: async (params) => {
      return (await getBackend()).insert(params);
    },
    bulkInsert: async (params) => {
      return (await getBackend()).bulkInsert(params);
    },
    update: async (params) => {
      return (await getBackend()).update(params);
    },
    delete: async (params) => {
      return (await getBackend()).delete(params);
    },
    bulkDelete: async (params) => {
      return (await getBackend()).bulkDelete(params);
    },
  };
}

/**
 * Creates a CRUD client for a table that is served by Supabase REST on web
 * and by the local SQLite mirror in the desktop shell. Use it, for example,
 * for a client that is built once at module load and shared by the whole app.
 *
 * Each CRUD call picks its backend when it runs, because the page learns that
 * it is a desktop page only after it loads. A call made before the desktop
 * page is ready waits, and rejects if the page never becomes ready. It never
 * falls back to REST.
 *
 * Custom `queries` and `mutations` receive the shared Supabase client, so the
 * ones that use it directly reach Supabase REST on both platforms.
 */
export function createRdbCrudClient<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  modelSpec: RdbCrudModelSpec<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >,
): SupabaseCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const { modelName, parsers, queries, mutations } = modelSpec;
  const dbClient = AvaSupabase.db();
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
    crudFunctions: _createPlatformCrudFunctions<M>(
      _createBackendGetter<M>({
        modelName,
        parsers,
        tableName: modelSpec.tableName,
        dbTablePrimaryKey: modelSpec.dbTablePrimaryKey,
      }),
    ),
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
