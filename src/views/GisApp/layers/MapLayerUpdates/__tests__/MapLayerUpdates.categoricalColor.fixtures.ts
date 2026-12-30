import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

type CategoricalLayerFixture = {
  layer: MapLayer.T;
  lat: QueryColumn.T;
  lng: QueryColumn.T;
  facilityType: QueryColumn.T;
  district: QueryColumn.T;
};

function _makeColumn(
  options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
): QueryColumn.T {
  const { name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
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

/** Builds a point layer colored by a two-category text column. */
export function makeCategoricalLayer(): CategoricalLayerFixture {
  const lat = _makeColumn({ name: "latitude", dataType: "double" });
  const lng = _makeColumn({ name: "longitude", dataType: "double" });
  const facilityType = _makeColumn({ name: "facility_type" });
  const district = _makeColumn({ name: "district" });
  const base = MapLayer.makeEmpty("Facilities");
  const layer: MapLayer.T = {
    ...base,
    geoBinding: {
      type: "latLngColumns",
      latitude: lat.id,
      longitude: lng.id,
    },
    source: {
      ...base.source,
      queryColumns: [lat, lng, facilityType],
      sourceColumns: [lat, lng, facilityType, district],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: facilityType.id },
        categories: [
          { value: "Clinic", color: "#0072b2", label: "" },
          { value: "Hospital", color: "#e69f00", label: "General hospital" },
        ],
        other: { color: "#969696", label: "Remaining" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  };
  return { layer, lat, lng, facilityType, district };
}
