import { describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { render, screen } from "@/test-utils";
import { queryColumn } from "@/views/GisApp/panels/LayerInspector/StyleSection/__tests__/StyleSection.fixtures";
import { StyleSection } from "@/views/GisApp/panels/LayerInspector/StyleSection/StyleSection";

const LAT_LNG_BINDING: MapLayer.GeoBinding = {
  type: "latLngColumns",
  latitude: queryColumn.id,
  longitude: queryColumn.id,
};

describe("StyleSection spread stacked points", () => {
  it("offers spreading on a point layer drawn one mark per row", () => {
    render(
      <StyleSection
        layer={{ ...MapLayer.makeEmpty("Cases"), geoBinding: LAT_LNG_BINDING }}
        onLayerChange={vi.fn()}
      />,
    );

    expect(
      screen.getByTestId("spread-stacked-points-switch"),
    ).toBeInTheDocument();
  });

  it("does not offer spreading before a point binding exists", () => {
    render(
      <StyleSection
        layer={MapLayer.makeEmpty("Cases")}
        onLayerChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("spread-stacked-points-switch"),
    ).not.toBeInTheDocument();
  });

  it("does not offer spreading on an aggregate-only layer", () => {
    const layer = MapLayer.withSensitivity(
      { ...MapLayer.makeEmpty("Cases"), geoBinding: LAT_LNG_BINDING },
      { mode: "aggregateOnly", minCellCount: 5, minGeoLevel: "admin2" },
    );
    render(<StyleSection layer={layer} onLayerChange={vi.fn()} />);

    expect(
      screen.queryByTestId("spread-stacked-points-switch"),
    ).not.toBeInTheDocument();
  });
});
