import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { getMapViewerPopupFromClick } from "@/views/GisApp/MapViewer/getMapViewerPopupFromClick/getMapViewerPopupFromClick";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const NO_PLACES: ReadonlySet<Dataset.Id> = new Set();
const LAYER = MapLayer.makeEmpty("Schools");
const CONFIG = AvaMapConfig.withLayerAdded({
  config: AvaMapConfig.makeEmpty(),
  layer: LAYER,
});
const FEATURE: GeoJSON.Feature = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [0, 0] },
  properties: {
    school_name: "PS 11",
    enrolled: 412,
    __avandar_feature_id: "f-1",
  },
};

describe("getMapViewerPopupFromClick", () => {
  it("lists a clicked feature's columns without render bookkeeping", () => {
    expect(
      getMapViewerPopupFromClick({
        config: CONFIG,
        feature: FEATURE,
        renderedLayerId: MapLayerIds.toLayerId(LAYER.id),
        placesDatasetIds: NO_PLACES,
      }),
    ).toEqual({
      layerName: "Schools",
      rows: [
        { name: "school_name", value: "PS 11" },
        { name: "enrolled", value: "412" },
      ],
    });
  });

  it("hides the category value SQL computed for the layer's color", () => {
    const layer: MapLayer.T = {
      ...LAYER,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: uuid<QueryColumn.Id>() },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const popup = getMapViewerPopupFromClick({
      config: AvaMapConfig.withLayerAdded({
        config: AvaMapConfig.makeEmpty(),
        layer,
      }),
      feature: {
        ...FEATURE,
        properties: {
          enrolled: 412,
          [CategoryValueProperty.getNameFromLayer(layer)!]: "412",
        },
      },
      renderedLayerId: MapLayerIds.toLayerId(layer.id),
      placesDatasetIds: NO_PLACES,
    });

    expect(popup?.rows).toEqual([{ name: "enrolled", value: "412" }]);
  });

  it("ignores a click on something that is not a data layer", () => {
    expect(
      getMapViewerPopupFromClick({
        config: CONFIG,
        feature: FEATURE,
        renderedLayerId: MapLayerIds.annotationFillLayer,
        placesDatasetIds: NO_PLACES,
      }),
    ).toBeUndefined();
  });

  it("hides MapLibre cluster bookkeeping", () => {
    const popup = getMapViewerPopupFromClick({
      config: CONFIG,
      feature: {
        ...FEATURE,
        properties: { ...FEATURE.properties, cluster: true, cluster_id: 7 },
      },
      renderedLayerId: MapLayerIds.toLayerId(LAYER.id),
      placesDatasetIds: NO_PLACES,
    });

    expect(
      popup?.rows.map((row) => {
        return row.name;
      }),
    ).toEqual(["school_name", "enrolled"]);
  });

  describe("location and place fields", () => {
    const dataset = Model.make("Dataset", {
      id: "places-ds",
      name: "places",
    }) as Dataset.T;
    const columns = ["lat", "lng", "name", "place_id"].map(
      (name, columnIdx) => {
        return QueryColumn.makeFromDatasetColumn(
          Model.make("DatasetColumn", {
            id: `dc_${name}`,
            datasetId: dataset.id,
            name,
            originalName: name,
            dataType: "varchar",
            columnIdx,
          }) as DatasetColumn.T,
        );
      },
    );
    const feature: GeoJSON.Feature = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [0, 0] },
      properties: { lat: 1, lng: 2, name: "Clinic", place_id: "p-1" },
    };

    function _popupNames({
      columnIds,
      placesDatasetIds,
      queryColumns = columns,
      properties = feature.properties,
    }: {
      columnIds: "all" | string[];
      placesDatasetIds: ReadonlySet<Dataset.Id>;
      queryColumns?: QueryColumn.T[];
      properties?: GeoJSON.GeoJsonProperties;
    }): string[] | undefined {
      const base = MapLayer.makeEmpty("Clinics");
      const layer: MapLayer.T = {
        ...base,
        source: {
          ...base.source,
          dataSource: dataset,
          queryColumns,
          sourceColumns: columns,
        },
        geoBinding: {
          type: "latLngColumns",
          latitude: columns[0]!.id,
          longitude: columns[1]!.id,
        } as MapLayer.T["geoBinding"],
        popup: { ...base.popup, columnIds: columnIds as never },
      };
      return getMapViewerPopupFromClick({
        config: AvaMapConfig.withLayerAdded({
          config: AvaMapConfig.makeEmpty(),
          layer,
        }),
        feature: { ...feature, properties },
        renderedLayerId: MapLayerIds.toLayerId(layer.id),
        placesDatasetIds,
      })?.rows.map((row) => {
        return row.name;
      });
    }

    it("hides bound lat/lng columns when the popup shows all fields", () => {
      expect(
        _popupNames({ columnIds: "all", placesDatasetIds: NO_PLACES }),
      ).toEqual(["name", "place_id"]);
    });

    it("hides bound lat/lng columns even when the popup lists them", () => {
      expect(
        _popupNames({
          columnIds: [columns[0]!.id, columns[2]!.id],
          placesDatasetIds: NO_PLACES,
        }),
      ).toEqual(["name"]);
    });

    it("hides place_id on a places layer", () => {
      expect(
        _popupNames({
          columnIds: "all",
          placesDatasetIds: new Set([dataset.id]),
        }),
      ).toEqual(["name"]);
    });

    it("hides place_id on a places layer that queries it under another name", () => {
      const aliasedPlaceId: QueryColumn.T = {
        ...QueryColumn.makeFromDatasetColumn(
          columns[3]!.baseColumn as DatasetColumn.T,
        ),
        outputAlias: "identifier",
      };

      expect(
        _popupNames({
          columnIds: "all",
          placesDatasetIds: new Set([dataset.id]),
          queryColumns: [...columns.slice(0, 3), aliasedPlaceId],
          properties: { name: "Clinic", identifier: "p-1" },
        }),
      ).toEqual(["name"]);
    });
  });
});
