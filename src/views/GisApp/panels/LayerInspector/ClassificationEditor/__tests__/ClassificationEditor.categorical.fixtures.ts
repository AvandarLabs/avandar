import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Point layer and columns used across categorical editor tests. */
export type CategoricalPointFixture = {
  layer: MapLayer.Standard;
  lat: QueryColumn.T;
  lng: QueryColumn.T;
  country: QueryColumn.T;
  facilityName: QueryColumn.T;
  facilityType: QueryColumn.T;
  tier: QueryColumn.T;
};

/** Builds a test DatasetColumn-backed QueryColumn. */
export function makeTestQueryColumn(
  options: Readonly<{
    datasetId: Dataset.Id;
    workspaceId: Workspace.Id;
    name: string;
    dataType?: AvaDataType.T;
  }>,
): QueryColumn.T {
  const { datasetId, workspaceId, name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: duckDbType,
    dataType,
    detectedDataType: duckDbType,
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

function _makeDataset(workspaceId: Workspace.Id): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    workspaceId,
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Facilities",
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
  });
}

/** Builds a lat/lng point layer with text and numeric columns. */
export function makePointLayerFixture(): CategoricalPointFixture {
  const workspaceId = uuid<Workspace.Id>();
  const dataset = _makeDataset(workspaceId);
  const col = (
    options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
  ) => {
    return makeTestQueryColumn({
      datasetId: dataset.id,
      workspaceId,
      name: options.name,
      dataType: options.dataType,
    });
  };
  const lat = col({ name: "latitude", dataType: "double" });
  const lng = col({ name: "longitude", dataType: "double" });
  const country = col({ name: "country" });
  const facilityName = col({ name: "facility_name" });
  const facilityType = col({ name: "facility_type" });
  const tier = col({ name: "tier", dataType: "bigint" });
  const base = MapLayer.makeEmpty("Facilities");
  const layer: MapLayer.Standard = {
    ...base,
    geoBinding: { type: "latLngColumns", latitude: lat.id, longitude: lng.id },
    source: {
      ...base.source,
      dataSource: dataset,
      queryColumns: [lat, lng],
      sourceColumns: [lat, lng, country, facilityName, facilityType, tier],
    },
  };
  return { layer, lat, lng, country, facilityName, facilityType, tier };
}

type WithCategoricalCircleOptions = Readonly<{
  layer: MapLayer.Standard;
  columnId: QueryColumn.Id;
  categories?: readonly MapLayer.CategoryColor[];
  other?: { color: string; label: string };
  entries?: readonly MapLayer.LegendEntry[];
}>;

/** Wraps a point layer with categorical circle symbology. */
export function withCategoricalCircle(
  options: WithCategoricalCircleOptions,
): MapLayer.Standard {
  const {
    layer,
    columnId,
    categories = [],
    other = { color: "#969696", label: "" },
    entries = layer.legend.entries,
  } = options;
  return {
    ...layer,
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: columnId },
        categories,
        other,
        noData: { color: "#ced4da", label: "" },
      },
    },
    legend: { ...layer.legend, entries },
  };
}
