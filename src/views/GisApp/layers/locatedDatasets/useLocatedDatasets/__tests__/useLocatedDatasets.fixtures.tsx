/** Layers, location settings, and a renderer for `useLocatedDatasets` tests. */

import { QueryClientProvider } from "@tanstack/react-query";
import { uuid } from "$/lib/uuid";
import {
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { act, renderHook } from "@/test-utils";
import { getLayerSourceDatasetId } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import { useLocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/useLocatedDatasets/useLocatedDatasets";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { CatalogQuery } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import type { ReactNode } from "react";

/** A layer whose dataset has location settings that own `matchColumnId`. */
export type LocatedSource = {
  layer: MapLayer.T;
  matchColumnId: DatasetColumn.Id;
};

/** A new layer with the match column its dataset's settings will own. */
export function createLocatedSource(): LocatedSource {
  return {
    layer: createQueryableLayer(),
    matchColumnId: uuid<DatasetColumn.Id>(),
  };
}

/** The dataset a test layer reads. Every test layer has one. */
export function getSourceId(layer: MapLayer.T): Dataset.Id {
  return getLayerSourceDatasetId(layer)!;
}

/** The location settings saved for a source's dataset. */
export function makeSettings(
  source: Readonly<LocatedSource>,
): DatasetGeocodingBinding.T {
  return makeLocationSettingsForTest({
    datasetId: getSourceId(source.layer),
    matchColumnId: source.matchColumnId,
  });
}

/**
 * Makes the catalog answer with each source's settings, and with none for
 * any other dataset.
 */
export function saveLocationSettings(
  options: Readonly<{
    harness: CatalogReadsTestHarness;
    sources: readonly LocatedSource[];
  }>,
): void {
  options.harness.getBindingMock.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      return options.sources.map(makeSettings).find((settings) => {
        return settings.datasetId === datasetId;
      });
    },
  );
}

/**
 * A controlled stand-in for the catalog's settings query, for states the
 * real catalog clears by itself, for example settings kept after an error.
 */
export function makeSettingsQuery(
  options: Readonly<
    Pick<
      CatalogQuery<DatasetGeocodingBinding.T | null>,
      "queryKey" | "queryFn" | "select"
    >
  >,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  return {
    ...options,
    meta: { persist: false },
    structuralSharing: false,
    staleTime: () => {
      return Number.NEGATIVE_INFINITY;
    },
    behavior: { onFetch: () => {} },
  };
}

/** Renders the hook for a map in the workspace the harness can read. */
export function renderLocatedDatasets(
  options: Readonly<{
    harness: CatalogReadsTestHarness;
    layers: readonly MapLayer.T[];
  }>,
): {
  result: { current: LocatedDatasets };
  rerender: (props: { layers: readonly MapLayer.T[] }) => void;
} {
  return renderHook(
    (props: { layers: readonly MapLayer.T[] }) => {
      return useLocatedDatasets({
        layers: props.layers,
        workspaceId: LOCATED_WORKSPACE_ID,
      });
    },
    {
      initialProps: { layers: options.layers },
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={options.harness.queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
}

/** Lets every settled read and its notifications reach the hook. */
export async function flushReads(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}
