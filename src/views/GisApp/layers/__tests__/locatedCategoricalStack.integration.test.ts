/**
 * Integration test for a live map layer that is colored by a category its
 * popup leaves out, over a dataset whose found locations stack.
 */

import { noop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import {
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { getMapViewerPopupFromClick } from "@/views/GisApp/MapViewer/getMapViewerPopupFromClick/getMapViewerPopupFromClick";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const NAME_COLUMN = createTextQueryColumn("facility_name");
const RISK_COLUMN = createTextQueryColumn("risk_group");

/** The name a layer's query gives the category text it computes per row. */
const COMPUTED_CATEGORY_NAME = "__avandar_category_value";

const ROWS = ["Private A", "Private B"].map((riskGroup, index) => {
  return {
    lat: 40,
    lon: -73,
    facility_name: `Clinic ${index}`,
    risk_group: riskGroup,
    location_match: "City center",
    [COMPUTED_CATEGORY_NAME]: riskGroup,
  };
});

/** A located clinic map whose layer hides the column that colors it. */
function _createLocatedClinicConfig(
  popupColumnIds: MapLayer.T["popup"]["columnIds"] = [NAME_COLUMN.id],
): AvaMapConfig.T {
  const base = createQueryableLayer();
  const layer: MapLayer.T = {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, NAME_COLUMN, RISK_COLUMN],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: RISK_COLUMN.id },
        categories: [
          { value: "Private A", color: "#0072b2", label: "" },
          { value: "Private B", color: "#e69f00", label: "" },
        ],
        other: { color: "#969696", label: "Other" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: { columnIds: popupColumnIds, action: undefined },
  };
  const matchColumn = createTextQueryColumn(
    "location_match",
    LocatedDatasets.getSourceDatasetIdFromLayer(layer),
  ).baseColumn as DatasetColumn.T;
  return withLocatedDatasetDefaults({
    mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
    locatedDatasets: new Map([[matchColumn.datasetId, matchColumn.id]]),
    datasetColumns: [matchColumn],
  });
}

function _drawLiveLayer(layer: MapLayer.T) {
  const render = makeLayerRender({
    layer,
    layerQueryStates: new Map([
      [
        layer.id,
        {
          data: {
            type: "rows",
            queryResult: createQueryResult(ROWS),
            didAutoLimit: false,
            categoryValueName: COMPUTED_CATEGORY_NAME,
          },
          isLoading: false,
          isRefreshing: false,
          error: undefined,
          refetch: noop,
        },
      ],
    ]),
    geometryCache: createLayerGeometryCache(),
    jitterSalt: "map-salt",
  });
  const source = render.layerSpec?.sources[MapLayerIds.toSourceId(layer.id)];
  return { render, drawnFeatures: source?.data.features ?? [] };
}

describe("a live stack of clinics colored by a hidden category", () => {
  it("fans out the clinics and keeps each one's class", () => {
    const [layer] = _createLocatedClinicConfig().layers;

    const { drawnFeatures } = _drawLiveLayer(layer!);

    const positions = drawnFeatures.map(({ geometry }) => {
      return JSON.stringify((geometry as GeoJSON.Point).coordinates);
    });
    expect(new Set(positions).size).toBe(2);
    expect(
      drawnFeatures.map(({ properties }) => {
        return properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1]);
  });

  it.each([
    {
      shown: "the popup fields and the match",
      popupColumnIds: [NAME_COLUMN.id],
      rows: [
        { name: "facility_name", value: "Clinic 1" },
        { name: "location_match", value: "City center" },
      ],
    },
    {
      shown: "nothing when the popup shows no fields",
      popupColumnIds: [],
      rows: [],
    },
  ])("lists only $shown for a clicked clinic", ({ popupColumnIds, rows }) => {
    const config = _createLocatedClinicConfig(popupColumnIds);
    const layer = config.layers[0]!;
    const { render, drawnFeatures } = _drawLiveLayer(layer);

    const popup = getMapViewerPopupFromClick({
      config,
      feature: drawnFeatures[1]!,
      renderedLayerId: MapLayerIds.toLayerId(layer.id),
      placesDatasetIds: new Set(),
      categoryValueNames: new Map([[layer.id, render.categoryValueName!]]),
    });

    expect(popup?.rows).toEqual(rows);
  });
});
