// @vitest-environment happy-dom
/**
 * Integration tests for the legends a map derives from its data when a layer
 * is drawn from a copy that loads extra columns: the GIS editor saves them
 * with the layer, and the live viewer lists them.
 */
import { Model } from "@avandar/models";
import { noop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { act, renderHook, TestProviders } from "@/test-utils";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import {
  CLINIC_ROWS,
  LEGEND_EDITS,
  RISK_COLORED_LAYER,
  RISK_COLUMN,
} from "./locatedLayerLegends.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LegendEdit } from "./locatedLayerLegends.fixtures";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";
import type { GisAppChrome } from "@/views/GisApp/useGisApp/useGisAppChrome";

const mocks = vi.hoisted(() => {
  return {
    datasetColumns: [] as unknown[],
    layerQueryStates: new Map<string, unknown>(),
    locatedDatasets: new Map<string, string>(),
    placesDatasetIds: new Set<string>(),
    saveMapConfig: vi.fn(),
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      saveMapConfig: mocks.saveMapConfig,
      QueryKeys: {
        getAll: () => {
          return ["AvaMap", "getAll"];
        },
      },
    },
  };
});
vi.mock("@/config/AvaQueryClient", () => {
  return { AvaQueryClient: { invalidateQueries: vi.fn() } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[], false];
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [mocks.datasetColumns, false, { isSuccess: true }];
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [undefined, false, { isSuccess: false }];
      },
    },
  };
});
vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: () => {
        return mocks.placesDatasetIds;
      },
    },
  };
});
vi.mock(
  "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/useLocatedDatasets",
  () => {
    return {
      useLocatedDatasets: () => {
        return mocks.locatedDatasets;
      },
    };
  },
);
vi.mock("@/views/GisApp/layers/useMapLayersData/useMapLayersData", () => {
  return {
    useMapLayersData: () => {
      return mocks.layerQueryStates;
    },
  };
});
vi.mock(
  "@/views/GisApp/useRequestSpatialExtension/useRequestSpatialExtension",
  () => {
    return { useRequestSpatialExtension: vi.fn() };
  },
);

const { useAvaMapEditor } =
  await import("@/views/GisApp/useAvaMapEditor/useAvaMapEditor");
const { useGisAppRendering } =
  await import("@/views/GisApp/useGisApp/useGisAppRendering");
const { useHydratedMapSources } =
  await import("@/views/GisApp/useGisApp/MapSourceHydration/useHydratedMapSources/useHydratedMapSources");
const { useLiveMapViewerState } =
  await import("@/views/GisApp/MapViewer/useLiveMapViewerState");

const JITTER_SALT = "map-salt";
/** Gives the dataset a layer draws the location settings of a geocoded one. */
function _mockLocationSettings(layer: MapLayer.T): void {
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
  const { baseColumn } = createTextQueryColumn("location_match", datasetId);
  mocks.datasetColumns = [baseColumn];
  mocks.locatedDatasets = new Map([[datasetId, baseColumn.id]]);
}

/** Answers a layer's query with the clinics. */
function _mockClinicRows(layer: MapLayer.T): void {
  const queryState: MapLayerQueryState = {
    data: {
      type: "rows",
      queryResult: createQueryResult(CLINIC_ROWS),
      didAutoLimit: false,
    },
    isLoading: false,
    isRefreshing: false,
    error: undefined,
    refetch: noop,
  };
  mocks.layerQueryStates = new Map([[layer.id, queryState]]);
}

function _createAvaMap(layer: MapLayer.T): AvaMap.T {
  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Clinics",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
  });
}

/** Opens a map of `layer` in the editor, drawing it and keeping its legend. */
function _openEditor(layer: MapLayer.T) {
  const avaMap = _createAvaMap(layer);
  const chrome = createPartialDoubleForTest<GisAppChrome>({
    requestFitBounds: noop,
  });
  return renderHook(
    () => {
      const editor = useHydratedMapSources({
        editor: useAvaMapEditor(avaMap),
        workspaceId: avaMap.workspaceId,
      });
      useGisAppRendering({ avaMap, jitterSalt: JITTER_SALT, chrome, editor });
      return editor;
    },
    { wrapper: TestProviders },
  );
}

/** Edits and saves a map of `layer`, and returns the layer as it reopens. */
async function _saveEditedLayer(
  options: Readonly<Pick<LegendEdit, "layer" | "update">>,
): Promise<MapLayer.T> {
  _mockClinicRows(options.layer);
  const { result, unmount } = _openEditor(options.layer);
  act(() => {
    result.current.updateConfig((current) => {
      return { ...current, layers: current.layers.map(options.update) };
    });
  });
  await act(async () => {
    result.current.saveNow();
  });
  unmount();
  const { mapConfig } = mocks.saveMapConfig.mock.lastCall![0];
  return AvaMapConfigSchema.fromJson(AvaMapConfigSchema.toJson(mapConfig))
    .layers[0]!;
}

/** `layer` without its source columns, which get new ids when hydrated. */
function _omitSourceColumns(layer: MapLayer.T): MapLayer.T {
  return { ...layer, source: { ...layer.source, sourceColumns: undefined } };
}

beforeEach(() => {
  mocks.saveMapConfig.mockReset();
  mocks.layerQueryStates = new Map();
  mocks.locatedDatasets = new Map();
  mocks.placesDatasetIds = new Set();
});

describe("the legend of an edited layer whose dataset has location settings", () => {
  it.each(LEGEND_EDITS)(
    "is saved after $edit",
    async ({ layer, update, expectedLegend }) => {
      _mockLocationSettings(layer);

      const savedLayer = await _saveEditedLayer({ layer, update });

      expect(savedLayer.legend).toMatchObject(expectedLegend);
    },
  );

  it.each(LEGEND_EDITS)(
    "is saved in the same layer as without location settings after $edit",
    async ({ layer, update }) => {
      _mockLocationSettings(layer);
      const locatedLayer = await _saveEditedLayer({ layer, update });
      mocks.locatedDatasets = new Map();
      const unlocatedLayer = await _saveEditedLayer({ layer, update });

      expect(_omitSourceColumns(locatedLayer)).toEqual(
        _omitSourceColumns(unlocatedLayer),
      );
    },
  );

  it.each(LEGEND_EDITS)(
    "stays as saved after $edit when the map is reopened",
    async ({ layer, update, expectedLegend }) => {
      _mockLocationSettings(layer);
      const savedLayer = await _saveEditedLayer({ layer, update });
      mocks.layerQueryStates = new Map();

      const { result, rerender } = _openEditor(savedLayer);
      const loadingLegend = result.current.mapConfig.layers[0]?.legend;
      _mockClinicRows(layer);
      rerender();

      expect(loadingLegend).toMatchObject(expectedLegend);
      expect(result.current.mapConfig.layers[0]?.legend).toEqual(loadingLegend);
      expect(result.current.saveStatus.saveState).toBe("saved");
    },
  );
});

describe("the legend of an edited places layer", () => {
  it.each(LEGEND_EDITS)(
    "is saved after $edit",
    async ({ layer, update, expectedLegend }) => {
      const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
      mocks.datasetColumns = [
        createTextQueryColumn("place_id", datasetId).baseColumn,
      ];
      mocks.placesDatasetIds = new Set([datasetId]);

      const savedLayer = await _saveEditedLayer({ layer, update });

      expect(savedLayer.legend).toMatchObject(expectedLegend);
    },
  );
});

describe("the legend of a live map whose dataset has location settings", () => {
  it("counts each category beside the popup fields the map is drawn with", () => {
    const layer: MapLayer.T = {
      ...RISK_COLORED_LAYER,
      popup: { columnIds: [RISK_COLUMN.id], action: undefined },
    };
    _mockLocationSettings(layer);
    _mockClinicRows(layer);
    const avaMap = _createAvaMap(layer);

    const { result } = renderHook(
      () => {
        return useLiveMapViewerState({
          avaMap,
          jitterSalt: JITTER_SALT,
          camera: { type: "saved" },
        });
      },
      { wrapper: TestProviders },
    );

    const [shownLayer] = result.current.config.layers;
    expect(shownLayer?.legend.entries).toEqual([
      { type: "value", color: "#0072b2", label: "High", count: 2 },
      { type: "value", color: "#e69f00", label: "Low", count: 1 },
    ]);
    expect(MapLayer.toPopupColumnNames(shownLayer!)).toEqual([
      "risk_group",
      "location_match",
    ]);
  });
});
