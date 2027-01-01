import "./MapViewer.mocks";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import { MapPBlock } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/MapPBlock";
import { DEFAULT_MAP_PBLOCK_SETTINGS } from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import { MapGadgetWidget } from "@/views/DataPageView/gadgets/MapGadget/MapGadgetWidget/MapGadgetWidget";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";

const { mapViewerMocks } = await import("./MapViewer.mocks");
const {
  MAP_VIEWER_JITTER_SALT,
  MAP_VIEWER_LIVE_SOURCE,
  MAP_VIEWER_MAP_ID,
  MAP_VIEWER_WORKSPACE_ID,
  createTestViewerMap,
  createTestViewerRendering,
} = await import("./MapViewer.testFixtures");

const {
  useGetDatasetsMock,
  useGetJitterSaltMock,
  useGetMapByIdMock,
  useMapCanvasSpy,
  useMapLayerRenderingMock,
} = mapViewerMocks;

function _renderMapGadget(): void {
  render(
    <MapGadgetWidget
      block={{ id: "map-block", type: "gadget", kind: "map", settings: {} }}
      settings={{
        mapId: MAP_VIEWER_MAP_ID,
        view: { type: "saved" },
        showLegend: true,
        isInteractive: true,
      }}
      data={{
        key: "test",
        load: vi.fn(),
        getFields: vi.fn(),
        getFieldValues: vi.fn(),
        getMapSource: () => {
          return MAP_VIEWER_LIVE_SOURCE;
        },
      }}
      filters={[]}
      mode="read"
    />,
  );
}

function _renderLegacyMapBlock(): ReturnType<typeof render> {
  return render(
    <MapPBlock
      id="Map-1"
      {...DEFAULT_MAP_PBLOCK_SETTINGS}
      mapId={MAP_VIEWER_MAP_ID}
      puck={{
        renderDropZone: () => {
          return null;
        },
        metadata: {
          auth: "workspace",
          dataPageId: "00000000-0000-4000-8000-000000000001",
          workspaceId: MAP_VIEWER_WORKSPACE_ID,
        },
        isEditing: true,
        dragRef: null,
      }}
    />,
  );
}

describe("MapViewer offline basemaps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useGetDatasetsMock.mockReturnValue([[], false]);
    useMapLayerRenderingMock.mockReturnValue(createTestViewerRendering());
    useGetJitterSaltMock.mockReturnValue([MAP_VIEWER_JITTER_SALT, false]);
  });

  it("keeps a map gadget's authorized layers and panned camera across offline style swaps", () => {
    const layer = createQueryableLayer();
    const map = createTestViewerMap([layer]);
    useGetDatasetsMock.mockReturnValue([[layer.source.dataSource], false]);
    useGetMapByIdMock.mockReturnValue([map, false]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(true);
    const pannedView: AvaMapConfig.ViewState = { center: [18, 28], zoom: 7 };
    try {
      _renderMapGadget();
      const initialCanvas = useMapCanvasSpy.mock.lastCall?.[0];
      expect(initialCanvas).toMatchObject({
        basemap: map.config.basemap,
        view: map.config.view,
      });
      act(() => {
        initialCanvas?.onViewChange?.(pannedView);
      });
      act(() => {
        connection.mockReturnValue(false);
        window.dispatchEvent(new Event("offline"));
      });
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: { type: "none", background: expect.any(String) },
          spec: initialCanvas?.spec,
          view: pannedView,
        }),
      );
      expect(
        screen.getByText("MapLibre, OpenStreetMap contributors"),
      ).toBeInTheDocument();
      expect(useMapLayerRenderingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mapConfig: map.config,
          jitterSalt: MAP_VIEWER_JITTER_SALT,
          workspaceId: MAP_VIEWER_WORKSPACE_ID,
          view: pannedView,
        }),
      );
      act(() => {
        connection.mockReturnValue(true);
        window.dispatchEvent(new Event("online"));
      });
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: map.config.basemap,
          view: pannedView,
        }),
      );
    } finally {
      connection.mockRestore();
    }
  });

  it("keeps a map gadget's custom attribution when the canvas switches offline", () => {
    const map = createTestViewerMap([]);
    const basemap = {
      type: "custom",
      kind: "xyz",
      url: "https://tiles.example/{z}/{x}/{y}.png",
      attribution: "Clinic Tile Service",
    } as const;
    useGetMapByIdMock.mockReturnValue([
      { ...map, config: { ...map.config, basemap } },
      false,
    ]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(true);
    try {
      _renderMapGadget();
      expect(screen.getByText("Clinic Tile Service")).toBeInTheDocument();
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ basemap }),
      );

      act(() => {
        connection.mockReturnValue(false);
        window.dispatchEvent(new Event("offline"));
      });

      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: { type: "none", background: expect.any(String) },
        }),
      );
      expect(screen.getByText("Clinic Tile Service")).toBeInTheDocument();
    } finally {
      connection.mockRestore();
    }
  });

  it("opens a map gadget on the flat basemap when mounted offline", () => {
    const map = createTestViewerMap([]);
    useGetMapByIdMock.mockReturnValue([map, false]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(false);
    try {
      _renderMapGadget();
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: { type: "none", background: expect.any(String) },
        }),
      );
      act(() => {
        connection.mockReturnValue(true);
        window.dispatchEvent(new Event("online"));
      });
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ basemap: map.config.basemap }),
      );
    } finally {
      connection.mockRestore();
    }
  });

  it.each<AvaMapConfig.Basemap>([
    { type: "builtIn", style: "avandar" },
    {
      type: "custom",
      kind: "xyz",
      url: "https://tiles.example/{z}/{x}/{y}.png",
      attribution: "Clinic Tile Service",
    },
  ])(
    "keeps the authored $type basemap for a legacy block offline",
    (basemap) => {
      const map = createTestViewerMap([]);
      useGetMapByIdMock.mockReturnValue([
        { ...map, config: { ...map.config, basemap } },
        false,
      ]);
      const connection = vi
        .spyOn(window.navigator, "onLine", "get")
        .mockReturnValue(true);
      try {
        const { unmount } = _renderLegacyMapBlock();
        expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ basemap }),
        );
        act(() => {
          connection.mockReturnValue(false);
          window.dispatchEvent(new Event("offline"));
        });
        expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ basemap }),
        );
        unmount();
        _renderLegacyMapBlock();
        expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ basemap }),
        );
      } finally {
        connection.mockRestore();
      }
    },
  );

  it("keeps an author's background color in a map with no basemap", () => {
    const map = createTestViewerMap([]);
    const basemap = { type: "none", background: "#123456" } as const;
    useGetMapByIdMock.mockReturnValue([
      { ...map, config: { ...map.config, basemap } },
      false,
    ]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(false);
    try {
      _renderMapGadget();
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ basemap }),
      );
    } finally {
      connection.mockRestore();
    }
  });
});
