/** A live map withholds its author title and drawing until access is known. */
import { Model } from "@avandar/models";
import { noop, where } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { createResolvedFixture } from "@/clients/maps/MapLayerSpatialQuery/getResolvedMapLayerMetadata/__tests__/getResolvedMapLayerMetadata.fixtures";
import { createSpatialEnvelopeResult } from "@/views/GisApp/layers/useMapLayersData/__tests__/useMapLayersData.testHelpers";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createTestViewerMap } from "@/views/GisApp/MapViewer/__tests__/MapViewer.testFixtures";
import { createLiveGadgetDataSource } from "../../gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "../../gadgets/GadgetFrame/GadgetFrame";
import { DataPageReader } from "../DataPageReader";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement, ReactNode } from "react";

const mock = vi.hoisted(() => {
  return {
    getMap: vi.fn(),
    getSalt: vi.fn(),
    getDatasets: vi.fn(),
    getColumns: vi.fn(),
    runQuery: vi.fn(),
    useRoles: vi.fn(),
    user: { id: "map-reader" as User.Id } as { id: User.Id } | undefined,
    startLayerQueries: vi.fn(),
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
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mock.runQuery } };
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
vi.mock("@/views/GisApp/MapViewer/MapViewerFrame", () => {
  return {
    MapViewerFrame: () => {
      return <div data-testid="map-viewer" />;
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

beforeEach(() => {
  vi.resetAllMocks();
  mock.user = { id: "map-reader" as User.Id };
  mock.getMap.mockResolvedValue(LIVE_MAP);
  mock.getSalt.mockResolvedValue("test-salt");
  mock.getDatasets.mockResolvedValue(DATASETS);
  mock.useRoles.mockReturnValue([{ data_sources: "viewer" }, false, {}]);
  mock.startLayerQueries.mockReturnValue({});
});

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
    screen.getByTestId("map-viewer"),
  );
  expect(mock.getDatasets).toHaveBeenCalledTimes(check === "dataset" ? 2 : 1);
  expect(mock.getMap).toHaveBeenCalledTimes(check === "map" ? 2 : 1);
});

function _makeReader({
  height,
  mode,
  workspaceId = WORKSPACE_ID,
}: {
  height?: number;
  mode: "read" | "print";
  workspaceId?: Workspace.Id;
}) {
  const data = createLiveGadgetDataSource({ workspaceId });
  const document = { ...DataPageDocument.makeEmpty(), blocks: [{ ...MAP, height }] };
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
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(screen.getByTestId("map-viewer"));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  expect(mock.getMap).toHaveBeenCalledOnce();
});

it("keeps the fallback jitter salt when the same map widget rerenders", async () => {
  mock.getSalt.mockResolvedValue(undefined);
  const reader = _makeReader({ mode: "read" });
  const { rerender } = _renderWithQueries(reader());
  await screen.findByTestId("map-viewer");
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
  const { useLiveMapViewerState } = await vi.importActual<
    typeof import("@/views/GisApp/MapViewer/useLiveMapViewerState")
  >("@/views/GisApp/MapViewer/useLiveMapViewerState");
  mock.startLayerQueries.mockImplementation(useLiveMapViewerState);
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
  await screen.findByTestId("map-viewer");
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
    screen.getByTestId("map-viewer"),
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
  expect(region).toContainElement(screen.getByTestId("map-viewer"));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();

  mock.startLayerQueries.mockClear();
  mock.getDatasets.mockResolvedValue(readableDatasets);
  await act(async () => {
    await client.invalidateQueries({ queryKey: DATASET_QUERY_KEY });
  });
  expect(await screen.findByRole("region", { name: "Not available" })).toBe(region);
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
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
    screen.getByTestId("map-viewer"),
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
  expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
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
  expect(await screen.findByTestId("map-viewer")).toBeVisible();
  expect(mock.getMap).toHaveBeenCalledTimes(2);
  expect(mock.getDatasets).toHaveBeenCalledOnce();
  mock.startLayerQueries.mockClear();

  mock.getDatasets.mockResolvedValue(DATASETS.slice(0, 1));
  rerender(<GadgetFrame {...props} mode="read" />);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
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
    expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();

    access.resolve(DATASETS.slice(0, 1));
    expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
    expect(mock.startLayerQueries).not.toHaveBeenCalled();
  },
);
