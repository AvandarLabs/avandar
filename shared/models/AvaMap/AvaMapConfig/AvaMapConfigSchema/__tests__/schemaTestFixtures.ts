import { uuid } from "$/lib/uuid.ts";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig.ts";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

/* oxlint-disable typescript/explicit-module-boundary-types --
   Test JSON fixtures infer return types from `as const` payloads */

/** Wave c layer available to ava map config schema tests. */
export const waveCLayer = MapLayer.makeEmpty("Cases");
/** Text annotation available to ava map config schema tests. */
export const textAnnotation: AvaMapConfig.AnnotationFeature = {
  id: uuid<AvaMapConfig.AnnotationFeatureId>(),
  kind: "text",
  geometry: { type: "Point", coordinates: [29.2, -1.7] },
  text: "Goma",
  sizePx: 14,
  color: "#3b82f6",
};
/** Unit square available to ava map config schema tests. */
export const unitSquare: AvaMapConfig.AoiPolygon = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  ],
};

/** Creates version1 JSON. */
export function createVersion1Json() {
  return {
    __type: "AvaMapConfig",
    version: 1,
    basemap: { type: "builtIn", style: "avandar" },
    view: { center: [-119.4, 36.8], zoom: 6 },
    bookmarks: [],
    layers: [],
  } as const;
}

/** Creates version2 JSON. */
export function createVersion2Json() {
  return {
    ...createVersion1Json(),
    version: 2,
  } as const;
}

/**
 * Generic over a `Pick`, rather than fixed to `MapLayer.T`, so this composes
 * with `omitExportFields` in either order: the inner call's return type
 * already lacks some `MapLayer.T` keys, so it would not satisfy a parameter
 * typed as the full `MapLayer.T`.
 */
export function omitOverlayFields<
  T extends Pick<MapLayer.T, "timeColumn" | "applyAoiFilter">,
>(layer: T) {
  const {
    timeColumn: _timeColumn,
    applyAoiFilter: _applyAoiFilter,
    ...legacyLayer
  } = layer;
  return legacyLayer;
}

/** Creates version3 JSON. */
export function createVersion3Json() {
  return {
    __type: "AvaMapConfig",
    version: 3,
    basemap: { type: "builtIn", style: "avandar" },
    view: AvaMapConfig.defaultViewState,
    bookmarks: [],
    layers: [omitOverlayFields(omitExportFields(waveCLayer))],
  };
}

/** Creates empty version4 JSON. */
export function createEmptyVersion4Json() {
  const config = AvaMapConfig.makeEmpty();
  return {
    __type: config.__type,
    version: 4,
    basemap: config.basemap,
    view: config.view,
    bookmarks: config.bookmarks,
    layers: config.layers,
    annotations: config.annotations,
    annotationsZIndex: config.annotationsZIndex,
  };
}

/** Creates version4 reversed time JSON. */
export function createVersion4ReversedTimeJson() {
  return {
    ...createEmptyVersion4Json(),
    timeRange: {
      start: "2026-08-02T00:00:00.000Z",
      end: "2026-08-01T00:00:00.000Z",
    },
  };
}

/**
 * Strips the spatial filter, which version 7 added to every layer, so a
 * current layer can stand in for one persisted under an older version.
 */
export function omitSpatialFilterField<
  T extends Pick<MapLayer.T, "spatialFilter">,
>(layer: T) {
  const { spatialFilter: _spatialFilter, ...legacyLayer } = layer;
  return legacyLayer;
}

/**
 * Generic for the same reason as `omitOverlayFields` above: it must accept
 * `omitOverlayFields`'s already-narrowed return type, not just a full
 * `MapLayer.T`. Strips every field version 5 and later added to a layer.
 */
export function omitExportFields<
  T extends Pick<
    MapLayer.T,
    "disputedStatusColumn" | "disputedStatusValues" | "spatialFilter"
  >,
>(layer: T) {
  const {
    disputedStatusColumn: _disputedStatusColumn,
    disputedStatusValues: _disputedStatusValues,
    ...legacyLayer
  } = layer;
  return omitSpatialFilterField(legacyLayer);
}

/** Creates version4 cyclic buffer JSON. */
export function createVersion4CyclicBufferJson() {
  const layer = MapLayer.createArea("Buffer of itself");
  return {
    ...createEmptyVersion4Json(),
    layers: [
      {
        ...omitExportFields(layer),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: layer.id,
          distanceMeters: 1000,
          dissolve: false,
        },
      },
    ],
  };
}

/** Creates missing buffer source JSON. */
export function createMissingBufferSourceJson() {
  const buffer = MapLayer.createArea("Buffer of missing layer");
  return {
    ...createEmptyVersion4Json(),
    layers: [
      {
        ...omitExportFields(buffer),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: uuid<MapLayer.Id>(),
          distanceMeters: 1000,
          dissolve: false,
        },
      },
    ],
  };
}

/** Creates version4 two layer buffer cycle JSON. */
export function createVersion4TwoLayerBufferCycleJson() {
  const layerA = MapLayer.createArea("Buffer of B");
  const layerB = MapLayer.createArea("Buffer of A");
  return {
    ...createEmptyVersion4Json(),
    layers: [
      {
        ...omitExportFields(layerA),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: layerB.id,
          distanceMeters: 1000,
          dissolve: false,
        },
      },
      {
        ...omitExportFields(layerB),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: layerA.id,
          distanceMeters: 1000,
          dissolve: false,
        },
      },
    ],
  };
}

/** Creates valid buffer JSON. */
export function createValidBufferJson() {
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
    ...MapLayer.createArea("Buffer of Cases"),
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

/** Creates version4 JSON with layer. */
export function createVersion4JsonWithLayer() {
  const config = AvaMapConfig.makeEmpty();
  return {
    __type: config.__type,
    version: 4,
    basemap: config.basemap,
    view: config.view,
    bookmarks: config.bookmarks,
    layers: [omitExportFields(waveCLayer)],
    annotations: config.annotations,
    annotationsZIndex: 0,
  };
}

/** Creates empty version5 JSON. */
export function createEmptyVersion5Json() {
  const config = AvaMapConfig.makeEmpty();
  return {
    __type: config.__type,
    version: 5,
    basemap: config.basemap,
    view: config.view,
    bookmarks: config.bookmarks,
    layers: config.layers,
    annotations: config.annotations,
    annotationsZIndex: config.annotationsZIndex,
    exportLayout: omitFeatureListField(config.exportLayout),
  };
}

/**
 * Export furniture as versions 5 to 7 persist it: today's layout without the
 * `featureList` key, which their strict schemas reject.
 */
export function omitFeatureListField(exportLayout: AvaMapConfig.ExportLayout) {
  const { featureList: _featureList, ...olderExportLayout } = exportLayout;
  return olderExportLayout;
}

/** A version 7 config: today's empty map with version 7 export furniture. */
export function createEmptyVersion7Json() {
  const config = AvaMapConfig.makeEmpty();
  return {
    ...config,
    version: 7,
    exportLayout: omitFeatureListField(config.exportLayout),
  } as const;
}
