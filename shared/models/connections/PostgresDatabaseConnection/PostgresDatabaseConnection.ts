/* oxlint-disable typescript/no-namespace */
import type {
  PostgresDatabaseConnectionModel,
  PostgresSslMode,
  VaultSecretId,
} from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection.types.ts";

export { PostgresDatabaseConnectionParsers } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnectionParsers.ts";

/**
 * Postgres database connection available to postgres database connection
 * callers.
 */
export namespace PostgresDatabaseConnection {
  /** Public type for t. */
  export type T<K extends keyof PostgresDatabaseConnectionModel = "Read"> =
    PostgresDatabaseConnectionModel[K];
  /** Public type for ssl mode. */
  export type SslMode = PostgresSslMode;
}

export type { VaultSecretId };
