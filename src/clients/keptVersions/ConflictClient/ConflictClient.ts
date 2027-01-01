import { createWebLogger } from "@avandar/logger";
import { createConflictActions, SyncBindError } from "@avandar/sync";
import { CommentClient } from "@/clients/comments/CommentClient";
import { CommentReactionClient } from "@/clients/comments/CommentReactionClient";
import { CrosswalkClient } from "@/clients/crosswalks/CrosswalkClient";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { CsvFileDatasetClient } from "@/clients/datasets/source-datasets/CsvFileDatasetClient";
import { GoogleSheetsDatasetClient } from "@/clients/datasets/source-datasets/GoogleSheetsDatasetClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { PdfFileDatasetClient } from "@/clients/datasets/source-datasets/PdfFileDatasetClient";
import { PostgresTableDatasetClient } from "@/clients/datasets/source-datasets/PostgresTableDatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import {
  ACCESS_COLUMNS,
  COPYABLE_TABLES,
  PUBLICATION_COLUMNS,
} from "@/clients/keptVersions/ConflictClient/ConflictClient.constants";
import { KeptVersionClient } from "@/clients/keptVersions/KeptVersionClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { ConceptStatusClient } from "@/clients/ontology/ConceptStatusClient";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import { IndividualClient } from "@/clients/ontology/IndividualClient";
import { ManualEntryMappingClient } from "@/clients/ontology/ManualEntryMappingClient";
import { PluginContentImportClient } from "@/clients/plugins/PluginContentImportClient/PluginContentImportClient";
import { PluginDataSlotBindingClient } from "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient";
import { PluginInstallationClient } from "@/clients/plugins/PluginInstallationClient/PluginInstallationClient";
import { UserClient } from "@/clients/UserClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ILogger } from "@avandar/logger";
import type {
  Catalog,
  CatalogTable,
  ConflictActions,
  ConflictRows,
  SyncRow,
} from "@avandar/sync";
import type { Intention } from "@avandar/utils";

/** The functions of a client that take and return stored rows. */
type StoredRowClient<
  Id extends string,
  DBRead extends SyncRow,
  DBInsert extends SyncRow,
  DBUpdate extends SyncRow,
> = Readonly<{
  crudFunctions: Readonly<{
    getById: (params: {
      id: Id | null | undefined;
      logger: ILogger;
    }) => Promise<DBRead | undefined>;
    insert: (params: {
      data: DBInsert;
      intention?: Intention;
      logger: ILogger;
    }) => Promise<DBRead>;
    update: (params: {
      from: DBRead;
      data: DBUpdate;
      logger: ILogger;
    }) => Promise<DBRead>;
  }>;
}>;

const logger = createWebLogger({
  loggerName: "ConflictClient",
  enabled: false,
});

/**
 * Reads and saves the rows of one client's table. The rows come from that
 * table or are checked against its catalog, so they have the client's types.
 */
function _makeRows<
  Id extends string,
  DBRead extends SyncRow,
  DBInsert extends SyncRow,
  DBUpdate extends SyncRow,
>(
  client: StoredRowClient<Id, DBRead, DBInsert, DBUpdate>,
): ConflictRows {
  return {
    getById: ({ id }) => {
      return client.crudFunctions.getById({ id: id as Id, logger });
    },
    insert: ({ data, intention }) => {
      return client.crudFunctions.insert({
        data: data as DBInsert,
        intention,
        logger,
      });
    },
    update: ({ from, data }) => {
      return client.crudFunctions.update({
        from: from as DBRead,
        data: data as DBUpdate,
        logger,
      });
    },
  };
}

const ROWS_BY_TABLE: Readonly<Partial<Record<string, ConflictRows>>> = {
  attribute_mappings__dataset_column: _makeRows(DatasetColumnMappingClient),
  attribute_mappings__manual_entry: _makeRows(ManualEntryMappingClient),
  comment_reactions: _makeRows(CommentReactionClient),
  comments: _makeRows(CommentClient),
  concept_attributes: _makeRows(ConceptAttributeClient),
  concept_statuses: _makeRows(ConceptStatusClient),
  concepts: _makeRows(ConceptClient),
  crosswalks: _makeRows(CrosswalkClient),
  dashboards: _makeRows(DashboardClient),
  data_dictionaries: _makeRows(DataDictionaryClient),
  dataset_columns: _makeRows(DatasetColumnClient),
  datasets: _makeRows(DatasetClient),
  datasets__csv_file: _makeRows(CsvFileDatasetClient),
  datasets__google_sheets: _makeRows(GoogleSheetsDatasetClient),
  datasets__open_data: _makeRows(OpenDataDatasetClient),
  datasets__pdf_file: _makeRows(PdfFileDatasetClient),
  datasets__postgres_table: _makeRows(PostgresTableDatasetClient),
  datasets__virtual: _makeRows(VirtualDatasetClient),
  datasets__xlsx_file: _makeRows(XlsxFileDatasetClient),
  individuals: _makeRows(IndividualClient),
  maps: _makeRows(AvaMapClient),
  plugin_content_imports: _makeRows(PluginContentImportClient),
  plugin_data_slot_bindings: _makeRows(PluginDataSlotBindingClient),
  plugin_installations: _makeRows(PluginInstallationClient),
  sync_replaced_versions: _makeRows(KeptVersionClient),
  workspaces: _makeRows(WorkspaceClient),
};

function _getRows(tableName: string): ConflictRows {
  const rows = ROWS_BY_TABLE[tableName];
  if (rows === undefined) {
    throw new SyncBindError({
      code: "unsupported_operation",
      message: "Records of this table cannot be read or saved here.",
      table: tableName,
    });
  }
  return rows;
}

/** Loads the catalog on first use, because it is large and rarely needed. */
async function _getTables(): Promise<readonly CatalogTable[]> {
  const { default: catalog } = await import("$/sync/catalog.gen.json");
  return (catalog as Catalog).tables;
}

/** A copy belongs to the person who makes it, not to the original's owner. */
async function _getNewRecordValues({
  record,
}: Readonly<{ record: SyncRow }>): Promise<SyncRow> {
  // While offline, the cached profile is the only one.
  const { profileId } = await UserClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getProfile({ workspaceId: record.workspace_id as Workspace.Id });
  return { owner_profile_id: profileId };
}

/**
 * What a person can do after a conflict, for the records of the app: show the
 * record of a kept version, restore the kept value, and save a deleted
 * dashboard or map as a copy. Each save is an ordinary edit, so the server
 * checks it like any other.
 *
 * Nothing here refreshes the queries of the changed table. The caller does
 * that after a save.
 */
export const ConflictClient: ConflictActions = createConflictActions({
  getTables: _getTables,
  copyableTables: COPYABLE_TABLES,
  getRows: _getRows,
  getPublicationColumns: (tableName) => {
    return PUBLICATION_COLUMNS[tableName] ?? [];
  },
  getAccessColumns: (tableName) => {
    return ACCESS_COLUMNS[tableName] ?? [];
  },
  getNewRecordValues: _getNewRecordValues,
});
