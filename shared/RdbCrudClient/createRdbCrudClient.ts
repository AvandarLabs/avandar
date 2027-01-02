import {
  createModelCrudClient,
  createSqliteCrudClient,
  createSupabaseCrudClient,
  withSupabaseClient,
} from "@avandar/clients";
import {
  bindCrud,
  register,
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  type SyncHost,
  type SyncPendingOutcome,
} from "@avandar/sync";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform.ts";
import { createWebCrudFunctions } from "$/RdbCrudClient/createWebCrudFunctions.ts";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport.ts";
import type {
  RdbCrudFunctions,
  RdbCrudModelSpec,
} from "$/RdbCrudClient/RdbCrudClient.types.ts";
import type {} from "$/types/env.d.ts";
import type {
  AnySupabaseCrudModelSpec,
  ClientReturningOnlyPromises,
  SupabaseCrudClient,
} from "@avandar/clients";
import type { Intention } from "@avandar/utils";
import type { EmptyObject } from "type-fest";

/** Global property key used by test harnesses to inject a local `SyncHost`. */
export const SYNC_TEST_HOST_GLOBAL_KEY = "__AVANDAR_SYNC_TEST_HOST__" as const;

/**
 * Test-only registry that supplies a `SyncHost` for bound tables before client
 * evaluation. Only consulted in test and E2E harnesses, never ordinary builds.
 */
export type SyncTestHostRegistry = {
  host?: SyncHost;
  getPendingOutcomes?: () => Promise<readonly unknown[]>;
  getHostForTable: (tableName: string) => SyncHost | undefined;
};

/** Looks up the injected registry from a test-gated CRUD or feed read. */
export function getSyncTestHostRegistry(): SyncTestHostRegistry | undefined {
  const globals = globalThis as Partial<
    Record<typeof SYNC_TEST_HOST_GLOBAL_KEY, SyncTestHostRegistry>
  >;
  return globals[SYNC_TEST_HOST_GLOBAL_KEY];
}

/**
 * Returns the test host's validated pending outcomes when it binds the given
 * table and offers a status reader. Returns an empty array otherwise.
 */
export async function getSyncPendingOutcomesForTable(
  tableName: string,
): Promise<SyncPendingOutcome[]> {
  if (
    typeof import.meta !== "undefined" &&
    import.meta.env !== undefined &&
    !import.meta.env.PROD &&
    (import.meta.env.MODE === "test" ||
      import.meta.env.VITE_OFFLINE_CHAT_MOCK === "true")
  ) {
    const registry = getSyncTestHostRegistry();
    if (registry?.getHostForTable(tableName) && registry.getPendingOutcomes) {
      return getSyncPendingOutcomesFromStatusPayload({
        pendingOutcomes: await registry.getPendingOutcomes(),
      });
    }
  }
  return [];
}

/**
 * Returns the backend of a test-only sync host, if a test build injected one
 * for this table.
 */
function _getTestBackendGetter<M extends AnySupabaseCrudModelSpec>(
  modelSpec: Readonly<RdbCrudModelSpec<M>>,
): (() => Promise<RdbCrudFunctions<M>>) | undefined {
  // Inline env checks let Vite prune the test binding from ordinary bundles.
  if (
    typeof import.meta !== "undefined" &&
    import.meta.env !== undefined &&
    !import.meta.env.PROD &&
    (import.meta.env.MODE === "test" ||
      import.meta.env.VITE_OFFLINE_CHAT_MOCK === "true")
  ) {
    const injectedSyncHost = getSyncTestHostRegistry()?.getHostForTable(
      String(modelSpec.tableName),
    );
    if (injectedSyncHost !== undefined) {
      const syncCrudFunctions: RdbCrudFunctions<M> = bindCrud<M>(
        modelSpec,
        injectedSyncHost,
      );
      return async () => {
        return syncCrudFunctions;
      };
    }
  }
  return undefined;
}

/**
 * Builds a function that waits for the page's platform and returns the CRUD
 * functions of its backend: a test-only sync host when injected in a test
 * build, SQLite in the desktop shell, or Supabase on web.
 */
function _createBackendGetter<M extends AnySupabaseCrudModelSpec>(
  modelSpec: Readonly<RdbCrudModelSpec<M>>,
): () => Promise<RdbCrudFunctions<M>> {
  const { modelName, tableName, parsers, dbTablePrimaryKey } = modelSpec;
  const testGetter = _getTestBackendGetter(modelSpec);
  if (testGetter !== undefined) {
    return testGetter;
  }
  const options = {
    modelName,
    tableName,
    parsers,
    dbTablePrimaryKey,
    dbClient: AvaSupabase.db(),
  };
  const webCrudFunctions = createWebCrudFunctions<M>({
    tableName,
    dbTablePrimaryKey,
    dbClient: options.dbClient,
    restFunctions: createSupabaseCrudClient<M>(options).crudFunctions,
  });
  const sqliteClient = createSqliteCrudClient<M>({
    ...options,
    sqliteTransport: ipcSqliteTransport,
  });
  return async () => {
    return (await waitForPlatform()) === "desktop"
      ? sqliteClient.crudFunctions
      : webCrudFunctions;
  };
}

/**
 * Whether an insert failed because of a record that exists. The record can be
 * another one, because the server says this for every unique rule.
 */
function _isRecordConflict(error: unknown): boolean {
  return isSyncBindError(error) && error.code === "row_already_exists";
}

/**
 * Inserts a record under the ID of its intention. Returns the stored record
 * if an earlier attempt created it and the person may read it.
 */
async function _insertOnce<M extends AnySupabaseCrudModelSpec>(
  options: Readonly<{
    backend: RdbCrudFunctions<M>;
    dbTablePrimaryKey: M["dbTablePrimaryKey"];
    params: Parameters<RdbCrudFunctions<M>["insert"]>[0];
    recordId: Intention["recordId"];
  }>,
): Promise<M["DBRead"]> {
  const { backend, dbTablePrimaryKey, params, recordId } = options;
  try {
    return await backend.insert({
      ...params,
      data: { ...params.data, [dbTablePrimaryKey]: recordId },
    });
  } catch (error) {
    if (!_isRecordConflict(error)) {
      throw error;
    }
    const existing = await backend
      .getById({
        // The key type of a generic model is not known to be a string here.
        id: recordId as M["modelPrimaryKeyType"],
        logger: params.logger,
      })
      .catch((readError: unknown) => {
        // A client's logger is off by default. This returns another logger, so
        // the client's other logs stay off.
        params.logger.setEnabled(true).error(readError, {
          devMsg: "Reading a record after an insert conflict failed",
        });
        return undefined;
      });
    if (existing === undefined) {
      throw error;
    }
    return existing;
  }
}

/** Builds CRUD functions that ask for their backend on every call. */
function _createPlatformCrudFunctions<M extends AnySupabaseCrudModelSpec>(
  options: Readonly<{
    getBackend: () => Promise<RdbCrudFunctions<M>>;
    dbTablePrimaryKey: M["dbTablePrimaryKey"];
  }>,
): RdbCrudFunctions<M> {
  const { getBackend, dbTablePrimaryKey } = options;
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
      const backend = await getBackend();
      const recordId = params.intention?.recordId;
      return recordId === undefined
        ? backend.insert(params)
        : _insertOnce<M>({ backend, dbTablePrimaryKey, params, recordId });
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
 * Registers the specification for createRdbCrudClient during discovery.
 * Returns a sentinel whose methods can be read, for example to wrap them at
 * module load, but throw when called in that build.
 */
function _createCollectionClient<
  M extends AnySupabaseCrudModelSpec,
  Q extends ClientReturningOnlyPromises,
  W extends ClientReturningOnlyPromises,
>(spec: RdbCrudModelSpec<M, Q, W>): SupabaseCrudClient<M, Q, W> {
  register(spec);
  return new Proxy({} as SupabaseCrudClient<M, Q, W>, {
    get: (_target, property) => {
      return () => {
        throw new Error(
          `Cannot call ${String(property)} during client collection`,
        );
      };
    },
  });
}

/**
 * Creates a CRUD client for a table that is served by Supabase on web and by
 * the local SQLite mirror in the desktop shell. Use it, for example, for a
 * client that is built once at module load and shared by the whole app.
 *
 * Each CRUD call picks its backend when it runs, because the page learns that
 * it is a desktop page only after it loads. A call made before the desktop
 * page is ready waits, and rejects if the page never becomes ready. It never
 * falls back to Supabase.
 *
 * An `update` or a delete takes the record that the person saw as `from`, not
 * its ID. Keep that record from the moment the person begins an edit, because
 * a cached copy can be refreshed while they type. Code that holds only an ID
 * reads the record first. The web and a sync host let the server compare
 * `from` with the record that it holds. SQLite uses only its key, and throws if
 * the call has `onlyIfUnchanged`.
 *
 * When the server refuses a save, the web throws a `SyncApplyError`. Its
 * `reason` and `hint` say why. Its message is a translated sentence, except
 * when a database rule refused the save: then it is the database's own text.
 * Deleting a record that is already deleted succeeds.
 *
 * An `insert` with an `intention` can be repeated with the same data after a
 * lost answer. It then returns the record that the earlier attempt created, as
 * it is now. Begin a new intention when the data changes. With the old one the
 * web throws (`id_reused`), but a sync host does not compare the data of an
 * operation that left its queue, and can return the earlier record as a
 * success. A repeat of an attempt that the server refused throws the same
 * refusal, with the code `operation_refused`, and the same data then needs a
 * new intention.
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
  if (import.meta.env?.MODE === "sync-collect") {
    return _createCollectionClient(modelSpec);
  }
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
    crudFunctions: _createPlatformCrudFunctions<M>({
      getBackend: _createBackendGetter<M>({
        modelName,
        parsers,
        tableName: modelSpec.tableName,
        dbTablePrimaryKey: modelSpec.dbTablePrimaryKey,
      }),
      dbTablePrimaryKey: modelSpec.dbTablePrimaryKey,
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
