/**
 * Integration tests for opening a feature from the feature list of a layer
 * whose dataset has location settings: the row's popup shows how its address
 * matched, as a map click on the same feature does.
 */
import { noop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRef, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { getFeatureListQueryColumns } from "@/clients/maps/MapLayerFeatureList/getFeatureListQueryColumns/getFeatureListQueryColumns";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { fireEvent, render, screen, within } from "@/test-utils";
import { GisAppFeatureDrawer } from "@/views/GisApp/GisAppFeatureDrawer";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { FetchMapLayerFeatureListOptions } from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

const { downloadRowsAsCsvMock, onMapFeatureClickMock, ROW_VALUES } = vi.hoisted(
  () => {
    return {
      downloadRowsAsCsvMock: vi.fn(),
      onMapFeatureClickMock: vi.fn(),
      ROW_VALUES: {
        facility_name: "Clinic A",
        risk_group: "High",
        location_match: "City center",
      } as Record<string, string>,
    };
  },
);

// The export sheet reads the workspace and the basemap, which no test needs.
vi.mock("@/views/GisApp/GisAppExportSurfaces", () => {
  return {
    GisAppExportSurfaces: () => {
      return null;
    },
  };
});

vi.mock("@/views/DataExplorerApp/downloadRowsAsCsv", () => {
  return { downloadRowsAsCsv: downloadRowsAsCsvMock };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[]];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [[]];
      },
    },
  };
});

// Answers the list query with the columns the queried layer asks for, since
// no test database holds the rows.
vi.mock("@/clients/maps/MapLayerFeatureList/fetchMapLayerFeatureList", () => {
  return {
    fetchMapLayerFeatureList: async (
      options: FetchMapLayerFeatureListOptions,
    ) => {
      const layer = options.config.layers.find((candidate) => {
        return candidate.id === options.layerId;
      })!;
      const names = getFeatureListQueryColumns(layer, options.columnIds).map(
        QueryColumn.getDerivedColumnName,
      );
      return {
        columns: names.map((name) => {
          return { key: name, label: name, kind: "source" };
        }),
        rows: [
          {
            ...Object.fromEntries(
              names.map((name) => {
                return [name, ROW_VALUES[name]];
              }),
            ),
            __avandar_longitude: -73,
            __avandar_latitude: 40,
          },
        ],
        totalCount: 1,
        distanceUnit: undefined,
      };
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

type PopupColumnIds = MapLayer.T["popup"]["columnIds"];

function _createClinicMap(columnIds: PopupColumnIds): {
  layer: MapLayer.T;
  mapConfig: AvaMapConfig.T;
  locatedMapConfig: AvaMapConfig.T;
} {
  const base = createQueryableLayer();
  const layer: MapLayer.T = {
    ...base,
    source: { ...base.source, queryColumns: [NAME_COLUMN, RISK_COLUMN] },
    popup: { columnIds, action: undefined },
  };
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
  const matchColumn = createTextQueryColumn("location_match", datasetId)
    .baseColumn as DatasetColumn.T;
  const mapConfig = { ...AvaMapConfig.makeEmpty(), layers: [layer] };
  const locatedMapConfig = withLocatedDatasetDefaults({
    mapConfig,
    locatedDatasets: new Map([[datasetId, matchColumn.id]]),
    datasetColumns: [matchColumn],
  });
  return { layer, mapConfig, locatedMapConfig };
}

/** The drawer slot of an editor with the layer's feature list open. */
function FeatureListHarness({
  map,
}: Readonly<{ map: ReturnType<typeof _createClinicMap> }>): ReactNode {
  const { layer, mapConfig, locatedMapConfig } = map;
  const [feature, setFeature] = useState<GeoJSON.Feature>();
  const app = createPartialDoubleForTest<GisAppState>({
    mapConfig,
    locatedMapConfig,
    avaMap: { workspaceId: "workspace" } as GisAppState["avaMap"],
    featureListLayerId: layer.id,
    selectedLayer: feature ? layer : undefined,
    selectedFeature: feature,
    selectedCluster: undefined,
    isInspectorOpen: feature !== undefined,
    categoryValueNames: new Map(),
    mapInstance: { mapRef: { current: undefined } },
    onMapFeatureClick: (clicked: GeoJSON.Feature, layerId: string) => {
      onMapFeatureClickMock(clicked, layerId);
      setFeature(clicked);
    },
    closeFeatureList: noop,
    closeInspector: noop,
    onRowClick: noop,
    onBackToTable: noop,
  });
  return (
    <GisAppFeatureDrawer
      app={app}
      canvasRef={createRef<HTMLDivElement>()}
      isFeatureListOpen
      isExportOpen={false}
      setIsExportOpen={noop}
      placeActions={NO_PLACE_ACTIONS}
    />
  );
}

async function _openList(
  columnIds: PopupColumnIds,
): Promise<ReturnType<typeof _createClinicMap>> {
  const map = _createClinicMap(columnIds);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FeatureListHarness map={map} />
    </QueryClientProvider>,
  );
  await screen.findByRole("table", { hidden: true });
  return map;
}

function _selectFirstRow(): void {
  const row = screen.getAllByRole("row", { hidden: true })[1]!;
  fireEvent.click(within(row).getByRole("button", { hidden: true }));
}

describe("a feature opened from a located layer's list", () => {
  beforeEach(() => {
    downloadRowsAsCsvMock.mockReset();
    onMapFeatureClickMock.mockReset();
  });

  it.each<{ popup: string; columnIds: PopupColumnIds }>([
    { popup: "lists fields", columnIds: [NAME_COLUMN.id] },
    { popup: "shows all fields", columnIds: "all" },
  ])(
    "shows how its address matched once when the popup $popup",
    async ({ columnIds }) => {
      const { layer, mapConfig } = await _openList(columnIds);
      _selectFirstRow();

      expect(screen.getByText("Clinic A")).toBeInTheDocument();
      expect(screen.getAllByText("location_match")).toHaveLength(1);
      expect(screen.getAllByText("City center")).toHaveLength(1);
      expect(mapConfig.layers).toEqual([layer]);
      expect(layer.popup.columnIds).toEqual(columnIds);
      expect(onMapFeatureClickMock.mock.calls[0]?.[0].geometry).toEqual({
        type: "Point",
        coordinates: [-73, 40],
      });
    },
  );

  it("still hides a field the popup leaves out", async () => {
    await _openList([NAME_COLUMN.id]);
    _selectFirstRow();

    expect(screen.queryByText("risk_group")).not.toBeInTheDocument();
  });

  it("shows no field when the popup shows none", async () => {
    await _openList([]);
    _selectFirstRow();

    expect(screen.queryByText("location_match")).not.toBeInTheDocument();
    expect(screen.queryByText("City center")).not.toBeInTheDocument();
  });

  it("downloads how each address matched with the list", async () => {
    await _openList([NAME_COLUMN.id]);
    fireEvent.click(
      screen.getByRole("button", { name: "Download CSV", hidden: true }),
    );

    expect(downloadRowsAsCsvMock).toHaveBeenCalledWith([
      { facility_name: "Clinic A", location_match: "City center" },
    ]);
  });
});
