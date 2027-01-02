import { Model } from "@avandar/models";
import { noop, where } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { act, fireEvent, render, screen } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  createTestViewerMap,
  createTestViewerRendering,
} from "@/views/GisApp/MapViewer/__tests__/MapViewer.testFixtures";
import { createLiveGadgetDataSource } from "../../../../gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { DataPageReader } from "../../../DataPageReader/DataPageReader";
import { mock } from "./readerGadget.testMocks";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactElement, ReactNode } from "react";

/** Identifies the reader map workspace. */
export const WORKSPACE_ID = uuid<Workspace.Id>();

const MAP_ID = uuid<AvaMap.Id>();

/** Identifies the test map query. */
export const MAP_QUERY_KEY = AvaMapClient.QueryKeys.getById({ id: MAP_ID });

/** Identifies the test workspace dataset catalog. */
export const DATASET_QUERY_KEY = DatasetClient.QueryKeys.getAll(
  where("workspace_id", "eq", WORKSPACE_ID),
);

/** Names the saved gadget. */
export const AUTHOR_TITLE = "Private clinic locations";

/** Identifies the rendered map. */
export const DRAWING = {
  /** Accessible label for the map. */
  name: "Map of Coverage risk",
};

/** Provides the saved map gadget block. */
export const MAP = {
  type: "gadget",
  kind: "map",
  id: "map",
  name: AUTHOR_TITLE,
  settings: {
    mapId: MAP_ID,
    view: { type: "saved" } as const,
    showLegend: true,
    isInteractive: true,
  },
} satisfies DataPageDocument.GadgetBlock;

/** Provides two independently queryable point layers. */
export const LAYERS = [createQueryableLayer(), createQueryableLayer()];

/** Provides a source dataset for each map layer. */
export const DATASETS = LAYERS.flatMap(({ source }) => {
  const { dataSource } = source;
  return dataSource && Model.isOfModelType(dataSource, "Dataset")
    ? [dataSource]
    : [];
});

/** Provides the map returned from the client. */
export const LIVE_MAP = {
  ...createTestViewerMap(LAYERS),
  /** Map returned from the client lookup. */
  id: MAP_ID,
  /** Workspace associated with the returned map. */
  workspaceId: WORKSPACE_ID,
};

/** Provides the virtual source used by snapshot tests. */
export const VIRTUAL = {
  ...DATASETS[0]!,
  /** Workspace whose snapshot contains the source. */
  workspaceId: WORKSPACE_ID,
  /** Reads rows from virtual SQL. */
  sourceType: "virtual",
} as const;

/** Creates a virtual dataset SQL definition. */
export function makeDefinition({
  datasetId = VIRTUAL.id,
  rawSql,
}: Readonly<{ datasetId?: Dataset.Id; rawSql: string }>): VirtualDataset.T {
  return Model.make("VirtualDataset", {
    id: uuid<VirtualDataset.Id>(),
    workspaceId: WORKSPACE_ID,
    datasetId,
    createdAt: VIRTUAL.createdAt,
    updatedAt: VIRTUAL.updatedAt,
    rawSql,
    isPlaces: false,
    linkedSourceDatasetId: undefined,
  });
}

/** Returns definitions for the requested source datasets. */
export function serveDefinitions(records: readonly VirtualDataset.T[]): void {
  mock.getDefinitions.mockImplementation(
    async ({
      where: filters,
    }: {
      where: { dataset_id: { in: Dataset.Id[] } };
    }) => {
      return records.filter(({ datasetId }) => {
        return filters.dataset_id.in.includes(datasetId);
      });
    },
  );
}

beforeEach(() => {
  Object.values(mock).forEach((value) => {
    if (vi.isMockFunction(value)) {
      value.mockReset();
    }
  });
  mock.user = { id: "map-reader" as User.Id };
  mock.getMap.mockResolvedValue(LIVE_MAP);
  mock.getSalt.mockResolvedValue("test-salt");
  mock.getDatasets.mockResolvedValue(DATASETS);
  mock.getDefinitions.mockResolvedValue([]);
  mock.getColumns.mockResolvedValue([]);
  mock.getAttributes.mockResolvedValue([]);
  mock.getMappings.mockResolvedValue([]);
  mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, {}]);
  mock.startLayerQueries.mockImplementation(
    ({ avaMap }: { avaMap: AvaMap.T }) => {
      return {
        config: avaMap.config,
        rendering: createTestViewerRendering(),
        initialView: avaMap.config.view,
        onViewChange: noop,
        placesDatasetIds: new Set(),
      };
    },
  );
});

/** Uses the real map rendering hook for one scenario. */
export async function mockWithRealMapRendering(): Promise<void> {
  const { useLiveMapViewerState } = await vi.importActual<
    typeof import("@/views/GisApp/MapViewer/useLiveMapViewerState")
  >("@/views/GisApp/MapViewer/useLiveMapViewerState");
  mock.startLayerQueries.mockImplementation(useLiveMapViewerState);
}

/** Creates a query cache for a reader rendering test. */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 6 * 60 * 1000 } },
  });
}

/** Mounts a map reader with an isolated query provider. */
export function renderWithQueries({
  ui,
  client = makeQueryClient(),
}: Readonly<{ ui: ReactElement; client?: QueryClient }>): ReturnType<
  typeof render
> {
  return render(ui, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    },
  });
}

/** Creates a reader for the shared live map. */
export function makeReader({
  height,
  mode,
  view = MAP.settings.view,
  workspaceId = WORKSPACE_ID,
}: {
  height?: number;
  mode: "read" | "print";
  view?: MapViewerCamera;
  workspaceId?: Workspace.Id;
}): () => ReactElement {
  const data = createLiveGadgetDataSource({ workspaceId });
  const document = {
    ...DataPageDocument.makeEmpty(),
    blocks: [{ ...MAP, height, settings: { ...MAP.settings, view } }],
  };
  return () => {
    return (
      <DataPageReader
        document={document}
        data={data}
        mode={mode}
        choices={{}}
        onChoicesChange={noop}
      />
    );
  };
}

/** Moves the map and opens its detail popup and legend. */
export function moveMapAndOpenDetails(): {
  center: [number, number];
  zoom: number;
} {
  const moved = { center: [-73, 41] as [number, number], zoom: 12 };
  const canvas = mock.canvas.mock.lastCall![0];
  act(() => {
    canvas.onViewChange?.(moved);
    canvas.onFeatureClick(
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: moved.center },
        properties: { name: "Clinic A" },
      },
      MapLayerIds.toLayerId(LAYERS[0]!.id),
    );
  });
  fireEvent.click(screen.getByRole("button", { name: "Expand the legend" }));
  expect(screen.getByText("Clinic A")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Collapse the legend" }),
  ).toBeVisible();
  return moved;
}
