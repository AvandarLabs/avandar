import { Model } from "@avandar/models";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { RefObject } from "react";

/** Default cluster selection fixture for ClusterFeatureTable tests. */
export const TEST_CLUSTER_SELECTION: ClusterSelection = {
  sourceId: "ava-map-source-clinics",
  clusterId: 42,
  pointCount: 120,
  coordinates: [-73.9, 40.7],
  layerId: "ava-map-layer-clinics",
};

/** Builds a minimal point GeoJSON feature with an id and display name. */
export function createTestClusterFeature(
  id: number,
  name: string,
): GeoJSON.Feature {
  return {
    type: "Feature",
    id,
    geometry: { type: "Point", coordinates: [0, 0] },
    properties: { name },
  };
}

function _createTestDatasetColumn(name: string): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
}

/** A layer whose popup shows every column of a query with these names. */
export function createTestLayerWithColumns(
  columnNames: readonly string[],
): MapLayer.T {
  const layer = MapLayer.makeEmpty("Cases");
  const queryColumns = columnNames.map((name) => {
    return QueryColumn.makeFromDatasetColumn(_createTestDatasetColumn(name));
  });
  return {
    ...layer,
    source: { ...layer.source, queryColumns },
    popup: { columnIds: "all", action: undefined },
  };
}

/** Creates a mocked MapLibre map ref backed by `getClusterLeaves`. */
export function createTestClusterMapRef(
  getClusterLeaves: (
    clusterId: number,
    limit: number,
    offset: number,
  ) => Promise<GeoJSON.Feature[]>,
): {
  mapRef: RefObject<MapLibreMap | undefined>;
  getClusterExpansionZoom: ReturnType<typeof vi.fn>;
  easeTo: ReturnType<typeof vi.fn>;
} {
  const getClusterExpansionZoom = vi.fn().mockResolvedValue(14);
  const easeTo = vi.fn();
  const source = { getClusterLeaves, getClusterExpansionZoom };
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The stub map implements only getSource and easeTo, the two members the
     cluster table calls, so TypeScript cannot relate it to the MapLibre Map */
  const map = {
    getSource: vi.fn().mockReturnValue(source),
    easeTo,
  } as unknown as MapLibreMap;
  return { mapRef: { current: map }, getClusterExpansionZoom, easeTo };
}
