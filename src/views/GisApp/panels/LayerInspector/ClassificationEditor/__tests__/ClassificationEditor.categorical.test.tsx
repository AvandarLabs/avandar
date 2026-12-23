import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { fireEvent, render, screen } from "@/test-utils";
import {
  makePointLayerFixture,
  makeTestQueryColumn,
  withCategoricalCircle,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

type DistinctMockEntry = {
  data?: ColumnDistinctValuesResult;
  isSuccess: boolean;
  isPending?: boolean;
  isError?: boolean;
  refetch?: () => void;
};

const mockState = vi.hoisted(() => {
  return {
    cardinalityData: undefined as Map<QueryColumn.Id, number> | undefined,
    cardinalityIsSuccess: true,
    distinctValuesByColumnId: new Map<QueryColumn.Id, DistinctMockEntry>(),
  };
});

/** Answer for a column whose only value is Clinic. */
const CLINIC_ONLY: DistinctMockEntry = {
  isSuccess: true,
  data: {
    values: [{ value: "Clinic", count: 6 }],
    totalDistinctCount: 1,
    totalRowCount: 6,
    hasMore: false,
  },
};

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
vi.mock(
  "@/clients/queries/ColumnDistinctValues/useColumnCardinalities/useColumnCardinalities",
  () => {
    return {
      useColumnCardinalities: () => {
        return {
          data: mockState.cardinalityData,
          isSuccess: mockState.cardinalityIsSuccess,
          isPending: !mockState.cardinalityIsSuccess,
          isError: false,
          fetchStatus: mockState.cardinalityIsSuccess ? "idle" : "fetching",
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
        const entry =
          options.enabled === false || !options.column
            ? undefined
            : mockState.distinctValuesByColumnId.get(options.column.id);
        return {
          data: entry?.data,
          isSuccess: entry?.isSuccess ?? false,
          isPending: entry?.isPending ?? false,
          isError: entry?.isError ?? false,
          fetchStatus: "idle",
          refetch: entry?.refetch ?? vi.fn(),
        };
      },
    };
  },
);

beforeEach(() => {
  mockState.cardinalityData = undefined;
  mockState.cardinalityIsSuccess = true;
  mockState.distinctValuesByColumnId.clear();
});

function _renderStateful(initialLayer: MapLayer.T) {
  let currentLayer = initialLayer;
  const onLayerChange = vi.fn((updater: (cur: MapLayer.T) => MapLayer.T) => {
    currentLayer = updater(currentLayer);
  });
  const utils = render(
    <ClassificationEditor
      layer={currentLayer}
      onLayerChange={onLayerChange}
      onBack={vi.fn()}
    />,
  );
  const rerenderWith = (nextLayer: MapLayer.T) => {
    currentLayer = nextLayer;
    utils.rerender(
      <ClassificationEditor
        layer={nextLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );
  };
  return {
    getLayer: () => {
      return currentLayer;
    },
    onLayerChange,
    rerenderCurrent: () => {
      rerenderWith(currentLayer);
    },
    rerenderWith,
  };
}

describe("ClassificationEditor categorical color", () => {
  it("picks the lowest-cardinality text column when switching to Categories and preserves geoBinding", () => {
    const { layer, lat, lng, country, facilityName, facilityType } =
      makePointLayerFixture();
    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityName.id, 92],
      [facilityType.id, 4],
    ]);
    const harness = _renderStateful(layer);
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );

    const updated = harness.getLayer();
    expect(updated.geoBinding).toEqual(layer.geoBinding);
    expect(updated.source.queryColumns.map(prop("id"))).toEqual([
      lat.id,
      lng.id,
      facilityType.id,
    ]);
    expect(updated.symbology).toMatchObject({
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: facilityType.id },
        categories: [],
        other: { color: "#969696", label: "" },
      },
    });
  });

  it("saves the lowest-cardinality text column only once cardinality settles after clicking Categories", () => {
    const { layer, country, facilityName, facilityType } =
      makePointLayerFixture();
    mockState.cardinalityIsSuccess = false;
    const harness = _renderStateful(layer);

    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    expect(screen.getByRole("combobox", { name: "Column" })).toHaveValue(
      "country",
    );
    expect(harness.getLayer()).toBe(layer);

    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityName.id, 92],
      [facilityType.id, 4],
    ]);
    mockState.cardinalityIsSuccess = true;
    harness.rerenderCurrent();

    expect(harness.getLayer().symbology).toMatchObject({
      color: { value: { type: "queryColumn", column: facilityType.id } },
    });
  });

  it("auto-populates up to 10 categories with counts and shows truncation caption when hasMore", () => {
    const { layer, facilityType } = makePointLayerFixture();
    const values = Array.from({ length: 10 }, (_, index) => {
      return { value: `Type ${index + 1}`, count: 20 - index };
    });
    mockState.distinctValuesByColumnId.set(facilityType.id, {
      isSuccess: true,
      data: {
        values,
        totalDistinctCount: 14,
        totalRowCount: 200,
        hasMore: true,
      },
    });
    const harness = _renderStateful(
      withCategoricalCircle({ layer, columnId: facilityType.id }),
    );

    expect(harness.getLayer().symbology).toMatchObject({
      color: {
        categories: expect.arrayContaining([
          { value: "Type 1", label: "", color: "#0072b2" },
          { value: "Type 10", label: "", color: "#882255" },
        ]),
      },
    });
    harness.rerenderCurrent();

    expect(screen.getByLabelText("Type 1 label")).toHaveAttribute(
      "placeholder",
      "Type 1",
    );
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Showing top 10 of 14 values. Remaining values are grouped as Other.",
      ),
    ).toBeInTheDocument();
  });

  it("edits category label and Other label without altering raw category value", () => {
    const { layer, facilityType } = makePointLayerFixture();
    const harness = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: facilityType.id,
        categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
      }),
    );

    fireEvent.change(screen.getByLabelText("Clinic label"), {
      target: { value: "Health clinic" },
    });
    fireEvent.change(screen.getByLabelText("Other label"), {
      target: { value: "All remaining" },
    });

    expect(harness.getLayer().symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", label: "Health clinic", color: "#0072b2" },
        ],
        other: { color: "#969696", label: "All remaining" },
      },
    });
  });

  it("preserves saved categorical layers and self-heals legacy empty placeholders", () => {
    const { layer, facilityType } = makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(facilityType.id, CLINIC_ONLY);
    const saved = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: facilityType.id,
        categories: [
          { value: "Clinic", label: "Custom clinic", color: "#d55e00" },
        ],
      }),
    );
    expect(saved.onLayerChange).not.toHaveBeenCalled();

    const legacy = _renderStateful(
      withCategoricalCircle({
        layer,
        columnId: facilityType.id,
        categories: [
          { value: "", label: "", color: "#2171b5" },
          { value: "", label: "", color: "#f16913" },
          { value: "", label: "", color: "#31a354" },
        ],
      }),
    );
    expect(legacy.getLayer().symbology).toMatchObject({
      color: {
        categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
      },
    });
  });

  it("guards against a stale updater applying column A categories after switching to column B", () => {
    const { layer, facilityType, country } = makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(facilityType.id, CLINIC_ONLY);
    const layerOnA = withCategoricalCircle({
      layer,
      columnId: facilityType.id,
    });
    const layerOnB = withCategoricalCircle({ layer, columnId: country.id });
    const onLayerChange = vi.fn();

    render(
      <ClassificationEditor
        layer={layerOnA}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );
    expect(onLayerChange.mock.calls[0]![0](layerOnB)).toBe(layerOnB);
  });

  it("disables Categories for grid-bin layers and hides histogram in single-color mode", () => {
    const { layer } = makePointLayerFixture();
    const gridLayer: MapLayer.T = {
      ...layer,
      geoBinding: {
        type: "binPointsToGrid",
        grid: "hex",
        sizeMeters: 10_000,
        points: {
          type: "latLngColumns",
          latitude: uuid<QueryColumn.Id>(),
          longitude: uuid<QueryColumn.Id>(),
        },
        aggregation: {
          operation: "count",
          outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
        },
      },
    };
    _renderStateful(gridLayer);

    expect(screen.queryByLabelText("Value distribution")).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    expect(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("renders colored histogram bars and column group/search rules", () => {
    const { layer, facilityType, country, facilityName } =
      makePointLayerFixture();
    const categorizedLayer = withCategoricalCircle({
      layer,
      columnId: facilityType.id,
      categories: [
        { value: "Clinic", label: "Health clinic", color: "#0072b2" },
      ],
      entries: [
        { type: "value", color: "#0072b2", label: "Health clinic", count: 6 },
        { type: "value", color: "#969696", label: "", count: 2 },
      ],
    });
    const harness = _renderStateful(categorizedLayer);

    expect(
      screen.getByLabelText("Health clinic: 6 values").style.backgroundColor,
    ).toBe("#0072b2");
    expect(screen.getByLabelText("Other: 2 values")).toBeInTheDocument();

    const columnSelect = screen.getByRole("combobox", { name: "Column" });
    expect(columnSelect).toHaveAttribute("readonly");
    fireEvent.click(columnSelect);
    expect(screen.getByText("Text")).toBeInTheDocument();

    harness.rerenderWith({
      ...categorizedLayer,
      source: {
        ...categorizedLayer.source,
        sourceColumns: [
          ...categorizedLayer.source.queryColumns,
          country,
          facilityName,
          facilityType,
          ...Array.from({ length: 7 }, (_, index) => {
            return makeTestQueryColumn({
              datasetId: categorizedLayer.source.dataSource!.id as Dataset.Id,
              workspaceId: categorizedLayer.source.dataSource!.workspaceId,
              name: `extra_${index}`,
            });
          }),
        ],
      },
    });
    expect(
      screen.getByRole("combobox", { name: "Column" }),
    ).not.toHaveAttribute("readonly");
  });
});
