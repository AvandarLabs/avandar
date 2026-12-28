import { uuid } from "$/lib/uuid.ts";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig.ts";
import {
  createEmptyVersion4Json,
  createEmptyVersion5Json,
  omitExportFields,
  omitFeatureListField,
  omitSpatialFilterField,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/__tests__/schemaTestFixtures.ts";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

/** A version 5 config with a blank export disclaimer string. */
export function createVersion5BlankDisclaimerJson(): Record<string, unknown> {
  const json = createEmptyVersion5Json();
  return {
    ...json,
    exportLayout: { ...json.exportLayout, disclaimer: "" },
  };
}

/**
 * A version 5 config whose layer lists one value as both disputed and
 * undetermined.
 */
export function createVersion5OverlappingDisputedJson(): Record<
  string,
  unknown
> {
  const layer = MapLayer.createArea("Admin 1");
  return {
    ...createEmptyVersion5Json(),
    layers: [
      {
        ...omitSpatialFilterField(layer),
        disputedStatusColumn: {
          type: "queryColumn",
          column: uuid<QueryColumn.Id>(),
        },
        disputedStatusValues: {
          disputed: ["Disputed"],
          undetermined: ["Disputed"],
        },
      },
    ],
  };
}

/** A version 4 config whose buffer layer has a mismatched sensitivity mode. */
export function createMismatchedBufferJson(): Record<string, unknown> {
  const source = {
    ...MapLayer.createArea("Cases"),
    geoBinding: {
      type: "geometryColumn" as const,
      column: uuid<QueryColumn.Id>(),
      encoding: "geojson" as const,
      family: "polygon" as const,
      simplification: undefined,
      sourceCrs: undefined,
    },
  };
  const buffer = {
    ...MapLayer.withSensitivity(MapLayer.createArea("Buffer of Cases"), {
      mode: "aggregateOnly",
      minCellCount: 5,
      minGeoLevel: "district",
    }),
    geoBinding: {
      type: "bufferOfLayer" as const,
      layerId: source.id,
      distanceMeters: 1000,
      dissolve: false,
    },
  };
  return {
    ...createEmptyVersion4Json(),
    layers: [omitExportFields(source), omitExportFields(buffer)],
  };
}

/** A version 5 ZIP layer: a 5-color ramp classified by one manual break. */
export function createVersion5JsonWithGraduatedLayer(): Record<
  string,
  unknown
> {
  const layer = MapLayer.createArea("ZIP coverage");
  return {
    ...createEmptyVersion5Json(),
    layers: [
      {
        ...omitSpatialFilterField(layer),
        symbology: {
          ...MapLayer.createDefaultFillSymbology(),
          color: {
            type: "graduated",
            value: {
              type: "areaAggregation",
              outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
            },
            ramp: ["#eff3ff", "#bdd7e7", "#6baed6", "#2171b5", "#08306b"],
            classification: { method: "manual", breaks: [95] },
            normalization: undefined,
            noData: { color: "#ced4da", label: "" },
          },
        },
        legend: {
          ...layer.legend,
          breaks: [
            { lower: undefined, upper: 95 },
            { lower: 95, upper: undefined },
          ],
          entries: [
            { type: "value", color: "#eff3ff", label: "< 95", count: 3 },
            { type: "value", color: "#bdd7e7", label: "≥ 95", count: 4 },
            { type: "noData", color: "#ced4da", label: "", count: 1 },
          ],
        },
      },
    ],
  };
}

/** A version 6 ZIP layer with one custom class label and one unset. */
export function createGraduatedAreaLayer(): MapLayer.T {
  const layer = MapLayer.createArea("ZIP coverage");
  return {
    ...layer,
    symbology: {
      ...MapLayer.createDefaultFillSymbology(),
      color: {
        type: "graduated",
        value: {
          type: "areaAggregation",
          outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
        },
        ramp: ["#d7301f", "#d9d9d9"],
        classification: { method: "manual", breaks: [0.95] },
        normalization: undefined,
        noData: { color: "#ced4da", label: "" },
        classLabels: ["Below 95%", undefined],
      },
    },
  };
}

/** A version 6 polygon source layer and a buffer of it, before unit fields. */
export function createVersion6BufferJson(): Record<string, unknown> {
  const config = AvaMapConfig.makeEmpty();
  const source = {
    ...MapLayer.createArea("Sites"),
    geoBinding: {
      type: "geometryColumn" as const,
      column: uuid<QueryColumn.Id>(),
      encoding: "wkt" as const,
      family: "polygon" as const,
      simplification: undefined,
      sourceCrs: undefined,
    },
  };
  const buffer = {
    ...MapLayer.createArea("Buffer of Sites"),
    geoBinding: {
      type: "bufferOfLayer" as const,
      layerId: source.id,
      distanceMeters: 805,
      dissolve: false,
    },
  };
  return {
    __type: config.__type,
    version: 6,
    basemap: config.basemap,
    view: config.view,
    bookmarks: config.bookmarks,
    layers: [omitSpatialFilterField(source), omitSpatialFilterField(buffer)],
    annotations: config.annotations,
    annotationsZIndex: 0,
    exportLayout: omitFeatureListField(config.exportLayout),
  };
}

/** A version 8 config whose export prints a one-layer feature list. */
export function createVersion8FeatureListJson(
  options: Readonly<{ maxRows?: number; hasSort?: boolean }> = {},
): Record<string, unknown> {
  const layer = MapLayer.makeEmpty("Schools");
  const columnId = uuid<QueryColumn.Id>();
  return {
    ...AvaMapConfig.makeEmpty(),
    version: 8,
    layers: [layer],
    exportLayout: {
      ...AvaMapConfig.defaultExportLayout,
      featureList: {
        layerId: layer.id,
        columnIds: [columnId],
        sort:
          options.hasSort === false
            ? undefined
            : { columnId, direction: "desc" },
        maxRows: options.maxRows ?? 200,
      },
    },
  };
}
