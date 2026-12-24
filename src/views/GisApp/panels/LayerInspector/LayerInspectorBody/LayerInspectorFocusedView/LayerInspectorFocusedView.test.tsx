import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { makePointLayerFixture } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { LayerInspectorFocusedView } from "@/views/GisApp/panels/LayerInspector/LayerInspectorBody/LayerInspectorFocusedView/LayerInspectorFocusedView";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactElement } from "react";

const EMPTY_PLACES_SET = new Set();
vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetLookup: () => {
        return { datasetIds: EMPTY_PLACES_SET, isResolved: true };
      },
    },
  };
});
vi.mock(
  "@/views/GisApp/panels/LayerInspector/DataSection/useBoundarySourceOptions/useBoundarySourceOptions",
  () => {
    return {
      useBoundarySourceOptions: () => {
        return { options: [], isLoading: false };
      },
    };
  },
);
// Column counts stay pending, so a Categories switch is held as unconfirmed.
vi.mock(
  "@/clients/queries/ColumnDistinctValues/useColumnCardinalities/useColumnCardinalities",
  () => {
    return {
      useColumnCardinalities: () => {
        return {
          data: undefined,
          isSuccess: false,
          isPending: true,
          isError: false,
          fetchStatus: "fetching",
        };
      },
    };
  },
);
vi.mock(
  "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues",
  () => {
    return {
      useColumnDistinctValues: () => {
        return {
          data: undefined,
          isSuccess: false,
          isPending: false,
          isError: false,
          fetchStatus: "idle",
          refetch: vi.fn(),
        };
      },
    };
  },
);

function _makeClassificationView(
  options: Readonly<{
    layer: MapLayer.T;
    onLayerChange: LayerChangeHandler;
  }>,
): ReactElement {
  return (
    <LayerInspectorFocusedView
      layer={options.layer}
      viewState={undefined}
      onLayerChange={options.onLayerChange}
      inspectorView={{ type: "classification" }}
      onCloseMatchReport={vi.fn()}
    />
  );
}

describe("LayerInspectorFocusedView", () => {
  it("does not restore an unconfirmed Categories switch after another layer is selected", () => {
    const onLayerChange = vi.fn();
    const { layer: firstLayer } = makePointLayerFixture();
    const { layer: otherLayer } = makePointLayerFixture();
    const { rerender } = render(
      _makeClassificationView({ layer: firstLayer, onLayerChange }),
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    expect(screen.getByRole("combobox", { name: "Column" })).toHaveValue(
      "country",
    );

    rerender(_makeClassificationView({ layer: otherLayer, onLayerChange }));
    rerender(_makeClassificationView({ layer: firstLayer, onLayerChange }));

    expect(
      screen.queryByRole("combobox", { name: "Column" }),
    ).not.toBeInTheDocument();
  });
});
