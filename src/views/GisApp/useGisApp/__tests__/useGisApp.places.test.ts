// @vitest-environment happy-dom
/** How useGisApp loads and saves places layers. */
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { PLACES_COLUMNS } from "@/clients/places/places.constants";
import { act, renderHook, TestProviders } from "@/test-utils";
import { createPlacesLayer } from "@/views/GisApp/places/createPlacesLayer/createPlacesLayer";
import {
  createAvaMap,
  gisAppMocks,
  useGisApp,
  WORKSPACE_ID,
} from "./useGisApp.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";

const PLACES_NOW = "2026-11-09T00:00:00.000Z";

/** A places dataset, its columns, and the map config showing it as a layer. */
function _createPlacesFixture(): {
  datasetId: Dataset.Id;
  datasetColumns: DatasetColumn.T[];
  mapConfig: AvaMapConfig.T;
} {
  const dataset: Dataset.T = Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    createdAt: PLACES_NOW,
    updatedAt: PLACES_NOW,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Exposure sites",
    sourceType: "virtual",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: WORKSPACE_ID,
  });
  const datasetColumns = PLACES_COLUMNS.map((column, columnIdx) => {
    return Model.make("DatasetColumn", {
      id: uuid<DatasetColumn.Id>(),
      datasetId: dataset.id,
      workspaceId: WORKSPACE_ID,
      createdAt: PLACES_NOW,
      updatedAt: PLACES_NOW,
      name: column.name,
      originalName: column.name,
      originalDataType: column.duckDbType,
      dataType: column.dataType,
      detectedDataType: column.duckDbType,
      description: undefined,
      columnIdx,
    });
  });
  const placesLayer = createPlacesLayer({ dataset, datasetColumns });
  return {
    datasetId: dataset.id,
    datasetColumns,
    mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [placesLayer] },
  };
}

function _getQueryColumnNames(layers: readonly MapLayer.T[]): string[] {
  return layers.flatMap((layer) => {
    return layer.source.queryColumns.map(QueryColumn.getDerivedColumnName);
  });
}

describe("useGisApp places layers", () => {
  beforeEach(() => {
    gisAppMocks.saveMapConfigMock.mockReset();
    gisAppMocks.useMapLayersDataMock.mockClear();
  });

  it("loads place_id for a places layer but never saves it into the map", async () => {
    const fixture = _createPlacesFixture();
    gisAppMocks.placesState.placesDatasetIds = new Set([fixture.datasetId]);
    gisAppMocks.placesState.datasetColumns = fixture.datasetColumns;
    const { result } = renderHook(
      () => {
        return useGisApp(createAvaMap(fixture.mapConfig), "map-salt");
      },
      { wrapper: TestProviders },
    );

    const lastCall = gisAppMocks.useMapLayersDataMock.mock.lastCall ?? [];
    const [loadOptions] = lastCall as [{ layers: readonly MapLayer.T[] }?];
    const loadedLayers = loadOptions?.layers;
    expect(_getQueryColumnNames(loadedLayers ?? [])).toContain("place_id");
    expect(_getQueryColumnNames(result.current.mapConfig.layers)).not.toContain(
      "place_id",
    );

    act(() => {
      result.current.updateConfig((current) => {
        return { ...current, view: { ...current.view, zoom: 9 } };
      });
    });
    await act(async () => {
      result.current.saveNow();
    });

    const savedConfig: AvaMapConfig.T | undefined =
      gisAppMocks.saveMapConfigMock.mock.lastCall?.[0]?.mapConfig;
    expect(savedConfig?.view.zoom).toBe(9);
    expect(_getQueryColumnNames(savedConfig?.layers ?? [])).not.toContain(
      "place_id",
    );
    expect(savedConfig?.layers[0]?.popup).toEqual(
      fixture.mapConfig.layers[0]?.popup,
    );
  });
});
