/** Ids, columns and location settings for the Parquet transcoding tests. */
import { Model } from "@avandar/models";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** The one dataset these tests read. */
export const DATASET_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
/** The workspace that owns the dataset. */
export const WORKSPACE_ID =
  "22222222-2222-4222-8222-222222222222" as Workspace.Id;
/** The user who consented to finding locations. */
export const USER_ID = "33333333-3333-4333-8333-333333333333" as User.Id;
/** The dictionary binding of the kept original column. */
export const DICT_ID =
  "55555555-5555-4555-8555-555555555555" as DictionaryBinding.Id;
/** The id of the location settings. */
export const LOC_ID =
  "66666666-6666-4666-8666-666666666666" as DatasetGeocodingBinding.Id;
/** Column ids, by the part each column plays. */
export const COL_ID = {
  /** The address column. */
  id: "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id,
  /** The file's own latitude. */
  realLat: "11111111-1111-4111-8111-111111111112" as DatasetColumn.Id,
  /** The kept original of a converted column. */
  keptCopy: "11111111-1111-4111-8111-111111111113" as DatasetColumn.Id,
  /** The latitude output. */
  boundLat: "11111111-1111-4111-8111-111111111114" as DatasetColumn.Id,
  /** The longitude output. */
  boundLng: "11111111-1111-4111-8111-111111111115" as DatasetColumn.Id,
  /** The match output. */
  boundMatch: "11111111-1111-4111-8111-111111111116" as DatasetColumn.Id,
};

/** A catalog column for the test dataset. */
export function _makeColumn(
  options: Readonly<{
    id?: DatasetColumn.Id;
    name: string;
    originalName?: string;
    dictionaryBindingId?: DictionaryBinding.Id;
  }>,
): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: options.id ?? (`${options.name}-id` as DatasetColumn.Id),
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
    name: options.name,
    originalName: options.originalName ?? options.name,
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: 0,
    dictionaryBindingId: options.dictionaryBindingId,
  });
}

/** Location settings that write three output columns. */
export function _makeLocationBinding(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOC_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [COL_ID.id],
    latitudeColumnId: COL_ID.boundLat,
    longitudeColumnId: COL_ID.boundLng,
    matchColumnId: COL_ID.boundMatch,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-11-13T00:00:00.000Z",
    consentedBy: USER_ID,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
  });
}

/** A located dataset with its own `latitude` column. */
export function _makeLocatedFixture(
  boundLatOriginalName = "location_latitude_2",
): Readonly<{
  idCol: DatasetColumn.T;
  realLat: DatasetColumn.T;
  columns: readonly DatasetColumn.T[];
}> {
  const idCol = _makeColumn({ id: COL_ID.id, name: "id" });
  const realLat = _makeColumn({ id: COL_ID.realLat, name: "latitude" });
  const columns = [
    idCol,
    realLat,
    _makeColumn({
      id: COL_ID.keptCopy,
      name: "latitude_original",
      originalName: "latitude",
      dictionaryBindingId: DICT_ID,
    }),
    _makeColumn({
      id: COL_ID.boundLat,
      name: "location_latitude_2",
      originalName: boundLatOriginalName,
    }),
    _makeColumn({
      id: COL_ID.boundLng,
      name: "renamed_lng",
      originalName: "longitude",
    }),
    _makeColumn({ id: COL_ID.boundMatch, name: "location_match" }),
  ];
  return { idCol, realLat, columns };
}
