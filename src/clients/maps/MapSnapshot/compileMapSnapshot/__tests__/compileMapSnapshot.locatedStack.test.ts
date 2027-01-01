import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createSnapshotLayerQueryStates } from "@/views/GisApp/MapViewer/createSnapshotLayerQueryStates/createSnapshotLayerQueryStates";
import { getMapViewerPopupFromClick } from "@/views/GisApp/MapViewer/getMapViewerPopupFromClick/getMapViewerPopupFromClick";
import {
  getFeatures,
  mockDuckDb,
  publishAndRead,
} from "./compileMapSnapshot.testHelpers";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

const NAME_COLUMN = createTextQueryColumn("facility_name");
const RISK_COLUMN = createTextQueryColumn("risk_group");

/** Two clinics found at one city center, and one found at its address. */
const ROWS = [
  {
    lat: 40,
    lon: -73,
    facility_name: "Clinic 0",
    risk_group: "Private A",
    location_match: "City center",
  },
  {
    lat: 40,
    lon: -73,
    facility_name: "Clinic 1",
    risk_group: "Private B",
    location_match: "City center",
  },
  {
    lat: 41,
    lon: -74,
    facility_name: "Clinic 2",
    risk_group: "Private A",
    location_match: "Exact address",
  },
];

/** A clinic layer colored by a column its popup leaves out. */
function _createClinicLayer(): MapLayer.T {
  const base = createQueryableLayer();
  return {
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
          { value: "Private A", color: "#0072b2", label: "Group 1" },
          { value: "Private B", color: "#e69f00", label: "Group 2" },
        ],
        other: { color: "#969696", label: "Other" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: { columnIds: [NAME_COLUMN.id], action: undefined },
  };
}

/** `layer` the way a dataset with location settings is drawn and published. */
function _withLocationSettings(layer: MapLayer.T): MapLayer.T {
  const matchColumn = createTextQueryColumn(
    "location_match",
    LocatedDatasets.getSourceDatasetIdFromLayer(layer),
  ).baseColumn as DatasetColumn.T;
  const config = withLocatedDatasetDefaults({
    mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
    locatedDatasets: new Map([[matchColumn.datasetId, matchColumn.id]]),
    datasetColumns: [matchColumn],
  });
  return config.layers[0]!;
}

async function _publishLocatedClinics(): Promise<{
  fileText: string;
  stored: MapSnapshot;
}> {
  return await publishAndRead(
    compileMapSnapshot,
    _withLocationSettings(_createClinicLayer()),
  );
}

/** The features a public page draws for the published layer. */
function _drawPublishedFeatures(
  snapshot: MapSnapshot,
): readonly GeoJSON.Feature[] {
  const layer = snapshot.config.layers[0]!;
  const render = makeLayerRender({
    layer,
    layerQueryStates: createSnapshotLayerQueryStates(snapshot),
    geometryCache: createLayerGeometryCache(),
    jitterSalt: "",
  });
  return (
    render.layerSpec?.sources[MapLayerIds.toSourceId(layer.id)]?.data
      .features ?? []
  );
}

function _getCoordinates(
  features: readonly GeoJSON.Feature[],
): GeoJSON.Position[] {
  return features.map(({ geometry }) => {
    return (geometry as GeoJSON.Point).coordinates;
  });
}

describe("compileMapSnapshot with clinics stacked on one found location", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
    mockDuckDb(runQueryMock, { rows: ROWS });
  });

  it("publishes every clinic at its found coordinates", async () => {
    const { stored } = await _publishLocatedClinics();

    expect(_getCoordinates(getFeatures(stored))).toEqual([
      [-73, 40],
      [-73, 40],
      [-74, 41],
    ]);
  });

  it("draws the stacked clinics apart and the lone clinic in place", async () => {
    const { stored } = await _publishLocatedClinics();

    const [first, second, lone] = _getCoordinates(
      _drawPublishedFeatures(stored),
    );
    expect(first).not.toEqual(second);
    expect(first).not.toEqual([-73, 40]);
    expect(second).not.toEqual([-73, 40]);
    expect(lone).toEqual([-74, 41]);
  });

  it("colors each fanned-out clinic by its own hidden category", async () => {
    const { stored } = await _publishLocatedClinics();

    expect(
      _drawPublishedFeatures(stored).map((feature) => {
        return feature.properties?.__avandar_class_index;
      }),
    ).toEqual([0, 1, 0]);
  });

  it("publishes no value of the color column its popup leaves out", async () => {
    const { fileText } = await _publishLocatedClinics();

    expect(fileText).not.toContain("Private A");
    expect(fileText).not.toContain("Private B");
  });

  it("lists only the popup fields and the match for a fanned-out clinic", async () => {
    const { stored } = await _publishLocatedClinics();
    const layer = stored.config.layers[0]!;

    const popup = getMapViewerPopupFromClick({
      config: stored.config,
      feature: _drawPublishedFeatures(stored)[1]!,
      renderedLayerId: MapLayerIds.toLayerId(layer.id),
      placesDatasetIds: new Set(),
      categoryValueNames: new Map(),
    });

    expect(popup?.rows).toEqual([
      { name: "facility_name", value: "Clinic 1" },
      { name: "location_match", value: "City center" },
    ]);
  });
});
