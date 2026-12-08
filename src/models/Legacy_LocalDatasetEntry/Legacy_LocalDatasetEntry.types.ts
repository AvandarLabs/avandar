import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DexieCrudModelSpec } from "@/clients/dexie/DexieCrudClient/DexieCrudClient.types";

/**
 * This model tracks the metadata of a locally-loaded dataset into the user's
 * local browser and persisted into DuckDB.
 *
 * This model maps the datasetId (which came from the Dataset in Supabase) to
 * the local table name in DuckDB which stores the raw queryable data.
 */
type LegacyLocalDatasetEntryDBRead = {
  /** The dataset id from the backend */
  datasetId: DatasetId;

  /** The local table name in DuckDB that holds the raw data */
  localTableName: string;
};

/** Public type for legacy local dataset entry model. */
export type LegacyLocalDatasetEntryModel = DexieCrudModelSpec<{
  modelName: "LocalDatasetEntry";
  primaryKey: "datasetId";
  primaryKeyType: DatasetId;
  dbTypes: {
    DBRead: LegacyLocalDatasetEntryDBRead;
    DBUpdate: Partial<LegacyLocalDatasetEntryDBRead>;
  };
  modelTypes: {
    Read: LegacyLocalDatasetEntryDBRead;
    Update: Partial<LegacyLocalDatasetEntryDBRead>;
  };
}>;

/** Public type for legacy local dataset entry. */
export type LegacyLocalDatasetEntry<
  K extends keyof LegacyLocalDatasetEntryModel = "Read",
> = LegacyLocalDatasetEntryModel[K];
