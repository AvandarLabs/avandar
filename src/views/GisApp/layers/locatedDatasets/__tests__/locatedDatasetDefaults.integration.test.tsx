/**
 * Integration tests drawing a map from authorized location settings:
 * `useLocatedDatasets` feeding `withLocatedDatasetDefaults`.
 */

import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import {
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { useLocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/useLocatedDatasets";
import { withLocatedDatasetDefaults } from "@/views/GisApp/layers/locatedDatasets/withLocatedDatasetDefaults/withLocatedDatasetDefaults";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { ReactNode } from "react";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

/** A layer whose popup lists one field and whose author chose a setting. */
function _createListedPopupLayer(
  spreadsStackedPoints: boolean | undefined,
): MapLayer.T {
  const layer = createQueryableLayer();
  return {
    ...layer,
    spreadsStackedPoints,
    popup: {
      columnIds: [layer.source.queryColumns[0]!.id],
      action: undefined,
    },
  };
}

/**
 * Draws a map of `layer` whose saved settings sit unverified in the cache
 * until `verifyRead` answers the authorized read.
 */
function _drawMapWithSeededSettings(layer: MapLayer.T) {
  const datasetId = LocatedDatasets.getSourceDatasetIdFromLayer(layer)!;
  const settings = makeLocationSettingsForTest({ datasetId });
  const read = createDeferred<DatasetGeocodingBinding.T>();
  harness.getBindingMock.mockReturnValue(read.promise);
  harness.queryClient.setQueryData(
    DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({ datasetId }),
    settings,
  );
  const mapConfig = { ...AvaMapConfig.makeEmpty(), layers: [layer] };
  const datasetColumns = makeLocatedColumnsForTest({ datasetId });
  const { result } = renderHook(
    () => {
      return withLocatedDatasetDefaults({
        mapConfig,
        datasetColumns,
        locatedDatasets: useLocatedDatasets({
          layers: mapConfig.layers,
          workspaceId: LOCATED_WORKSPACE_ID,
        }),
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={harness.queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
  return {
    datasetId,
    mapConfig,
    result,
    matchColumnId: settings.matchColumnId,
    verifyRead: () => {
      read.resolve(settings);
    },
  };
}

describe("drawing a map from location settings", () => {
  it.each([undefined, true, false])(
    "draws the saved map while settings are unverified and the author chose %s",
    async (spreadsStackedPoints) => {
      const { mapConfig, result } = _drawMapWithSeededSettings(
        _createListedPopupLayer(spreadsStackedPoints),
      );

      expect(result.current).toBe(mapConfig);
      await waitFor(() => {
        expect(harness.getBindingMock).toHaveBeenCalled();
      });
      expect(result.current).toBe(mapConfig);
    },
  );

  it.each([
    [undefined, true],
    [true, true],
    [false, false],
  ])(
    "draws a verified layer whose author chose %s with spreading set to %s",
    async (authorChoice, drawnChoice) => {
      const { result, matchColumnId, verifyRead } = _drawMapWithSeededSettings(
        _createListedPopupLayer(authorChoice),
      );

      verifyRead();

      await waitFor(() => {
        expect(result.current.layers[0]?.popup.columnIds).toContain(
          matchColumnId,
        );
      });
      expect(result.current.layers[0]?.spreadsStackedPoints).toBe(drawnChoice);
    },
  );

  it("keeps a popup that shows no fields empty once settings are verified", async () => {
    const { result, verifyRead } = _drawMapWithSeededSettings({
      ..._createListedPopupLayer(undefined),
      popup: { columnIds: [], action: undefined },
    });

    verifyRead();

    await waitFor(() => {
      expect(result.current.layers[0]?.spreadsStackedPoints).toBe(true);
    });
    expect(result.current.layers[0]?.popup.columnIds).toEqual([]);
  });

  it("draws the saved map again once access to the dataset is revoked", async () => {
    const { datasetId, mapConfig, result, verifyRead } =
      _drawMapWithSeededSettings(_createListedPopupLayer(undefined));
    verifyRead();
    await waitFor(() => {
      expect(result.current.layers[0]?.spreadsStackedPoints).toBe(true);
    });

    act(() => {
      LocationReadScope.revoke(datasetId);
    });

    expect(result.current).toBe(mapConfig);
  });
});
