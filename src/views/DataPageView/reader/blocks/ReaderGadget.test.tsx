/** A live map withholds its author title and drawing until access is known. */
import { Model } from "@avandar/models";
import { noop } from "@avandar/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import { render, screen, waitFor } from "@/test-utils";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createTestViewerMap } from "@/views/GisApp/MapViewer/__tests__/MapViewer.testFixtures";
import { createLiveGadgetDataSource } from "../../gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { GadgetFrame } from "../../gadgets/GadgetFrame/GadgetFrame";
import { DataPageReader } from "../DataPageReader";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement, ReactNode } from "react";

const mock = vi.hoisted(() => {
  return {
    getMap: vi.fn(),
    getDatasets: vi.fn(),
    useGetMap: vi.fn(),
    useGetDatasets: vi.fn(),
    startLayerQueries: vi.fn(),
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      getById: mock.getMap,
      useGetById: mock.useGetMap,
      useGetJitterSalt: () => ["test-salt", false],
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => ({
      useRouteContext: () => ({ user: undefined }),
    }),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getAll: mock.getDatasets, useGetAll: mock.useGetDatasets },
  };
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
  vi.clearAllMocks();
  mock.getMap.mockResolvedValue(LIVE_MAP);
  mock.getDatasets.mockResolvedValue(DATASETS);
  mock.useGetMap.mockReturnValue([LIVE_MAP, false]);
  mock.useGetDatasets.mockReturnValue([DATASETS, false]);
  mock.startLayerQueries.mockReturnValue({});
});

function _renderWithQueries(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

function _makeReader({
  height,
  mode,
}: {
  height?: number;
  mode: "read" | "print";
}) {
  const data = createLiveGadgetDataSource({ workspaceId: WORKSPACE_ID });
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
  mock.useGetDatasets.mockReturnValue([undefined, true]);
  const reader = _makeReader({ height, mode });
  const { container, rerender } = _renderWithQueries(reader());
  const gadget = container.querySelector<HTMLElement>('[data-tile-id="map"]');
  expect(gadget?.style.getPropertyValue("--block-height")).toBe(height ? `${height}px` : "");
  expect(gadget?.style.getPropertyValue("--usual-height")).toBe("420px");
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  await waitFor(() => {
    expect(mock.useGetDatasets).toHaveBeenCalled();
  });
  mock.useGetDatasets.mockReturnValue([DATASETS.slice(0, 1), false]);
  rerender(reader());
  expect(screen.getByRole("region", { name: "Not available" })).toHaveTextContent("Not available");
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(container.querySelector('[data-tile-id="map"]')).toBe(gadget);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it("shows the title and draws the map when every layer is readable", async () => {
  _renderWithQueries(_makeReader({ mode: "read" })());
  expect(await screen.findByRole("region", { name: AUTHOR_TITLE })).toContainElement(screen.getByTestId("map-viewer"));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();
  expect(mock.getDatasets).not.toHaveBeenCalled();
  expect(mock.getMap).not.toHaveBeenCalled();
});

it("updates an initially denied map immediately when dataset access changes", async () => {
  const readableDatasets = DATASETS.slice(0, 1);
  mock.getDatasets.mockResolvedValue(readableDatasets);
  mock.useGetDatasets.mockReturnValue([readableDatasets, false]);
  const reader = _makeReader({ mode: "read" });
  const { container, rerender } = _renderWithQueries(reader());
  const region = await screen.findByRole("region", { name: "Not available" });
  expect(region).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.useGetDatasets.mockReturnValue([DATASETS, false]);
  rerender(reader());
  expect(region).toHaveAccessibleName(AUTHOR_TITLE);
  expect(region).toContainElement(screen.getByTestId("map-viewer"));
  expect(screen.getByText(AUTHOR_TITLE)).toBeVisible();
  expect(mock.startLayerQueries).toHaveBeenCalled();

  mock.startLayerQueries.mockClear();
  mock.useGetDatasets.mockReturnValue([readableDatasets, false]);
  rerender(reader());
  expect(region).toHaveAccessibleName("Not available");
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getDatasets).not.toHaveBeenCalled();
});

it.each([
  ["missing", undefined],
  ["from another workspace", { ...LIVE_MAP, workspaceId: uuid<Workspace.Id>() }],
  ["with a different id", { ...LIVE_MAP, id: uuid<AvaMap.Id>() }],
] as const)("withholds a map %s without reading its layers", async (_label, map) => {
  mock.useGetMap.mockReturnValue([map, false]);
  const { container } = _renderWithQueries(_makeReader({ mode: "read" })());

  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.useGetDatasets).not.toHaveBeenCalled();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
});

it.each(["read", "print"] as const)("keeps the title and queries behind access to the actual map in %s mode", async (mode) => {
  const currentMap = {
    ...LIVE_MAP,
    config: { ...LIVE_MAP.config, layers: [...LAYERS, createQueryableLayer()] },
  };
  mock.useGetMap.mockReturnValue([currentMap, false]);
  mock.useGetDatasets.mockReturnValue([undefined, true]);
  const reader = _makeReader({ mode });
  const { container, rerender } = _renderWithQueries(reader());
  await waitFor(() => {
    expect(mock.useGetDatasets).toHaveBeenCalled();
  });
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.useGetDatasets.mockReturnValue([DATASETS, false]);
  rerender(reader());
  expect(screen.getByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();

  mock.useGetMap.mockReturnValue([LIVE_MAP, false]);
  rerender(reader());
  expect(screen.getByRole("region", { name: AUTHOR_TITLE })).toContainElement(
    screen.getByTestId("map-viewer"),
  );
  expect(mock.startLayerQueries).toHaveBeenLastCalledWith(
    expect.objectContaining({ avaMap: LIVE_MAP }),
  );

  mock.startLayerQueries.mockClear();
  mock.useGetMap.mockReturnValue([currentMap, false]);
  rerender(reader());
  expect(screen.getByRole("region", { name: "Not available" })).toBeVisible();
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
  expect(mock.getMap).toHaveBeenCalledOnce();
  expect(mock.getDatasets).not.toHaveBeenCalled();
  mock.startLayerQueries.mockClear();

  mock.useGetDatasets.mockReturnValue([DATASETS.slice(0, 1), false]);
  rerender(<GadgetFrame {...props} mode="read" />);
  expect(screen.getByRole("region", { name: "Map" })).toBeVisible();
  expect(screen.queryByTestId("map-viewer")).not.toBeInTheDocument();
  expect(await screen.findByRole("region", { name: "Not available" })).toBeVisible();
  expect(container.innerHTML).not.toContain(AUTHOR_TITLE);
  expect(mock.startLayerQueries).not.toHaveBeenCalled();
  expect(mock.getMap).toHaveBeenCalledOnce();
});
