/**
 * Integration tests for the editor's feature drawer over a layer whose dataset
 * has location settings: one feature's fields and a cluster's table show how
 * each address matched, as the published map's popup does.
 */
import { noop } from "@avandar/utils";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { render, screen } from "@/test-utils";
import { GisAppFeatureDrawer } from "@/views/GisApp/GisAppFeatureDrawer";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  createTestClusterMapRef,
  TEST_CLUSTER_SELECTION,
} from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/__tests__/ClusterFeatureTable.testFixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";

// The export sheet reads the workspace and the basemap, which no test needs.
vi.mock("@/views/GisApp/GisAppExportSurfaces", () => {
  return {
    GisAppExportSurfaces: () => {
      return null;
    },
  };
});

/** Place actions of a map with no places dataset, so none are offered. */
const NO_PLACE_ACTIONS = {
  placesDatasetIds: new Set<Dataset.Id>(),
  onEdit: noop,
  onMove: noop,
  onDelete: noop,
};

const NAME_COLUMN = createTextQueryColumn("facility_name");
const RISK_COLUMN = createTextQueryColumn("risk_group");
const COMPUTED_CATEGORY_NAME = "__avandar_category_value";

const CLINIC: GeoJSON.Feature = {
  type: "Feature",
  id: 7,
  geometry: { type: "Point", coordinates: [-73, 40] },
  properties: {
    lat: 40,
    lon: -73,
    facility_name: "Clinic A",
    risk_group: "High",
    location_match: "City center",
    [COMPUTED_CATEGORY_NAME]: "High",
  },
};

type PopupColumnIds = MapLayer.T["popup"]["columnIds"];

function _createClinicLayer(columnIds: PopupColumnIds): MapLayer.T {
  const base = createQueryableLayer();
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, NAME_COLUMN, RISK_COLUMN],
    },
    popup: { columnIds, action: undefined },
  };
}

type DrawerOptions = Readonly<{
  columnIds: PopupColumnIds;
  content: "feature" | "cluster";
  hasLocationSettings?: boolean;
}>;

/**
 * Opens the drawer on one clinic or on a cluster of it, in an editor holding
 * the saved layer and the config it is drawn from. Returns the saved config.
 */
async function _openDrawer(options: DrawerOptions): Promise<AvaMapConfig.T> {
  const { content, hasLocationSettings = true } = options;
  const layer = _createClinicLayer(options.columnIds);
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
  const matchColumn = createTextQueryColumn("location_match", datasetId)
    .baseColumn as DatasetColumn.T;
  const mapConfig = { ...AvaMapConfig.makeEmpty(), layers: [layer] };
  const { mapRef } = createTestClusterMapRef(async () => {
    return [CLINIC];
  });
  const app = createPartialDoubleForTest<GisAppState>({
    mapConfig,
    locatedMapConfig: withLocatedDatasetDefaults({
      mapConfig,
      locatedDatasets: new Map(
        hasLocationSettings ? [[datasetId, matchColumn.id]] : [],
      ),
      datasetColumns: [matchColumn],
    }),
    selectedLayer: layer,
    selectedFeature: content === "feature" ? CLINIC : undefined,
    selectedCluster: content === "cluster" ? TEST_CLUSTER_SELECTION : undefined,
    isInspectorOpen: true,
    categoryValueNames: new Map([[layer.id, COMPUTED_CATEGORY_NAME]]),
    mapInstance: { mapRef },
    closeInspector: noop,
    onRowClick: noop,
    onBackToTable: noop,
  });
  render(
    <GisAppFeatureDrawer
      app={app}
      canvasRef={createRef<HTMLDivElement>()}
      isFeatureListOpen={false}
      isExportOpen={false}
      setIsExportOpen={noop}
      placeActions={NO_PLACE_ACTIONS}
    />,
  );
  if (content === "cluster") {
    await screen.findByRole("table");
  }
  return mapConfig;
}

describe("one feature of a located layer in the editor's drawer", () => {
  it("leaves the saved popup without the match it shows", async () => {
    const { layers } = await _openDrawer({
      columnIds: [NAME_COLUMN.id],
      content: "feature",
    });

    expect(screen.getByText("City center")).toBeInTheDocument();
    expect(layers[0]?.popup.columnIds).toEqual([NAME_COLUMN.id]);
  });

  it.each<{ popup: string; columnIds: PopupColumnIds }>([
    { popup: "lists fields", columnIds: [NAME_COLUMN.id] },
    { popup: "shows all fields", columnIds: "all" },
  ])(
    "shows how its address matched once when the popup $popup",
    async ({ columnIds }) => {
      await _openDrawer({ columnIds, content: "feature" });

      expect(screen.getByText("Clinic A")).toBeInTheDocument();
      expect(screen.getAllByText("location_match")).toHaveLength(1);
      expect(screen.getAllByText("City center")).toHaveLength(1);
    },
  );

  it("still hides a field the popup leaves out", async () => {
    await _openDrawer({ columnIds: [NAME_COLUMN.id], content: "feature" });

    expect(screen.queryByText("risk_group")).not.toBeInTheDocument();
    expect(screen.queryByText(COMPUTED_CATEGORY_NAME)).not.toBeInTheDocument();
  });

  it("shows no field when the popup shows none", async () => {
    await _openDrawer({ columnIds: [], content: "feature" });

    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(screen.queryByText("City center")).not.toBeInTheDocument();
  });

  it("shows only the listed field when the dataset has no location settings", async () => {
    await _openDrawer({
      columnIds: [NAME_COLUMN.id],
      content: "feature",
      hasLocationSettings: false,
    });

    expect(screen.getByText("Clinic A")).toBeInTheDocument();
    expect(screen.queryByText("City center")).not.toBeInTheDocument();
  });
});

/** The names over the cluster table's columns, without its button column. */
function _getTableHeaders(): string[] {
  return screen
    .getAllByRole("columnheader")
    .map(({ textContent }) => {
      return textContent ?? "";
    })
    .filter((header) => {
      return header !== "";
    });
}

describe("a cluster of a located layer in the editor's drawer", () => {
  it.each<{ popup: string; columnIds: PopupColumnIds; headers: string[] }>([
    {
      popup: "lists fields",
      columnIds: [NAME_COLUMN.id],
      headers: ["facility_name", "location_match"],
    },
    {
      popup: "shows all fields",
      columnIds: "all",
      headers: ["lat", "lon", "facility_name", "risk_group", "location_match"],
    },
  ])(
    "has one column for how each address matched when the popup $popup",
    async ({ columnIds, headers }) => {
      await _openDrawer({ columnIds, content: "cluster" });

      expect(_getTableHeaders()).toEqual(headers);
      expect(screen.getByRole("cell", { name: "City center" })).toBeVisible();
    },
  );

  it("falls back to the feature id when the popup shows no fields", async () => {
    await _openDrawer({ columnIds: [], content: "cluster" });

    expect(_getTableHeaders()).toEqual(["id"]);
    expect(screen.getByRole("cell", { name: "7" })).toBeVisible();
  });

  it("has only the listed column when the dataset has no location settings", async () => {
    await _openDrawer({
      columnIds: [NAME_COLUMN.id],
      content: "cluster",
      hasLocationSettings: false,
    });

    expect(_getTableHeaders()).toEqual(["facility_name"]);
  });
});
