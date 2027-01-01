/** A live map withholds its author title and drawing until access is known. */
import { Model } from "@avandar/models";
import { noop, where } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import {
  createConceptPublicationFixture,
  createMapLayerWithContributor,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { createResolvedFixture } from "@/clients/maps/MapLayerSpatialQuery/getResolvedMapLayerMetadata/__tests__/getResolvedMapLayerMetadata.fixtures";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createSpatialEnvelopeResult, mockPointLayerQueries } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  createTestViewerMap,
  createTestViewerRendering,
} from "@/views/GisApp/MapViewer/__tests__/MapViewer.testFixtures";
import { createLiveGadgetDataSource } from "../../gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "../../gadgets/GadgetFrame/GadgetFrame";
import { DataPageReader } from "../DataPageReader";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapCanvasOptions } from "@/views/GisApp/MapCanvas/useMapCanvas";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactElement, ReactNode } from "react";

const mock = vi.hoisted(() => {
  return {
    startLayerQueries: vi.fn(),
    getMap: vi.fn(),
    getSalt: vi.fn(),
    getDatasets: vi.fn(),
    getDefinitions: vi.fn(),
    getColumns: vi.fn(),
    getAttributes: vi.fn(),
    getMappings: vi.fn(),
    canvas: vi.fn<(options: MapCanvasOptions) => void>(),
    runQuery: vi.fn(),
    runRawQuery: vi.fn(),
    getTableNames: vi.fn(),
    getMember: vi.fn(),
    storeRelation: vi.fn(),
    useRoles: vi.fn(),
    user: { id: "map-reader" as User.Id } as { id: User.Id } | undefined,
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    AvaMapClient: withQueryHooks(
      { ...createServiceClient("AvaMapClient"), getById: mock.getMap, getJitterSalt: mock.getSalt },
      { queryFns: ["getById", "getJitterSalt"] },
    ),
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => ({
      useRouteContext: () => ({ user: mock.user }),
    }),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetClient: withQueryHooks(
      { ...createServiceClient("DatasetClient"), getAll: mock.getDatasets },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetColumnClient: withQueryHooks(
      { ...createServiceClient("DatasetColumnClient"), getAll: mock.getColumns },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    VirtualDatasetClient: withQueryHooks(
      { ...createServiceClient("VirtualDataset"), getAll: mock.getDefinitions },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    ConceptAttributeClient: withQueryHooks(
      { ...createServiceClient("ConceptAttributeClient"), getAll: mock.getAttributes },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: mock.getMappings } };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mock.runQuery } };
});
vi.mock("@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership", () => {
  return { assertWorkspaceMembership: mock.getMember };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return { ConceptClient: { getAll: async () => [] } };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient"))
    .NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});
vi.mock("@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache", async () => {
  const { createInMemoryRelationCache } = await import("@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache");
  return { DexieRelationCache: { ...createInMemoryRelationCache(), write: mock.storeRelation } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      getTableOrViewNames: mock.getTableNames,
      loadParquet: vi.fn(),
      projectParquetBlob: async ({ parquetBlob }: { parquetBlob: Blob }) => parquetBlob,
      runRawQuery: mock.runRawQuery,
    },
  };
});
vi.mock("@/views/GisApp/useDuckDbSpatialAvailability", () => {
  return { useDuckDbSpatialAvailability: () => "available" };
});
vi.mock("@/views/GisApp/useRequestSpatialExtension/useRequestSpatialExtension", () => {
  return { useRequestSpatialExtension: vi.fn() };
});
vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return { VirtualPlacesStore: { usePlacesDatasetIds: () => new Set() } };
});
vi.mock("@/clients/permissions/PermissionsClient", () => {
  return { PermissionsClient: { useGetMemberAppRoles: mock.useRoles } };
});
vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});
vi.mock("@/views/GisApp/MapViewer/useLiveMapViewerState", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@/views/GisApp/MapViewer/useLiveMapViewerState")>()),
    useLiveMapViewerState: mock.startLayerQueries,
  };
});
vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: MapCanvasOptions) => {
      mock.canvas(options);
      return {
        containerRef: { current: null },
        mapInstance: { mapRef: { current: undefined } },
      };
    },
  };
});

const WORKSPACE_ID = uuid<Workspace.Id>();
const MAP_ID = uuid<AvaMap.Id>();
const MAP_QUERY_KEY = AvaMapClient.QueryKeys.getById({ id: MAP_ID });
const DATASET_QUERY_KEY = DatasetClient.QueryKeys.getAll(
  where("workspace_id", "eq", WORKSPACE_ID),
);
const AUTHOR_TITLE = "Private clinic locations";
const DRAWING = { name: "Map of Coverage risk" };
const MAP = {
  type: "gadget",
  kind: "map",
  id: "map",
  name: AUTHOR_TITLE,
  settings: {
    mapId: MAP_ID,
    view: { type: "saved" },
    showLegend: true,
    isInteractive: true,
  },
} satisfies DataPageDocument.GadgetBlock;
const LAYERS = [createQueryableLayer(), createQueryableLayer()];
const DATASETS = LAYERS.flatMap(({ source }) => {
  const { dataSource } = source;
  return dataSource && Model.isOfModelType(dataSource, "Dataset") ? [dataSource] : [];
});
const LIVE_MAP = {
  ...createTestViewerMap(LAYERS),
  id: MAP_ID,
  workspaceId: WORKSPACE_ID,
};
const VIRTUAL = { ...DATASETS[0]!, workspaceId: WORKSPACE_ID, sourceType: "virtual" } as const;

function _makeDefinition({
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

function _serveDefinitions(records: readonly VirtualDataset.T[]): void {
  mock.getDefinitions.mockImplementation(
    async ({ where: filters }: { where: { dataset_id: { in: Dataset.Id[] } } }) => {
      return records.filter(({ datasetId }) => {
        return filters.dataset_id.in.includes(datasetId);
      });
    },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.user = { id: "map-reader" as User.Id };
  mock.getMap.mockResolvedValue(LIVE_MAP);
  mock.getSalt.mockResolvedValue("test-salt");
  mock.getDatasets.mockResolvedValue(DATASETS);
  mock.getDefinitions.mockResolvedValue([]);
  mock.getColumns.mockResolvedValue([]);
  mock.getAttributes.mockResolvedValue([]);
  mock.getMappings.mockResolvedValue([]);
  mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, {}]);
  mock.startLayerQueries.mockImplementation(({ avaMap }: { avaMap: AvaMap.T }) => {
    return {
      config: avaMap.config,
      rendering: createTestViewerRendering(),
      initialView: avaMap.config.view,
      onViewChange: noop,
      placesDatasetIds: new Set(),
    };
  });
});

async function _useRealMapRendering(): Promise<void> {
  const { useLiveMapViewerState } = await vi.importActual<
    typeof import("@/views/GisApp/MapViewer/useLiveMapViewerState")
  >("@/views/GisApp/MapViewer/useLiveMapViewerState");
  mock.startLayerQueries.mockImplementation(useLiveMapViewerState);
}

function _makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 6 * 60 * 1000 } },
  });
}

function _renderWithQueries(ui: ReactElement, client = _makeQueryClient()) {
  return render(ui, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

it("checks current access behind a cached map and dataset grant", async () => {
  const client = _makeQueryClient();
  const reader = _makeReader({ mode: "read" });
  const previous = _renderWithQueries(reader(), client);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  previous.unmount();
  mock.startLayerQueries.mockClear();
  client.setQueryData(MAP_QUERY_KEY, LIVE_MAP);
  client.setQueryData(DATASET_QUERY_KEY, DATASETS);
  const access = Promise.withResolvers<Dataset.T[]>();
  mock.getDatasets.mockReturnValueOnce(access.promise);

  const { container } = _renderWithQueries(reader(), client);
  await waitFor(() => {
    expect(mock.getDatasets).toHaveBeenCalledTimes(2);
  });
  expect(mock.getMap).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  access.resolve(DATASETS.slice(0, 1));
  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["map", "dataset"] as const)("retries a settled %s access failure", async (check) => {
  const failedCheck = check === "map" ? mock.getMap : mock.getDatasets;
  failedCheck.mockRejectedValueOnce(new Error("Check failed"));
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(screen.getByText("This couldn't load.")).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByRole("region", DRAWING),
  );
  expect(mock.getDatasets).toHaveBeenCalledTimes(check === "dataset" ? 2 : 1);
  expect(mock.getMap).toHaveBeenCalledTimes(check === "map" ? 2 : 1);
});

function _makeReader({
  height,
  mode,
  view = MAP.settings.view,
  workspaceId = WORKSPACE_ID,
}: {
  height?: number;
  mode: "read" | "print";
  view?: MapViewerCamera;
  workspaceId?: Workspace.Id;
}) {
  const data = createLiveGadgetDataSource({ workspaceId });
  const document = {
    ...DataPageDocument.makeEmpty(),
    blocks: [{ ...MAP, height, settings: { ...MAP.settings, view } }],
  };
  return () => (
    <DataPageReader
      document={document}
      data={data}
      mode={mode}
      choices={{}}
      onChoicesChange={noop}
    />
  );
}

it.each([
  { mode: "read", height: 360 },
  { mode: "print", height: undefined },
] as const)("withholds a map with a restricted layer in $mode mode", async ({ mode, height }) => {
  const access = Promise.withResolvers<Dataset.T[]>();
  mock.getDatasets.mockReturnValueOnce(access.promise);
  const reader = _makeReader({ height, mode });
  const { container } = _renderWithQueries(reader());
  const gadget = container.querySelector<HTMLElement>('[data-tile-id="map"]');
  expect(gadget?.style.getPropertyValue("--block-height")).toBe(height ? `${height}px` : "");
  expect(gadget?.style.getPropertyValue("--usual-height")).toBe("420px");
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  await waitFor(() => {
    expect(mock.getDatasets).toHaveBeenCalled();
  });
  access.resolve(DATASETS.slice(0, 1));
  expect(await screen.findByRole("region", { name: "Not available" })).toHaveTextContent("Not available");
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(container.querySelector('[data-tile-id="map"]')).toBe(gadget);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it("shows the title and draws the map when every layer is readable", async () => {
  _renderWithQueries(_makeReader({ mode: "read" })());
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(screen.getByRole("region", DRAWING));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  expect(mock.getMap).toHaveBeenCalledOnce();
});

it("keeps the fallback jitter salt when the same map widget rerenders", async () => {
  mock.getSalt.mockResolvedValue(undefined);
  const reader = _makeReader({ mode: "read" });
  const { rerender } = _renderWithQueries(reader());
  await screen.findByRole("region", DRAWING);
  const jitterSalt = mock.startLayerQueries.mock.lastCall?.[0]?.jitterSalt;
  expect(jitterSalt).toBeTruthy();
  mock.startLayerQueries.mockClear();

  rerender(reader());
  expect(mock.startLayerQueries).toHaveBeenCalledWith(
    expect.objectContaining({ jitterSalt }),
  );
  expect(mock.getSalt).toHaveBeenCalledOnce();
});

it("queries a newly readable boundary despite stale workspace metadata", async () => {
  await _useRealMapRendering();
  const fixture = createResolvedFixture();
  const sourceColumns = [fixture.sourceKeyColumn, fixture.measureDatasetColumn];
  const columnKey = DatasetColumnClient.QueryKeys.getAll(
    where("workspace_id", "eq", WORKSPACE_ID),
  );
  const client = _makeQueryClient();
  client.setQueryData(DATASET_QUERY_KEY, [fixture.sourceDataset]);
  client.setQueryData(columnKey, sourceColumns);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [fixture.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.sourceDataset, fixture.boundaryDataset]);
  mock.getColumns.mockResolvedValue([...sourceColumns, fixture.geometryColumn, fixture.keyColumn]);
  mock.runQuery.mockResolvedValue(createSpatialEnvelopeResult([]));

  _renderWithQueries(_makeReader({ mode: "read" })(), client);
  await screen.findByRole("region", DRAWING);
  await waitFor(() => {
    const errors = client.getQueryCache().getAll().flatMap(({ state }) => {
      return state.error ? [state.error] : [];
    });
    expect(errors).toEqual([]);
    expect(mock.runQuery).toHaveBeenCalledOnce();
  });
  expect(client.getQueryData(DATASET_QUERY_KEY)).toEqual([fixture.sourceDataset]);
  expect(client.getQueryData(columnKey)).toEqual(sourceColumns);
});

it("retries only the failed boundary column lookup before drawing", async () => {
  const fixture = createResolvedFixture();
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [fixture.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.sourceDataset, fixture.boundaryDataset]);
  mock.getColumns.mockRejectedValueOnce(new Error("Check failed")).mockResolvedValue([
    fixture.sourceKeyColumn,
    fixture.measureDatasetColumn,
    fixture.geometryColumn,
    fixture.keyColumn,
  ]);

  const { container } = _renderWithQueries(_makeReader({ mode: "print" })());
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByRole("region", DRAWING),
  );
  expect(mock.getColumns).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  expect(mock.getSalt).toHaveBeenCalledOnce();
});

it("updates an initially denied map immediately when dataset access changes", async () => {
  const readableDatasets = DATASETS.slice(0, 1);
  mock.getDatasets.mockResolvedValue(readableDatasets);
  const client = _makeQueryClient();
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
  const region = await screen.findByRole("region", { name: "Not available" });
  expect(region).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.getDatasets.mockResolvedValue(DATASETS);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toBe(region);
  expect(region).toContainElement(screen.getByRole("region", DRAWING));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();

  mock.startLayerQueries.mockClear();
  mock.getDatasets.mockResolvedValue(readableDatasets);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: "Not available" })).toBe(region);
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledTimes(3);
});

it.each([
  ["missing", undefined],
  ["from another workspace", { ...LIVE_MAP, workspaceId: uuid<Workspace.Id>() }],
  ["with a different id", { ...LIVE_MAP, id: uuid<AvaMap.Id>() }],
] as const)("withholds a map %s without reading its layers", async (_label, map) => {
  mock.getMap.mockResolvedValue(map);
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());

  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.getDatasets).not.toHaveBeenCalled();
  expect(mock.getSalt).not.toHaveBeenCalled();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["read", "print"] as const)("keeps the title and queries behind access to the actual map in %s mode", async (mode) => {
  const currentMap = {
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [...LAYERS, createQueryableLayer()] },
  };
  mock.getMap.mockResolvedValue(currentMap);
  const access = Promise.withResolvers<Dataset.T[]>();
  mock.getDatasets.mockReturnValueOnce(access.promise);
  const client = _makeQueryClient();
  const { container } = _renderWithQueries(_makeReader({ mode })(), client);
  await waitFor(() => {
    expect(mock.getDatasets).toHaveBeenCalled();
  });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  access.resolve(DATASETS);
  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.getMap.mockResolvedValue(LIVE_MAP);
  await act(async () => {
    await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByRole("region", DRAWING),
  );
  expect(mock.startLayerQueries).toHaveBeenLastCalledWith(
    expect.objectContaining({ avaMap: LIVE_MAP }),
  );

  mock.startLayerQueries.mockClear();
  mock.getMap.mockResolvedValue(currentMap);
  await act(async () => {
    await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it("checks access for a reader even after the editor drew the same map", async () => {
  const props = {
    block: MAP,
    data: createLiveGadgetDataSource({ workspaceId: WORKSPACE_ID }),
    scope: BlockFilterScope.empty,
  };
  const { container, rerender } = _renderWithQueries(<GadgetFrame {...props} mode="edit" />);
  expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
  expect(await screen.findByRole("region", DRAWING)).toBeVisible();
  expect(mock.getMap).toHaveBeenCalledTimes(2);
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  mock.startLayerQueries.mockClear();

  mock.getDatasets.mockResolvedValue(DATASETS.slice(0, 1));
  rerender(<GadgetFrame {...props} mode="read" />);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getMap).toHaveBeenCalledTimes(3);
  expect(mock.getDatasets).toHaveBeenCalledTimes(2);
});

it.each(["account", "workspace", "role"] as const)(
  "checks access again when the mounted reader changes %s",
  async (scope) => {
    const reader = _makeReader({ mode: "read" });
    const { container, rerender } = _renderWithQueries(reader());
    expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
    mock.startLayerQueries.mockClear();
    const access = Promise.withResolvers<Dataset.T[]>();
    mock.getDatasets.mockReturnValueOnce(access.promise);

    let nextReader = reader;
    if (scope === "account") {
      mock.user = { id: uuid<User.Id>() };
    } else if (scope === "workspace") {
      const workspaceId = uuid<Workspace.Id>();
      mock.getMap.mockResolvedValue({ ...LIVE_MAP, workspaceId });
      nextReader = _makeReader({ mode: "read", workspaceId });
    } else {
      mock.useRoles.mockReturnValue([{ data_sources: undefined }, false, {}]);
    }
    rerender(nextReader());
    await waitFor(() => {
      expect(mock.getDatasets).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    access.resolve(DATASETS.slice(0, 1));
    expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);

it.each(["join", "subqueryJoin", "nested"] as const)(
  "withholds every layer until the secondary dataset in a %s is readable",
  async (kind) => {
    await _useRealMapRendering();
    const primary = createMapPublicationFixture();
    const secondary = createMapPublicationFixture({ columnNames: ["group_id", "lon", "notes"] });
    const other = createMapPublicationFixture();
    const layer = createMapLayerWithContributor({
      layer: primary.layer,
      tableName: secondary.dataset.id,
      kind,
    });
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [layer, other.layer] },
    });
    mock.getDatasets.mockResolvedValue([primary.dataset, other.dataset]);
    mock.getColumns.mockResolvedValue([
      ...primary.datasetColumns,
      ...other.datasetColumns,
      ...secondary.datasetColumns,
    ]);
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const client = _makeQueryClient();
    const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);

    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.canvas).not.toHaveBeenCalled();
    expect(mock.runQuery).not.toHaveBeenCalled();

    mock.getDatasets.mockResolvedValue([primary.dataset, secondary.dataset, other.dataset]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
      screen.getByRole("region", DRAWING),
    );
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(2);
    });
    expect(getDataSql()).toContainEqual(expect.stringContaining(secondary.dataset.id));
    expect(getDataSql()).toContainEqual(expect.stringContaining(other.dataset.id));
  },
);

it("withholds a map whose nested layer has an unidentified table", async () => {
  const layer = createMapLayerWithContributor({
    layer: LAYERS[0]!,
    tableName: "districts",
    kind: "nested",
  });
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [layer, LAYERS[1]!] },
  });
  const { container } = _renderWithQueries(_makeReader({ mode: "print" })());
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["direct", "joined"] as const)(
  "withholds a %s case type until every mapped dataset is readable",
  async (source) => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const layer = source === "direct"
      ? concept.layer
      : createMapLayerWithContributor({
          layer: LAYERS[1]!,
          kind: "join",
          tableName: `concept_${concept.conceptAttributes[0]!.conceptId}`,
        });
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [layer, LAYERS[0]!] },
    });
    mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
    mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
    const client = _makeQueryClient();
    const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    mock.getDatasets.mockResolvedValue([...DATASETS, fixture.dataset]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
      screen.getByRole("region", DRAWING),
    );
  },
);

it("keeps a saved point layer WHERE when the shared cache lacks its columns", async () => {
  await _useRealMapRendering();
  const { layer, dataset, datasetColumns } = createMapPublicationFixture();
  const sourceColumns = datasetColumns.map(QueryColumn.makeFromDatasetColumn);
  const columnKey = DatasetColumnClient.QueryKeys.getAll(
    where("workspace_id", "eq", WORKSPACE_ID),
  );
  const client = _makeQueryClient();
  client.setQueryData(columnKey, []);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: {
      ...LIVE_MAP.config,
      layers: [{
        ...layer,
        source: {
          ...layer.source,
          sourceColumns,
          filters: {
            type: "group",
            combinator: "AND",
            rules: [{ type: "rule", columnId: sourceColumns[2]!.id, operator: "=", value: "Open" }],
          },
        },
      }],
    },
  });
  mock.getDatasets.mockResolvedValue([dataset]);
  mock.getColumns.mockResolvedValue(datasetColumns);
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });

  _renderWithQueries(_makeReader({ mode: "read" })(), client);
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(1);
  });
  expect(getDataSql()[0]).toContain(`where lower("notes") = lower('Open')`);
  expect(client.getQueryData(columnKey)).toEqual([]);
});

function _moveMapAndOpenDetails() {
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
  expect(screen.getByRole("button", { name: "Collapse the legend" })).toBeVisible();
  return moved;
}

it.each(["map", "dataset", "roles", "focus", "reconnect"] as const)(
  "restores the camera, popup and legend after an unchanged %s recheck",
  async (check) => {
    await _useRealMapRendering();
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const reader = _makeReader({ mode: "read" });
    const client = _makeQueryClient();
    const { container, rerender } = _renderWithQueries(reader(), client);
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    const moved = _moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });

    const checkComplete = Promise.withResolvers<void>();
    mock.startLayerQueries.mockClear();
    mock.runQuery.mockClear();
    if (check === "roles") {
      mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, { isFetching: true }]);
      rerender(reader());
    } else {
      const queryKey = check === "map" ? MAP_QUERY_KEY : DATASET_QUERY_KEY;
      mock.getDatasets.mockImplementation(async () => {
        await checkComplete.promise;
        return DATASETS;
      });
      if (check === "focus") {
        client.getQueryCache().onFocus();
      } else if (check === "reconnect") {
        client.getQueryCache().onOnline();
      } else {
        void client.invalidateQueries({ queryKey });
      }
    }
    await screen.findByRole("region", { name: "Map" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    expect(mock.runQuery).not.toHaveBeenCalled();

    checkComplete.resolve();
    if (check === "roles") {
      mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, {}]);
      rerender(reader());
    }
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
    expect(screen.getByText("Clinic A")).toBeVisible();
    expect(screen.getByRole("button", { name: "Collapse the legend" })).toBeVisible();
  },
);

it.each([
  "denial",
  "configuration change",
  "account change",
  "workspace change",
  "role change",
] as const)(
  "discards the previous map's interactions on %s",
  async (change) => {
    await _useRealMapRendering();
    mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    const reader = _makeReader({ mode: "read" });
    const client = _makeQueryClient();
    const { rerender } = _renderWithQueries(reader(), client);
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    _moveMapAndOpenDetails();
    if (change === "denial") {
      mock.getDatasets.mockResolvedValueOnce([]);
      await act(async () => {
        await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
      });
      await screen.findByRole("region", { name: "Not available" });
      await act(async () => {
        await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
      });
    } else if (change === "configuration change") {
      mock.getMap.mockResolvedValue({
        ...LIVE_MAP,
        config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
      });
      await act(async () => {
        await client.invalidateQueries({ queryKey: MAP_QUERY_KEY });
      });
    } else if (change === "workspace change") {
      const workspaceId = uuid<Workspace.Id>();
      mock.getMap.mockResolvedValue({ ...LIVE_MAP, workspaceId });
      rerender(_makeReader({ mode: "read", workspaceId })());
    } else {
      if (change === "account change") {
        mock.user = { id: uuid<User.Id>() };
      } else {
        mock.useRoles.mockReturnValue([{ data_sources: "editor" }, false, {}]);
      }
      rerender(reader());
    }
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand the legend" })).toBeVisible();
  },
);

it("withholds a case type when its attributes cannot be identified", async () => {
  const fixture = createMapPublicationFixture();
  const concept = createConceptPublicationFixture(fixture);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [concept.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.dataset]);
  mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it("waits for a successful retry when the concept mapping request fails", async () => {
  const fixture = createMapPublicationFixture();
  const concept = createConceptPublicationFixture(fixture);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [concept.layer] },
  });
  mock.getDatasets.mockResolvedValue([fixture.dataset]);
  mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
  mock.getMappings.mockRejectedValueOnce(new Error("Check failed"))
    .mockResolvedValue(concept.datasetColumnMappings);
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  expect(mock.getMappings).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
});

it("withholds every layer until a virtual dataset's source becomes readable", async () => {
  await _useRealMapRendering();
  const leaf = createMapPublicationFixture().dataset;
  const readable = [VIRTUAL, DATASETS[1]!];
  mock.getDatasets.mockResolvedValue(readable);
  const client = _makeQueryClient();
  const sharedKey = VirtualDatasetClient.QueryKeys.getAll(
    where("dataset_id", "in", [VIRTUAL.id]),
  );
  const stale = [_makeDefinition({ rawSql: "SELECT 1" })];
  client.setQueryData(sharedKey, stale);
  const fresh = Promise.withResolvers<VirtualDataset.T[]>();
  mock.getDefinitions.mockReturnValue(fresh.promise);
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: mock.runQuery,
    mappableRowCount: 1,
  });

  const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
  await waitFor(() => {
    expect(mock.getDefinitions).toHaveBeenCalledOnce();
  });
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.canvas).not.toHaveBeenCalled();
  expect(mock.runQuery).not.toHaveBeenCalled();

  fresh.resolve([_makeDefinition({ rawSql: `SELECT * FROM "${leaf.id}"` })]);
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.canvas).not.toHaveBeenCalled();
  expect(mock.runQuery).not.toHaveBeenCalled();
  expect(client.getQueryData(sharedKey)).toEqual(stale);

  mock.getDatasets.mockResolvedValue([...readable, leaf]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByRole("region", DRAWING),
  );
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(2);
  });
  expect(mock.getDefinitions).toHaveBeenCalledTimes(2);
});

it.for(["lease", "relation", "nested query", "parent cancellation"] as const)(
  "stops reader work at the %s boundary when access or the request ends",
  async (pause, { onTestFinished }) => {
    await _useRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const client = _makeQueryClient();
    const release = Promise.withResolvers<void>();
    const blocker = pause === "lease"
      ? DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
          datasetIds: [VIRTUAL.id],
          operation: () => release.promise,
        })
      : undefined;
    const leases = vi.spyOn(DatasetDuckDbCoordinator, "runCoordinatedDatasetDuckDbOperation");
    onTestFinished(async () => {
      release.resolve();
      await blocker;
      leases.mockRestore();
      client.clear();
      AvaQueryClient.clear();
      QueryableRelationColumns.clear();
    });

    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(mock.user.id);
    const other = { ...DATASETS[1]!, workspaceId: WORKSPACE_ID };
    mock.getDatasets.mockResolvedValue([VIRTUAL, other]);
    _serveDefinitions([_makeDefinition({ rawSql: "SELECT 1 AS lat, 2 AS lon" })]);
    mockPointLayerQueries({ runSpatialQueryMock: mock.runQuery, mappableRowCount: 1 });
    _renderWithQueries(_makeReader({ mode: "read" })(), client);
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const virtualDatasetSnapshot = mock.runQuery.mock.calls[0]![0].virtualDatasetSnapshot;
    const grant = { workspaceId: WORKSPACE_ID, virtualDatasetSnapshot };
    mock.getColumns.mockClear();
    mock.getTableNames.mockResolvedValue([]);
    if (pause === "relation") {
      mock.getColumns.mockImplementationOnce(async () => {
        await release.promise;
        return [];
      });
    }
    mock.runRawQuery.mockImplementation(async () => {
      await release.promise;
      return new Blob();
    });
    // The two requests have independent lifetimes and share only the grant.
    const parent = new AbortController();
    const queued = WorkspaceQuerySession.runQuery({
      ...grant,
      signal: parent.signal,
      rawSql: `SELECT * FROM "${VIRTUAL.id}"`,
    });
    await waitFor(() => {
      if (pause === "lease") {
        expect(leases).toHaveBeenCalledOnce();
      } else if (pause === "relation") {
        expect(mock.getColumns).toHaveBeenCalled();
      } else {
        expect(mock.runRawQuery).toHaveBeenCalledOnce();
      }
    });
    if (pause === "parent cancellation") {
      parent.abort();
    } else {
      mock.getDatasets.mockResolvedValue([VIRTUAL]);
      await expect(WorkspaceQuerySession.runQuery({
        ...grant,
        rawSql: `SELECT * FROM "${other.id}"`,
      })).rejects.toThrow(WorkspaceRelationsDeniedError);
    }

    release.resolve();
    const [result] = await Promise.allSettled([queued]);
    if (pause === "lease") {
      expect(mock.getColumns).not.toHaveBeenCalled();
    }
    if (pause === "nested query" || pause === "parent cancellation") {
      expect(mock.runRawQuery).toHaveBeenCalledOnce();
      expect(mock.runRawQuery.mock.calls[0]![1].signal?.aborted).toBe(true);
    } else {
      expect(mock.runRawQuery).not.toHaveBeenCalled();
    }
    if (pause === "parent cancellation") {
      expect(result).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
      // Cancelling a view request must leave its siblings authorized.
      await expect(WorkspaceQuerySession.runQuery({
        ...grant,
        rawSql: `SELECT * FROM "${VIRTUAL.id}"`,
        returnType: "parquet",
      })).resolves.toBeInstanceOf(Blob);
    } else {
      expect(result).toMatchObject({ status: "rejected", reason: expect.any(WorkspaceRelationsDeniedError) });
    }
  },
);

it.for(["revoked", "of a different source type"] as const)(
  "withdraws the whole drawing before a new zoom can query either layer when a dataset is %s",
  async (change, { onTestFinished }) => {
    await _useRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const client = _makeQueryClient();
    onTestFinished(() => {
      client.clear();
      AvaQueryClient.clear();
      QueryableRelationColumns.clear();
    });
    const both = DATASETS.map((dataset) => {
      return { ...dataset, workspaceId: WORKSPACE_ID, sourceType: "virtual" as const };
    });
    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(mock.user.id);
    mock.getDatasets.mockResolvedValue(both);
    _serveDefinitions(both.map(({ id }) => {
      return _makeDefinition({ datasetId: id, rawSql: "SELECT 1 AS lat, 2 AS lon" });
    }));
    mock.getTableNames.mockResolvedValue([]);
    mock.runQuery.mockImplementation(WorkspaceQuerySession.runQuery);
    const pointQuery = vi.fn();
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: pointQuery,
      mappableRowCount: 1,
    });
    mock.runRawQuery.mockImplementation(async (rawSql: string, options: { returnType?: string }) => {
      return options.returnType === "parquet" ? new Blob([rawSql]) : pointQuery({ rawSql });
    });

    const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(2);
    });
    const moved = _moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });

    mock.getDatasets.mockResolvedValue(
      change === "revoked"
        ? [both[0]]
        : [both[0], { ...DATASETS[1]!, workspaceId: WORKSPACE_ID }],
    );
    mock.runRawQuery.mockClear();
    mock.runQuery.mockClear();
    act(() => {
      mock.canvas.mock.lastCall![0].onViewChange?.({ ...moved, zoom: 14 });
    });
    await waitFor(() => {
      expect(mock.runQuery).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(mock.runRawQuery).not.toHaveBeenCalled();
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(screen.queryByRole("region", DRAWING)).not.toBeInTheDocument();
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();

    mock.getDatasets.mockResolvedValue(both);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
      screen.getByRole("region", DRAWING),
    );
    await waitFor(() => {
      expect(mock.runRawQuery).toHaveBeenCalled();
      expect(client.isFetching()).toBe(0);
    });
    expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
    expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand the legend" })).toBeVisible();
  },
);

it.each(["obsolete denial", "ordinary layer error"] as const)(
  "keeps the current reader grant after an %s",
  async (failure) => {
    await _useRealMapRendering();
    const client = _makeQueryClient();
    mockPointLayerQueries({ runSpatialQueryMock: mock.runQuery, mappableRowCount: 1 });
    _renderWithQueries(_makeReader({ mode: "read" })(), client);
    await screen.findByRole("region", { name: AUTHOR_TITLE });
    const moved = _moveMapAndOpenDetails();
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const pending = Promise.withResolvers<never>();
    mock.runQuery.mockClear();
    mock.runQuery.mockReturnValueOnce(pending.promise);
    act(() => {
      mock.canvas.mock.lastCall![0].onViewChange?.({ ...moved, zoom: 14 });
    });
    await waitFor(() => {
      expect(mock.runQuery).toHaveBeenCalled();
    });
    if (failure === "obsolete denial") {
      const previousGrant = mock.runQuery.mock.calls[0]![0].virtualDatasetSnapshot.grantId;
      await act(async () => {
        await client.invalidateQueries({
          queryKey: VirtualDatasetClient.QueryKeys.getAll(where("workspace_id", "eq", WORKSPACE_ID)),
        });
      });
      await waitFor(() => {
        expect(mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot.grantId).not.toBe(previousGrant);
      });
    }
    await act(async () => {
      pending.reject(failure === "obsolete denial"
        ? new WorkspaceRelationsDeniedError({ workspaceId: WORKSPACE_ID, deniedDatasetIds: [VIRTUAL.id] })
        : new Error("Temporary query failure"));
    });
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    const activeSnapshot = mock.runQuery.mock.lastCall![0].virtualDatasetSnapshot;
    expect(activeSnapshot.revocation.signal.aborted).toBe(false);
    expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toBeVisible();
    expect(screen.getByRole("region", DRAWING)).toBeVisible();
    expect(screen.getByText("Clinic A")).toBeVisible();
  },
);

it("draws each reader grant from its checked virtual SQL even when only a nested definition changes", async ({ onTestFinished }) => {
  await _useRealMapRendering();
  const { WorkspaceQuerySession } = await vi.importActual<
    typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
  >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
  const client = _makeQueryClient();
  onTestFinished(() => {
    client.clear();
    AvaQueryClient.clear();
    QueryableRelationColumns.clear();
  });
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const root = _makeDefinition({ rawSql: `SELECT * FROM "${child.id}"` });
  const first = _makeDefinition({ datasetId: child.id, rawSql: "SELECT 1 AS lat, 2 AS lon" });
  const second = { ...first, rawSql: "SELECT 3 AS lat, 4 AS lon" };
  const stale = [_makeDefinition({ rawSql: "SELECT 5 AS lat, 6 AS lon" })];
  const sharedKey = VirtualDatasetClient.QueryKeys.getAll(where("dataset_id", "in", [VIRTUAL.id]));
  AvaQueryClient.setQueryData(sharedKey, stale);
  mock.user = { id: uuid<User.Id>() };
  mock.getMember.mockResolvedValue(mock.user.id);
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
  });
  mock.getDatasets.mockImplementation(async ({
    where: filters,
  }: { where: { id?: { in: Dataset.Id[] } } }) => {
    return [VIRTUAL, child].filter(({ id }) => !filters.id || filters.id.in.includes(id));
  });
  _serveDefinitions([root, first]);
  mock.getTableNames.mockResolvedValue([]);
  mock.runQuery.mockImplementation(WorkspaceQuerySession.runQuery);
  const pointQuery = vi.fn();
  const { getDataSql } = mockPointLayerQueries({
    runSpatialQueryMock: pointQuery,
    mappableRowCount: 1,
  });
  const executed: string[] = [];
  mock.runRawQuery.mockImplementation(async (rawSql: string, options: { returnType?: string }) => {
    if (options.returnType === "parquet") {
      executed.push(rawSql);
      return new Blob([rawSql]);
    }
    return pointQuery({ rawSql });
  });

  const layerQueries = () => client.getQueryCache().findAll({
    queryKey: [WORKSPACE_ID, "mapLayerData"],
  });
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
  await waitFor(() => {
    expect(layerQueries().map((query) => query.state.error)).toEqual([null]);
    expect(getDataSql()).toHaveLength(1);
  });
  expect(executed).toEqual([first.rawSql, root.rawSql, first.rawSql, root.rawSql]);
  const originalKey = layerQueries()[0]!.queryKey;
  expect(JSON.stringify(originalKey)).not.toContain(first.rawSql);
  expect(container.innerHTML).not.toContain(first.rawSql);

  // Keep the old layer result warm despite the unchanged map and root SQL.
  mock.getTableNames.mockResolvedValue([VIRTUAL.id, child.id]);
  _serveDefinitions([root, second]);
  executed.length = 0;
  await act(async () => {
    await client.invalidateQueries({
      queryKey: VirtualDatasetClient.QueryKeys.getAll(where("workspace_id", "eq", WORKSPACE_ID)),
    });
  });
  await waitFor(() => {
    expect(getDataSql()).toHaveLength(2);
  });
  expect(executed).toEqual([second.rawSql, root.rawSql, second.rawSql, root.rawSql]);
  const active = layerQueries().find((query) => query.isActive());
  expect(active?.queryKey).not.toEqual(originalKey);
  expect(active?.meta?.persist).toBe(false);
  expect(mock.getDefinitions).toHaveBeenCalledTimes(4);
  expect(AvaQueryClient.getQueryData(sharedKey)).toEqual(stale);
  expect(AvaQueryClient.getQueryCache().getAll().map((query) => query.queryKey)).toEqual([sharedKey]);
  expect(mock.storeRelation).not.toHaveBeenCalled();
  expect(QueryableRelationColumns.isStale({ datasetId: VIRTUAL.id, now: Date.now() })).toBe(true);
});

it.each(["account", "workspace", "unverified source", "revoked access", "missing definition"] as const)(
  "stops the reader before virtual execution after a change of %s",
  async (change) => {
    AvaQueryClient.clear();
    QueryableRelationColumns.clear();
    await _useRealMapRendering();
    const { WorkspaceQuerySession } = await vi.importActual<
      typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
    >("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
    const other = { ...VIRTUAL, id: uuid<Dataset.Id>() };
    mock.user = { id: uuid<User.Id>() };
    mock.getMember.mockResolvedValue(change === "account" ? uuid<User.Id>() : mock.user.id);
    mock.getMap.mockResolvedValue({
      ...LIVE_MAP,
      config: { ...LIVE_MAP.config, layers: [LAYERS[0]!] },
    });
    mock.getDatasets.mockResolvedValue([VIRTUAL, other]);
    _serveDefinitions([_makeDefinition({ rawSql: "SELECT 1 AS lat, 2 AS lon" })]);
    const { getDataSql } = mockPointLayerQueries({
      runSpatialQueryMock: mock.runQuery,
      mappableRowCount: 1,
    });
    _renderWithQueries(_makeReader({ mode: "print" })());
    await waitFor(() => {
      expect(getDataSql()).toHaveLength(1);
    });
    if (change === "revoked access") {
      mock.getDatasets.mockResolvedValue([other]);
    }
    const [query] = mock.runQuery.mock.calls[0]!;
    const snapshot = query.virtualDatasetSnapshot;
    const expectedReason = change === "account" || change === "workspace"
      ? "different session"
      : change === "missing definition"
        ? "outside the verified snapshot"
        : "Cannot query relation";
    await expect(WorkspaceQuerySession.runQuery({
      ...query,
      virtualDatasetSnapshot: change === "missing definition"
        ? { ...snapshot, definitionsById: new Map() }
        : snapshot,
      workspaceId: change === "workspace" ? uuid<Workspace.Id>() : WORKSPACE_ID,
      rawSql: `SELECT * FROM "${change === "unverified source" ? other.id : VIRTUAL.id}"`,
    })).rejects.toThrow(expectedReason);
    expect(mock.getMember).toHaveBeenCalledOnce();
    expect(mock.getDefinitions).toHaveBeenCalledOnce();
    expect(mock.runRawQuery).not.toHaveBeenCalled();
  },
);

it("clears the open popup only when a checked virtual source changes", async () => {
  await _useRealMapRendering();
  const client = _makeQueryClient();
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const root = _makeDefinition({ rawSql: `SELECT * FROM "${child.id}"` });
  const original = _makeDefinition({
    datasetId: child.id,
    rawSql: "SELECT 1 AS lat, 2 AS lon",
  });
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!, child]);
  _serveDefinitions([root, original]);
  mockPointLayerQueries({ runSpatialQueryMock: mock.runQuery, mappableRowCount: 1 });
  _renderWithQueries(_makeReader({ mode: "read" })(), client);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  const moved = _moveMapAndOpenDetails();
  const recheck = async () => {
    await act(async () => {
      await client.invalidateQueries({
        queryKey: VirtualDatasetClient.QueryKeys.getAll(where("workspace_id", "eq", WORKSPACE_ID)),
      });
    });
    await screen.findByRole("region", { name: AUTHOR_TITLE });
  };
  await recheck();
  expect(screen.getByText("Clinic A")).toBeVisible();
  _serveDefinitions([root, { ...original, rawSql: "SELECT 3 AS lat, 4 AS lon" }]);
  await recheck();
  expect(screen.queryByText("Clinic A")).not.toBeInTheDocument();
  expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
  expect(screen.getByRole("button", { name: "Collapse the legend" })).toBeVisible();
});

it("checks only reachable virtual definitions and accepts a shared virtual source", async () => {
  const other = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const child = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  const leaf = { ...VIRTUAL, id: uuid<Dataset.Id>() };
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!, leaf, child, other]);
  _serveDefinitions([
    _makeDefinition({ rawSql: `SELECT * FROM "${child.id}" JOIN "${leaf.id}" USING (lat)` }),
    _makeDefinition({ datasetId: child.id, rawSql: `SELECT * FROM "${leaf.id}"` }),
    _makeDefinition({ datasetId: leaf.id, rawSql: "SELECT 1 AS lat, 2 AS lon" }),
    _makeDefinition({ datasetId: other.id, rawSql: "SELECT * FROM missing" }),
  ]);
  _renderWithQueries(_makeReader({ mode: "print" })());
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByRole("region", DRAWING),
  );
  expect(mock.getDefinitions.mock.calls.map(([filters]) => filters.where)).toEqual([
    { workspace_id: { eq: WORKSPACE_ID }, dataset_id: { in: [VIRTUAL.id] } },
    { workspace_id: { eq: WORKSPACE_ID }, dataset_id: { in: [child.id, leaf.id] } },
  ]);
  expect(mock.getAttributes).not.toHaveBeenCalled();
});

it.each(["map", "virtual SQL"] as const)(
  "withholds a case type in the %s until its mapped virtual dataset's source is readable",
  async (source) => {
    const fixture = createMapPublicationFixture();
    const concept = createConceptPublicationFixture(fixture);
    const mapped = { ...VIRTUAL, id: fixture.dataset.id };
    const leaf = createMapPublicationFixture().dataset;
    const readable = [VIRTUAL, DATASETS[1]!, mapped];
    mock.getDatasets.mockResolvedValue(readable);
    mock.getAttributes.mockResolvedValue(concept.conceptAttributes);
    mock.getMappings.mockResolvedValue(concept.datasetColumnMappings);
    if (source === "map") {
      mock.getMap.mockResolvedValue({
        ...LIVE_MAP,
        config: { ...LIVE_MAP.config, layers: [concept.layer, LAYERS[1]!] },
      });
    }
    _serveDefinitions([
      _makeDefinition({ rawSql: `SELECT * FROM "concept_${concept.conceptAttributes[0]!.conceptId}"` }),
      _makeDefinition({ datasetId: mapped.id, rawSql: `SELECT * FROM "${leaf.id}"` }),
    ]);
    const client = _makeQueryClient();
    const { container } = _renderWithQueries(_makeReader({ mode: "read" })(), client);
    await screen.findByRole("region", { name: "Not available" });
    expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
    expect(mock.getDefinitions).toHaveBeenCalledTimes(source === "map" ? 1 : 2);
    expect(mock.getMappings).toHaveBeenCalledOnce();

    mock.getDatasets.mockResolvedValue([...readable, leaf]);
    await act(async () => {
      await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
    });
    expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(
      screen.getByRole("region", DRAWING),
    );
  },
);

it.each([
  ["missing definition", []],
  ["ambiguous definition", [
    _makeDefinition({ rawSql: "SELECT * FROM missing" }),
    _makeDefinition({ rawSql: "SELECT 1" }),
  ]],
  ["unknown table", [_makeDefinition({ rawSql: "SELECT * FROM missing" })]],
  ["unknown case type", [_makeDefinition({ rawSql: `SELECT * FROM "concept_${uuid()}"` })]],
  ["cycle", [_makeDefinition({ rawSql: `SELECT * FROM "${VIRTUAL.id}"` })]],
  ["different workspace", [{ ..._makeDefinition({ rawSql: "SELECT 1" }), workspaceId: uuid<Workspace.Id>() }]],
] as const)("withholds virtual data for an unresolved source (%s)", async (_label, definitions) => {
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!]);
  mock.getDefinitions.mockResolvedValue(definitions);
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());
  await screen.findByRole("region", { name: "Not available" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getDefinitions).toHaveBeenCalledOnce();
});

it("retries a failed virtual definition check without reloading the map or catalog", async () => {
  mock.getDatasets.mockResolvedValue([VIRTUAL, DATASETS[1]!]);
  mock.getDefinitions.mockRejectedValueOnce(new Error("Check failed"))
    .mockResolvedValue([_makeDefinition({ rawSql: "SELECT * FROM (VALUES (1, 2)) AS points(lat, lon)" })]);
  const { container } = _renderWithQueries(_makeReader({ mode: "print" })());
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await screen.findByRole("region", { name: AUTHOR_TITLE });
  expect(mock.getDefinitions).toHaveBeenCalledTimes(2);
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
});

it("uses a different authored bookmark on the same map after the reader pans", async () => {
  await _useRealMapRendering();
  mockPointLayerQueries({ runSpatialQueryMock: mock.runQuery, mappableRowCount: 1 });
  const north = AvaMapConfig.makeBookmark({ name: "North", view: { center: [3, 51], zoom: 7 } });
  const south = AvaMapConfig.makeBookmark({ name: "South", view: { center: [4, 42], zoom: 8 } });
  mock.getMap.mockResolvedValue({
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, bookmarks: [north, south] },
  });
  const reader = (bookmark: AvaMapConfig.Bookmark) => {
    return _makeReader({ mode: "read", view: { type: "bookmark", bookmarkId: bookmark.id } })();
  };
  const { rerender } = _renderWithQueries(reader(north));
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(north.view);
  const moved = _moveMapAndOpenDetails();
  expect(mock.canvas.mock.lastCall![0].view).toEqual(moved);
  rerender(reader(south));
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(south.view);
  act(() => {
    mock.canvas.mock.lastCall![0].onViewChange?.(moved);
  });
  rerender(_makeReader({ mode: "read" })());
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(LIVE_MAP.config.view);
  rerender(reader(north));
  await screen.findByRole("region", DRAWING);
  expect(mock.canvas.mock.lastCall![0].view).toEqual(north.view);
});
