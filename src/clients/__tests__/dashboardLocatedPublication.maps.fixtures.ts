/** A map of points for the located publication tests to publish. */
import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  COLUMNS,
  DATASETS,
  MIDDLE_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { makeLocatedColumnForTest } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** The one map these tests publish. */
export const MAP_ID = "77777777-7777-4777-8777-777777777771" as AvaMap.Id;

const MIDDLE_COLUMNS = ["latitude", "longitude"].map((name, columnIdx) => {
  return makeLocatedColumnForTest({
    id: `33333333-3333-4333-8333-33333333336${columnIdx}` as DatasetColumn.Id,
    datasetId: MIDDLE_ID,
    originalName: name,
    name,
    originalDataType: "DOUBLE",
    detectedDataType: "DOUBLE",
    dataType: "double",
    columnIdx,
  });
});

function _makePointLayer(dataset: Dataset.T): MapLayer.Standard {
  const [latitude, longitude] = ["latitude", "longitude"].map((name) => {
    return QueryColumn.makeFromDatasetColumn(
      [...COLUMNS, ...MIDDLE_COLUMNS].find((column) => {
        return column.datasetId === dataset.id && column.name === name;
      })!,
    );
  });
  const empty = MapLayer.makeEmpty("Points");
  return {
    ...empty,
    source: {
      ...empty.source,
      dataSource: dataset,
      queryColumns: [latitude!, longitude!],
    },
    geoBinding: {
      type: "latLngColumns",
      latitude: latitude!.id,
      longitude: longitude!.id,
    },
  };
}

/** Saves the map as one layer of points over the located or middle dataset. */
export function _saveMapOver(datasetId: Dataset.Id): void {
  const dataset = DATASETS.find(propEq("id", datasetId))!;
  mocks.mapSalt.mockResolvedValue("map-salt");
  mocks.map.mockResolvedValue(
    Model.make("AvaMap", {
      id: MAP_ID,
      name: "Coverage",
      workspaceId: dataset.workspaceId,
      ownerId: dataset.ownerId,
      ownerProfileId: dataset.ownerProfileId,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
      description: undefined,
      isPublic: false,
      isRestricted: false,
      slug: undefined,
      config: {
        ...AvaMapConfig.makeEmpty(),
        layers: [_makePointLayer(dataset)],
      },
    }),
  );
  const readColumns = mocks.columns.getMockImplementation()!;
  mocks.columns.mockImplementation(async (filters) => {
    const ids = filters?.where?.dataset_id?.in;
    return [
      ...(await readColumns(filters)),
      ...(!ids || ids.includes(MIDDLE_ID) ? MIDDLE_COLUMNS : []),
    ];
  });
}
