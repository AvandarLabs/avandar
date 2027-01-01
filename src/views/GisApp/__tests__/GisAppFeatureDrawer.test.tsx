import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { render, screen } from "@/test-utils";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";

// Neither neighbor of the inspector is under test, and `maplibre-gl` cannot
// load in jsdom.
vi.mock("maplibre-gl", () => {
  return { Map: vi.fn(), NavigationControl: vi.fn() };
});
vi.mock("@/views/GisApp/GisAppExportSurfaces", () => {
  return {
    GisAppExportSurfaces: () => {
      return null;
    },
  };
});
vi.mock("@/views/GisApp/GisAppFeatureListDrawer", () => {
  return {
    GisAppFeatureListDrawer: () => {
      return null;
    },
  };
});

const { GisAppFeatureDrawer } =
  await import("@/views/GisApp/GisAppFeatureDrawer");

function _makeLayer(name: string): MapLayer.T {
  return {
    ...MapLayer.makeEmpty(name),
    popup: {
      columnIds: "all",
      action: {
        label: `Open in ${name}`,
        urlTemplate: "https://example.test/{site}",
      },
    },
  };
}

describe("GisAppFeatureDrawer", () => {
  it("binds an opened grouped row to its owner, not the sidebar layer", () => {
    const requests = _makeLayer("Requests");
    const schools = _makeLayer("Schools");
    const app = {
      ...({} as GisAppState),
      isInspectorOpen: true,
      selectedFeature: {
        type: "Feature",
        properties: { site: "S1" },
        geometry: { type: "Point", coordinates: [10, 10] },
      },
      selectedLayer: requests,
      pointDetailLayer: schools,
      pointResults: {
        groups: [],
        onPageChange: vi.fn(),
        onView: vi.fn(),
      },
      categoryValueNames: new Map(),
      mapInstance: {
        mapRef: { current: undefined },
      } as GisAppState["mapInstance"],
    } satisfies GisAppState;

    render(
      <GisAppFeatureDrawer
        app={app}
        canvasRef={createRef<HTMLDivElement>()}
        isFeatureListOpen={false}
        isExportOpen={false}
        setIsExportOpen={vi.fn()}
        placeActions={{
          placesDatasetIds: new Set(),
          onEdit: vi.fn(),
          onMove: vi.fn(),
          onDelete: vi.fn(),
        }}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Open in Schools" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open in Requests" })).toBeNull();
  });
});
