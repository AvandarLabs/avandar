/* oxlint-disable typescript/no-namespace */
import type {
  DatabaseConnectionId,
  DatabaseConnectionModel,
  DatabaseConnectionType,
} from "$/models/connections/DatabaseConnection/DatabaseConnection.types.ts";
import type {
  DatabaseConnectionSourceModel,
  DatabaseConnectionSourceRegistry,
} from "$/models/connections/DatabaseConnectionSource.types.ts";

export { DatabaseConnectionParsers } from "$/models/connections/DatabaseConnection/DatabaseConnectionParsers.ts";

/** Database connection available to database connection callers. */
export namespace DatabaseConnection {
  /** Public type for t. */
  export type T<K extends keyof DatabaseConnectionModel = "Read"> =
    DatabaseConnectionModel[K];
  /** Public type for ID. */
  export type Id = DatabaseConnectionId;
  /** Public type for connection type. */
  export type ConnectionType = DatabaseConnectionType;
}

/** Database connection source available to database connection callers. */
export namespace DatabaseConnectionSource {
  /** Public type for t. */
  export type T<
    TConnectionType extends DatabaseConnectionType = DatabaseConnectionType,
    K extends "Read" | "Insert" | "Update" = "Read",
  > = DatabaseConnectionSourceModel<TConnectionType, K>;
  /** Public type for registry. */
  export type Registry = DatabaseConnectionSourceRegistry;
}
