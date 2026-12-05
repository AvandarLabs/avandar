import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { PostgresDatabaseConnection } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection";
import type { PostgresDatabaseConnectionWithDetails } from "@/clients/connections/DatabaseConnectionClient";
import type { PostgresTableDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type {
  ConnectorErrorCode,
  ConnectorRelation,
} from "@sbfn/connectors/Connector";

/**
 * The connection form's own fields - never retained once test-and-save
 * succeeds. Shared by `useLoadPostgresTable`, `testAndSavePostgresConnection`,
 * and `PostgresConnectionForm`.
 */
export type PostgresConnectionFormValues = {
  name: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  password: string;
  sslMode: PostgresDatabaseConnection.SslMode;
};

/**
 * The error shape surfaced inline under the connection form or saved-database
 * panel. Returned by `useLoadPostgresTable` and displayed by
 * `PostgresConnectionForm` and `SavedConnectionPanel`.
 */
export type PostgresConnectionError = {
  code: ConnectorErrorCode | undefined;
  title: string;
  message: string;
};

/**
 * Return value of `useLoadPostgresTable`: saved-connection, relation, and
 * preview state consumed by `PostgresConnectorImportView` and
 * `PostgresConnectorAccordion`.
 */
export type PostgresTableLoad = {
  /** Every saved Postgres connection in this workspace, for the picker. */
  savedConnections: PostgresDatabaseConnectionWithDetails[] | undefined;
  isLoadingSavedConnections: boolean;

  /**
   * The connection currently in play - an existing saved connection, or
   * `undefined` while no connection is selected yet. `"new"` means the inline
   * connection form is active.
   */
  selectedConnectionId: DatabaseConnection.Id | "new" | undefined;
  onSelectConnection: (id: DatabaseConnection.Id | "new") => void;

  /**
   * Cancels the inline connection form. Restores the previously active saved
   * connection (or the most recently verified one) when saved connections
   * exist; otherwise clears the active selection, error, and preview state and
   * ignores responses from any in-flight requests.
   */
  onCancelConnectionForm: () => void;

  /**
   * Submits the connection form. Also the "test" - a successful response
   * is the proof.
   */
  onSubmitConnectionForm: (values: PostgresConnectionFormValues) => void;
  isTestingConnection: boolean;
  connectionError: PostgresConnectionError | undefined;

  /** The relation (table/view) list for the active connection, once known. */
  relations: ConnectorRelation[] | undefined;
  isLoadingRelations: boolean;

  selectedRelationId: string | undefined;
  onSelectRelation: (relationId: string) => void;
  isLoadingPreview: boolean;

  previewRows: Array<Record<string, unknown>> | undefined;
  dataSourceMetadata: PostgresTableDataSourceMetadata | undefined;
  setDataSourceMetadata: (
    metadata: PostgresTableDataSourceMetadata | undefined,
  ) => void;

  isLoadingPostgresTable: boolean;
  onRequestDataReparse: (parseOptions: FileParseOptions) => Promise<void>;
};
