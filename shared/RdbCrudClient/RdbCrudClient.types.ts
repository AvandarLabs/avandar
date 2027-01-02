import type {
  AnySupabaseCrudModelSpec,
  ClientReturningOnlyPromises,
  ModelCrudParserRegistry,
  RegisteredSupabaseDatabase,
  SupabaseCrudClient,
} from "@avandar/clients";
import type { ILogger } from "@avandar/logger";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmptyObject } from "type-fest";

/**
 * Model spec for `createRdbCrudClient`.
 *
 * Mirrors `createSupabaseCrudClient`'s options object structurally minus the
 * `dbClient` field: the umbrella factory injects the registered Supabase
 * client on web or the SQLite client on desktop. Defined structurally rather
 * than via `Omit<Parameters<…>>` so generic inference propagates `M` cleanly
 * through `createRdbCrudClient(spec)` calls.
 */
export type RdbCrudModelSpec<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = {
  /**
   * Explicit `account` scope for a relation without a workspace path, or
   * `workspace` for one whose `workspace_id` is optional. Its rows without a
   * workspace are not copied to the computer.
   */
  syncScope?: "account" | "workspace";
  /** Data excluded from local catalogs, with a reason for every exclusion. */
  serverOnly?:
    | { table: string }
    | { columns: Readonly<Record<string, string>> };
  modelName: M["modelName"];
  tableName: M["tableName"];
  parsers: ModelCrudParserRegistry<M>;
  dbTablePrimaryKey: M["dbTablePrimaryKey"];
  queries?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedQueriesClient;
  mutations?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedMutationsClient;
};

/** The raw CRUD functions behind a client of `createRdbCrudClient`. */
export type RdbCrudFunctions<M extends AnySupabaseCrudModelSpec> =
  SupabaseCrudClient<M, EmptyObject, EmptyObject>["crudFunctions"];

/**
 * Concrete client returned by `createRdbCrudClient`.
 * For now, this is just the Supabase CRUD client. Soon it will widen into
 * a union adapter type once the SQLite-backed branch lands.
 */
export type RdbCrudClient<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
> = SupabaseCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient>;
