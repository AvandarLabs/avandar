import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.ts";
import type { SupabaseCrudModelSpec } from "$/models/SupabaseCrudModelSpec.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";
import type { SetOptional } from "type-fest";

/** Identifies one dataset's location settings. */
export type DatasetGeocodingBindingId = UUID<"DatasetGeocodingBinding">;

/**
 * How one dataset's addresses are read to find their locations, and the
 * three location columns the settings own. The flow that finds locations
 * saves them before a run, and the load step reads them to fill those
 * columns.
 */
export type DatasetGeocodingBindingRead = Model.Base<
  "DatasetGeocodingBinding",
  {
    /** The address columns, most specific first. One to six. */
    addressColumnIds: DatasetColumn.Id[];

    /** When someone first agreed to send the addresses for lookup. */
    consentedAt: string;

    /** Who first agreed to send the addresses for lookup. */
    consentedBy: User.Id;

    /** ISO 3166-1 alpha-2 country code, lowercase. */
    countryCode: string;

    /** Timestamp of the first save. */
    createdAt: string;

    /** The dataset the settings belong to. */
    datasetId: Dataset.Id;

    /** The settings' unique identifier. */
    id: DatasetGeocodingBindingId;

    /** ISO 639-1 code of the language lookups and labels use. */
    language: string;

    /** The latitude column the settings added. */
    latitudeColumnId: DatasetColumn.Id;

    /** The longitude column the settings added. */
    longitudeColumnId: DatasetColumn.Id;

    /** The location match column the settings added. */
    matchColumnId: DatasetColumn.Id;

    /** Timestamp of the last save. */
    updatedAt: string;

    /** Workspace of the dataset. */
    workspaceId: Workspace.Id;
  }
>;

/**
 * The hint `rpc_datasets__save_geocoding_binding` raises when it refuses a
 * save. The flow that finds locations maps each one to translated copy.
 */
export type DatasetGeocodingBindingSaveErrorHint =
  | "column_not_in_dataset"
  | "data_sources_editor_required"
  | "dataset_editor_required"
  | "dataset_source_unsupported"
  | "geocoding_settings_invalid";

type DatasetGeocodingBindingCrudSpec = {
  tableName: "datasets__geocoding_bindings";
  modelName: "DatasetGeocodingBinding";
  modelPrimaryKeyType: DatasetGeocodingBindingId;
  modelTypes: {
    Read: DatasetGeocodingBindingRead;
    Insert: SetOptional<
      DatasetGeocodingBindingRead,
      "createdAt" | "id" | "updatedAt"
    >;
    Update: Partial<DatasetGeocodingBindingRead>;
  };
};

/** CRUD type definitions for the DatasetGeocodingBinding model. */
export type DatasetGeocodingBindingModel = SupabaseCrudModelSpec<
  DatasetGeocodingBindingCrudSpec,
  { dbTablePrimaryKey: "id" }
>;
