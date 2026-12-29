import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import {
  makePointLayerFixture,
  withCategoricalCircle,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

type DistinctMockEntry = {
  data?: ColumnDistinctValuesResult;
  isSuccess: boolean;
  isPending?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  fetchStatus?: "fetching" | "paused" | "idle";
  refetch?: () => void;
};

const mockState = vi.hoisted(() => {
  return {
    cardinalityData: undefined as Map<QueryColumn.Id, number> | undefined,
    cardinalityIsSuccess: true,
    cardinalityIsError: false,
    lastCardinalityOptions: undefined as
      | { enabled?: boolean; hasPendingFilters?: boolean }
      | undefined,
    distinctValuesByColumnId: new Map<QueryColumn.Id, DistinctMockEntry>(),
    distinctCallsByColumnId: new Map<QueryColumn.Id, number>(),
  };
});

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetLookup: () => {
        return { datasetIds: new Set(), isResolved: true };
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

vi.mock(
  "@/clients/queries/ColumnDistinctValues/useColumnCardinalities/useColumnCardinalities",
  () => {
    return {
      useColumnCardinalities: (options: {
        enabled?: boolean;
        hasPendingFilters?: boolean;
      }) => {
        mockState.lastCardinalityOptions = options;
        if (options.enabled === false) {
          return {
            data: undefined,
            isSuccess: false,
            isPending: true,
            isLoading: false,
            isError: false,
            fetchStatus: "idle",
          };
        }
        return {
          data: mockState.cardinalityData,
          isSuccess: mockState.cardinalityIsSuccess,
          isPending:
            !mockState.cardinalityIsSuccess && !mockState.cardinalityIsError,
          isLoading:
            !mockState.cardinalityIsSuccess && !mockState.cardinalityIsError,
          isError: mockState.cardinalityIsError,
          fetchStatus:
            mockState.cardinalityIsSuccess || mockState.cardinalityIsError
              ? "idle"
              : "fetching",
        };
      },
    };
  },
);

vi.mock(
  "@/clients/queries/ColumnDistinctValues/useColumnDistinctValues",
  () => {
    return {
      useColumnDistinctValues: (options: {
        column?: QueryColumn.T;
        enabled?: boolean;
      }) => {
        if (options.enabled === false || !options.column) {
          return {
            data: undefined,
            isSuccess: false,
            isPending: true,
            isLoading: false,
            isError: false,
            fetchStatus: "idle" as const,
            refetch: vi.fn(),
          };
        }
        mockState.distinctCallsByColumnId.set(
          options.column.id,
          (mockState.distinctCallsByColumnId.get(options.column.id) ?? 0) + 1,
        );
        const entry = mockState.distinctValuesByColumnId.get(options.column.id);
        return {
          data: entry?.data,
          isSuccess: entry?.isSuccess ?? false,
          isPending: entry?.isPending ?? false,
          isLoading: entry?.isLoading ?? entry?.isPending ?? false,
          isError: entry?.isError ?? false,
          fetchStatus: entry?.fetchStatus ?? "idle",
          refetch: entry?.refetch ?? vi.fn(),
        };
      },
    };
  },
);

beforeEach(() => {
  mockState.cardinalityData = undefined;
  mockState.cardinalityIsSuccess = true;
  mockState.cardinalityIsError = false;
  mockState.lastCardinalityOptions = undefined;
  mockState.distinctValuesByColumnId.clear();
  mockState.distinctCallsByColumnId.clear();
});

function _renderStateful(initialLayer: MapLayer.T) {
  let currentLayer = initialLayer;
  const rerenderRef: { current?: (node: React.ReactNode) => void } = {};
  const renderEditor = () => {
    return (
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />
    );
  };
  const onLayerChange = vi.fn((updater: (cur: MapLayer.T) => MapLayer.T) => {
    currentLayer = updater(currentLayer);
    rerenderRef.current?.(renderEditor());
  });
  const utils = render(renderEditor());
  rerenderRef.current = utils.rerender;
  return {
    getLayer: () => {
      return currentLayer;
    },
    onLayerChange,
    rerenderWith: (nextLayer: MapLayer.T) => {
      currentLayer = nextLayer;
      utils.rerender(renderEditor());
    },
    unmount: utils.unmount,
  };
}

function _makeDistinctSuccess(
  options: Readonly<{
    values: ReadonlyArray<{ value: string; count: number }>;
    fetchStatus?: "fetching" | "paused" | "idle";
  }>,
): DistinctMockEntry {
  return {
    isSuccess: true,
    fetchStatus: options.fetchStatus ?? "idle",
    data: {
      values: options.values,
      totalDistinctCount: options.values.length,
      totalRowCount: options.values.reduce((total, { count }) => {
        return total + count;
      }, 0),
      hasMore: false,
    },
  };
}

function _getCategoricalColor(layer: MapLayer.T) {
  if (
    layer.symbology.type === "circle" &&
    layer.symbology.color.type === "categorical"
  ) {
    return layer.symbology.color;
  }
  return undefined;
}

describe("ClassificationEditor categorical regression fixes", () => {
  it("disables cardinality prefetching when already editing a categorical layer with no pending upgrade", () => {
    const { layer, facilityType } = makePointLayerFixture();
    const categorizedLayer = withCategoricalCircle({
      layer,
      columnId: facilityType.id,
      categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
    });
    _renderStateful(categorizedLayer);
    expect(mockState.lastCardinalityOptions?.enabled).toBe(false);
  });

  it("auto-rebinds a legacy empty-placeholder layer bound to latitude instead of querying latitude", () => {
    const { layer, lat, facilityType, country } = makePointLayerFixture();
    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityType.id, 3],
    ]);
    mockState.cardinalityIsSuccess = true;
    const harness = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: lat.id,
        categories: [{ value: "", label: "", color: "#0072b2" }],
      }),
    );

    expect(mockState.distinctCallsByColumnId.get(lat.id)).toBeUndefined();
    const color = _getCategoricalColor(harness.getLayer());
    expect(color?.value).toEqual({
      type: "queryColumn",
      column: facilityType.id,
    });
  });

  it("upgrades cleanly when cardinality settles after clicking Categories even if provisional column had cached distinct values", () => {
    const { layer, country, facilityType } = makePointLayerFixture();
    mockState.cardinalityIsSuccess = false;
    mockState.distinctValuesByColumnId.set(
      country.id,
      _makeDistinctSuccess({ values: [{ value: "Peru", count: 14 }] }),
    );
    mockState.distinctValuesByColumnId.set(
      facilityType.id,
      _makeDistinctSuccess({
        values: [
          { value: "Clinic", count: 6 },
          { value: "Hospital", count: 5 },
        ],
      }),
    );

    const harness = _renderStateful(layer);
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    expect(mockState.distinctCallsByColumnId.get(country.id)).toBeUndefined();
    expect(screen.getByText("Loading categories...")).toBeInTheDocument();

    mockState.cardinalityIsSuccess = true;
    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityType.id, 2],
    ]);
    harness.rerenderWith(harness.getLayer());
    harness.rerenderWith(harness.getLayer());

    const color = _getCategoricalColor(harness.getLayer());
    expect(color?.value).toEqual({
      type: "queryColumn",
      column: facilityType.id,
    });
    expect(color?.categories.map(prop("value"))).toEqual([
      "Clinic",
      "Hospital",
    ]);
  });

  it("keeps manual column selection authoritative while cardinality is pending and falls back cleanly on cardinality error", () => {
    const { layer, country, facilityName } = makePointLayerFixture();
    mockState.cardinalityIsSuccess = false;
    mockState.distinctValuesByColumnId.set(
      facilityName.id,
      _makeDistinctSuccess({ values: [{ value: "Central", count: 4 }] }),
    );
    mockState.distinctValuesByColumnId.set(
      country.id,
      _makeDistinctSuccess({ values: [{ value: "Peru", count: 14 }] }),
    );

    const manualHarness = _renderStateful(layer);
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Column" }));
    fireEvent.click(
      screen.getByRole("option", { name: "facility_name", hidden: true }),
    );
    manualHarness.rerenderWith(manualHarness.getLayer());

    const manualColor = _getCategoricalColor(manualHarness.getLayer());
    expect(manualColor?.value).toEqual({
      type: "queryColumn",
      column: facilityName.id,
    });
    expect(manualColor?.categories[0]?.value).toBe("Central");

    manualHarness.unmount();
    const errorHarness = _renderStateful(layer);
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    mockState.cardinalityIsError = true;
    errorHarness.rerenderWith(errorHarness.getLayer());
    errorHarness.rerenderWith(errorHarness.getLayer());

    const fallbackColor = _getCategoricalColor(errorHarness.getLayer());
    expect(fallbackColor?.value).toEqual({
      type: "queryColumn",
      column: country.id,
    });
    expect(fallbackColor?.categories[0]?.value).toBe("Peru");
  });

  it("populates cleanly when switching A -> B (errored) -> A without getting stuck", () => {
    const { layer, facilityType, country } = makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(
      facilityType.id,
      _makeDistinctSuccess({ values: [{ value: "Clinic", count: 6 }] }),
    );
    mockState.distinctValuesByColumnId.set(country.id, {
      isSuccess: false,
      isError: true,
    });
    const harness = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: facilityType.id,
        categories: [],
      }),
    );
    harness.rerenderWith(harness.getLayer());

    fireEvent.click(screen.getByRole("combobox", { name: "Column" }));
    fireEvent.click(
      screen.getByRole("option", { name: "country", hidden: true }),
    );
    harness.rerenderWith(harness.getLayer());

    fireEvent.click(screen.getByRole("combobox", { name: "Column" }));
    fireEvent.click(
      screen.getByRole("option", { name: "facility_type", hidden: true }),
    );
    harness.rerenderWith(harness.getLayer());

    expect(_getCategoricalColor(harness.getLayer())?.categories[0]?.value).toBe(
      "Clinic",
    );
  });

  it("does not commit stale cached values while a refetch is actively fetching", () => {
    const { layer, facilityType } = makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(
      facilityType.id,
      _makeDistinctSuccess({
        values: [{ value: "StaleValue", count: 1 }],
        fetchStatus: "fetching",
      }),
    );
    const harness = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: facilityType.id,
        categories: [],
      }),
    );
    expect(_getCategoricalColor(harness.getLayer())?.categories).toEqual([]);

    mockState.distinctValuesByColumnId.set(
      facilityType.id,
      _makeDistinctSuccess({
        values: [{ value: "FreshValue", count: 4 }],
        fetchStatus: "idle",
      }),
    );
    harness.rerenderWith(harness.getLayer());
    expect(_getCategoricalColor(harness.getLayer())?.categories[0]?.value).toBe(
      "FreshValue",
    );
  });
});
