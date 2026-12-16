import type { UnknownObject } from "@avandar/utils";
import type {
  ClientReturningOnlyPromises,
  ModelCrudClient,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type {
  RegisteredSupabaseDatabase,
  RegisteredSupabaseDatabaseTableNames,
  RegisteredSupabaseTableInsert,
  RegisteredSupabaseTableRow,
  RegisteredSupabaseTableUpdate,
} from "@clients/Register.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

type DefaultModelTypes = {
  tableName: RegisteredSupabaseDatabaseTableNames;
  modelName: string;
  modelPrimaryKeyType: string | number;
  modelTypes: {
    Read: UnknownObject;
    Insert: UnknownObject;
    Update: UnknownObject;
  };
};

type DefaultDBPrimaryKey<
  TableName extends RegisteredSupabaseDatabaseTableNames,
> = {
  dbTablePrimaryKey: keyof RegisteredSupabaseTableRow<TableName>;
};

/** A wrapper type to create the Supabase CRUD types for a model. */
export type SupabaseCrudModelSpec<
  ModelTypes extends DefaultModelTypes,
  DBPrimaryKey extends DefaultDBPrimaryKey<ModelTypes["tableName"]>,
  // oxlint-disable-next-line typescript/no-empty-object-type
  ExtraTypes extends object = {},
> = {
  /** The name of the model */
  modelName: ModelTypes["modelName"];

  /**
   * The type of the primary key field in a frontend model.
   * This refers to the actual _type_ of the primary key
   * (e.g. a UUID), not the key name.
   */
  modelPrimaryKeyType: ModelTypes["modelPrimaryKeyType"];

  /** The name of the table in Supabase */
  tableName: ModelTypes["tableName"];

  /**
   * The name of the primary key column in the Supabase
   * table. This refers to the actual string literal key
   * name.
   */
  dbTablePrimaryKey: DBPrimaryKey["dbTablePrimaryKey"];

  DBRead: RegisteredSupabaseTableRow<ModelTypes["tableName"]>;
  Read: ModelTypes["modelTypes"]["Read"];

  DBInsert: RegisteredSupabaseTableInsert<ModelTypes["tableName"]>;
  Insert: ModelTypes["modelTypes"]["Insert"];

  DBUpdate: RegisteredSupabaseTableUpdate<ModelTypes["tableName"]>;
  Update: ModelTypes["modelTypes"]["Update"];
} & ExtraTypes;

/** Public type for any supabase crud model spec. */
export type AnySupabaseCrudModelSpec =
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Matches a spec for any model's types and primary key */
  SupabaseCrudModelSpec<any, any>;

/** Public type for supabase crud client. */
export type SupabaseCrudClient<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises,
  ExtendedMutationsClient extends ClientReturningOnlyPromises,
> = ModelCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> & {
  getDb: () => SupabaseClient<RegisteredSupabaseDatabase>;
};
