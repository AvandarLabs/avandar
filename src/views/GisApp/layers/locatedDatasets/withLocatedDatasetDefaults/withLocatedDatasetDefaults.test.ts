import { Model } from "@avandar/models";
import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

const NOW = "2026-12-20T00:00:00.000Z";

/** The `location_match` column of a dataset with location settings. */
function _createMatchColumn(datasetId: Dataset.Id): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId,
    workspaceId: uuid<Workspace.Id>(),
    createdAt: NOW,
    updatedAt: NOW,
    name: "location_match",
    originalName: "location_match",
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 2,
  });
}

/** Draws `layer` with its dataset counted as located. */
function _drawLocated(layer: MapLayer.T): AvaMapConfig.T {
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
  const matchColumn = _createMatchColumn(datasetId);
  return withLocatedDatasetDefaults({
    mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
    locatedDatasets: new Map([[datasetId, matchColumn.id]]),
    datasetColumns: [matchColumn],
  });
}

function _getQueryColumnNames(layer: MapLayer.T | undefined): string[] {
  return (layer?.source.queryColumns ?? []).map(
    QueryColumn.getDerivedColumnName,
  );
}

/** `layer` drawing one point per group of rows. */
function _withGroupedRows(layer: MapLayer.T): MapLayer.T {
  return {
    ...layer,
    source: {
      ...layer.source,
      aggregations: { [layer.source.queryColumns[0]!.id]: "max" },
    },
  };
}

describe("withLocatedDatasetDefaults", () => {
  it("turns spreading on for a located dataset's point layer that never chose", () => {
    const config = _drawLocated(createQueryableLayer());

    expect(config.layers[0]?.spreadsStackedPoints).toBe(true);
  });

  it("keeps an author's choice not to spread on a located dataset", () => {
    const config = _drawLocated({
      ...createQueryableLayer(),
      spreadsStackedPoints: false,
    });

    expect(config.layers[0]?.spreadsStackedPoints).toBe(false);
  });

  it("returns the same config when no layer's dataset is located", () => {
    const mapConfig = {
      ...AvaMapConfig.makeEmpty(),
      layers: [createQueryableLayer()],
    };

    expect(
      withLocatedDatasetDefaults({
        mapConfig,
        locatedDatasets: new Map(),
        datasetColumns: [],
      }),
    ).toBe(mapConfig);
  });

  it("leaves the saved layers untouched", () => {
    const base = createQueryableLayer();
    const layer = {
      ...base,
      popup: {
        columnIds: [base.source.queryColumns[0]!.id],
        action: undefined,
      },
    };
    const savedLayer = structuredClone(layer);

    _drawLocated(layer);

    expect(layer).toEqual(savedLayer);
  });

  it("queries location_match and adds it to a popup that lists its fields", () => {
    const base = createQueryableLayer();
    const latitudeColumnId = base.source.queryColumns[0]!.id;
    const config = _drawLocated({
      ...base,
      popup: { columnIds: [latitudeColumnId], action: undefined },
    });
    const drawnLayer = config.layers[0];
    const matchColumn = drawnLayer?.source.queryColumns.find((column) => {
      return QueryColumn.getDerivedColumnName(column) === "location_match";
    });

    expect(matchColumn).toBeDefined();
    expect(drawnLayer?.popup.columnIds).toEqual([
      latitudeColumnId,
      matchColumn?.id,
    ]);
  });

  it("keeps a popup that shows no fields empty and queries nothing for it", () => {
    const base = createQueryableLayer();
    const config = _drawLocated({
      ...base,
      popup: { columnIds: [], action: undefined },
    });

    expect(config.layers[0]?.popup.columnIds).toEqual([]);
    expect(config.layers[0]?.source.queryColumns).toEqual(
      base.source.queryColumns,
    );
    expect(config.layers[0]?.spreadsStackedPoints).toBe(true);
  });

  it("queries location_match for a popup that shows every field and keeps it showing every field", () => {
    const config = _drawLocated(createQueryableLayer());

    expect(_getQueryColumnNames(config.layers[0])).toContain("location_match");
    expect(config.layers[0]?.popup.columnIds).toBe("all");
  });

  it.each([
    { popup: "leaves it out", isListed: false },
    { popup: "already lists it", isListed: true },
  ])(
    "reuses a location_match column the layer already queries when its popup $popup",
    ({ isListed }) => {
      const base = createQueryableLayer();
      const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(base)!;
      const matchColumn = _createMatchColumn(datasetId);
      const queriedMatchColumn = QueryColumn.makeFromDatasetColumn(matchColumn);
      const latitudeColumnId = base.source.queryColumns[0]!.id;
      const config = withLocatedDatasetDefaults({
        mapConfig: {
          ...AvaMapConfig.makeEmpty(),
          layers: [
            {
              ...base,
              source: {
                ...base.source,
                queryColumns: [...base.source.queryColumns, queriedMatchColumn],
              },
              popup: {
                columnIds: [
                  latitudeColumnId,
                  ...(isListed ? [queriedMatchColumn.id] : []),
                ],
                action: undefined,
              },
            },
          ],
        },
        locatedDatasets: new Map([[datasetId, matchColumn.id]]),
        datasetColumns: [matchColumn],
      });

      expect(config.layers[0]?.source.queryColumns).toHaveLength(3);
      expect(config.layers[0]?.popup.columnIds).toEqual([
        latitudeColumnId,
        queriedMatchColumn.id,
      ]);
    },
  );

  it.each([
    { popup: "lists its fields", isAll: false },
    { popup: "shows every field", isAll: true },
  ])(
    "keeps a ring labelled by the hydrated location_match column when its source's popup $popup",
    ({ isAll }) => {
      const base = createQueryableLayer();
      const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(base)!;
      const matchColumn = _createMatchColumn(datasetId);
      const hydrated = QueryColumn.makeFromDatasetColumn(matchColumn);
      const source: MapLayer.T = {
        ...base,
        source: {
          ...base.source,
          sourceColumns: [...base.source.queryColumns, hydrated],
        },
        popup: {
          columnIds: isAll ? "all" : [base.source.queryColumns[0]!.id],
          action: undefined,
        },
      };
      const ring: MapLayer.T = {
        ...createQueryableLayer(),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: source.id,
          distanceMeters: 1,
          distanceUnit: "km",
          dissolve: false,
          labelColumn: hydrated.id,
        },
      };
      const config = withLocatedDatasetDefaults({
        mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [source, ring] },
        locatedDatasets: new Map([[datasetId, matchColumn.id]]),
        datasetColumns: [matchColumn],
      });

      const [queried] = getQueryLayersFromMapLayers(config.layers);

      const matchColumns = queried!.source.queryColumns.filter((column) => {
        return column.baseColumn.id === matchColumn.id;
      });
      expect(matchColumns.map(prop("id"))).toEqual([hydrated.id]);
    },
  );

  it("does not add location_match to a layer that groups its rows", () => {
    const base = createQueryableLayer();
    const config = _drawLocated(_withGroupedRows(base));

    expect(config.layers[0]?.source.queryColumns).toEqual(
      base.source.queryColumns,
    );
  });

  it("turns spreading on for a layer that groups its rows", () => {
    const config = _drawLocated(_withGroupedRows(createQueryableLayer()));

    expect(config.layers[0]?.spreadsStackedPoints).toBe(true);
  });

  it("leaves an aggregate-only layer of a located dataset unchanged", () => {
    const layer = MapLayer.withSensitivity(createQueryableLayer(), {
      mode: "aggregateOnly",
      minCellCount: 5,
      minGeoLevel: "admin2",
    });
    const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
    const matchColumn = _createMatchColumn(datasetId);
    const mapConfig = { ...AvaMapConfig.makeEmpty(), layers: [layer] };

    expect(
      withLocatedDatasetDefaults({
        mapConfig,
        locatedDatasets: new Map([[datasetId, matchColumn.id]]),
        datasetColumns: [matchColumn],
      }),
    ).toBe(mapConfig);
  });
});
