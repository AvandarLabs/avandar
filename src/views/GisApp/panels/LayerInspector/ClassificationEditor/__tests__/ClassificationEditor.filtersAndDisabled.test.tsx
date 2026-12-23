import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { COLUMN_DISTINCT_VALUES_QUERY_KEY } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { render, screen, waitFor } from "@/test-utils";
import {
  makePointLayerFixture,
  withCategoricalCircle,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

const runDistinctMock = vi.hoisted(() => {
  return vi.fn();
});

const runCardinalityMock = vi.hoisted(() => {
  return vi.fn();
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
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return {
      runColumnDistinctValuesQuery: runDistinctMock,
    };
  },
);

vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery")
      >();
    return {
      ...actual,
      runColumnCardinalityQuery: runCardinalityMock,
    };
  },
);

beforeEach(() => {
  runDistinctMock.mockReset();
  runCardinalityMock.mockReset();
});

describe("ClassificationEditor real TanStack Query filter & disabled states", () => {
  it("does not populate from cached unfiltered values while filters are unhydrated, then populates with filtered values once hydrated", async () => {
    const { layer, facilityType, country } = makePointLayerFixture();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    });

    // Prime the unfiltered cache for facility_type.
    queryClient.setQueryData(
      [
        COLUMN_DISTINCT_VALUES_QUERY_KEY,
        layer.source.dataSource!.id,
        "facility_type",
        "varchar",
        MapLayer.defaultMaxCategoricalClasses,
        "",
        "",
      ],
      {
        values: [{ value: "UnfilteredClinic", count: 100 }],
        totalDistinctCount: 1,
        totalRowCount: 100,
        hasMore: false,
      },
    );

    runDistinctMock.mockResolvedValue({
      values: [{ value: "FilteredHospital", count: 4 }],
      totalDistinctCount: 1,
      totalRowCount: 4,
      hasMore: false,
    });

    const filters: StructuredQuery.FilterGroup = {
      ...StructuredQuery.makeEmpty().filters,
      rules: [
        {
          type: "rule",
          id: "rule-1",
          columnId: country.id,
          operator: "=",
          value: "Peru",
        },
      ],
    };

    // Unhydrated filters: sourceColumns is undefined, while the saved
    // categorical column is already in queryColumns.
    const unhydratedLayer = withCategoricalCircle({
      layer: {
        ...layer,
        source: {
          ...layer.source,
          queryColumns: [...layer.source.queryColumns, facilityType],
          filters,
          sourceColumns: undefined,
        },
      },
      columnId: facilityType.id,
      categories: [],
    });

    let currentLayer: MapLayer.T = unhydratedLayer;
    const onLayerChange = vi.fn((updater: (cur: MapLayer.T) => MapLayer.T) => {
      currentLayer = updater(currentLayer);
    });

    const view = render(
      <QueryClientProvider client={queryClient}>
        <ClassificationEditor
          layer={currentLayer}
          onLayerChange={onLayerChange}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(onLayerChange).not.toHaveBeenCalled();
    expect(runDistinctMock).not.toHaveBeenCalled();
    expect(screen.getByText("Loading categories...")).toBeInTheDocument();

    // Hydrate sourceColumns so the filtered query runs and populates
    // FilteredHospital.
    currentLayer = {
      ...currentLayer,
      source: {
        ...currentLayer.source,
        sourceColumns: [...layer.source.queryColumns],
      },
    };
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <ClassificationEditor
          layer={currentLayer}
          onLayerChange={onLayerChange}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(onLayerChange).toHaveBeenCalled();
    });
    if (
      currentLayer.symbology.type === "circle" &&
      currentLayer.symbology.color.type === "categorical"
    ) {
      expect(currentLayer.symbology.color.categories[0]?.value).toBe(
        "FilteredHospital",
      );
    }
  });

  it("does not hang on Loading categories... for disabled queries (legacy areaAggregation and missing saved queryColumn)", () => {
    const { layer } = makePointLayerFixture();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const areaAggLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: {
            type: "areaAggregation",
            outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
          },
          categories: [{ value: "", label: "", color: "#0072b2" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const areaView = render(
      <QueryClientProvider client={queryClient}>
        <ClassificationEditor
          layer={areaAggLayer}
          onLayerChange={vi.fn()}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText("Loading categories...")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Other label")).toBeInTheDocument();
    areaView.unmount();

    const missingColLayer = withCategoricalCircle({
      layer,
      columnId: uuid<QueryColumn.Id>(),
      categories: [],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ClassificationEditor
          layer={missingColLayer}
          onLayerChange={vi.fn()}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText("Loading categories...")).not.toBeInTheDocument();
    expect(
      screen.getByText("Select a column to classify categories."),
    ).toBeInTheDocument();
  });

  it("prefers true distinct-value row counts over zoom-dependent legend cell counts when isAggregated is true", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    runDistinctMock.mockResolvedValue({
      values: [{ value: "Clinic", count: 4200 }],
      totalDistinctCount: 1,
      totalRowCount: 4200,
      hasMore: false,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ClassificationEditor
          layer={withCategoricalCircle({
            layer,
            columnId: facilityType.id,
            categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
            entries: [
              { type: "value", color: "#0072b2", label: "Clinic", count: 7 },
            ],
          })}
          isAggregated
          onLayerChange={vi.fn()}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("4,200")).toBeInTheDocument();
    });
    expect(screen.queryByText("7")).not.toBeInTheDocument();
  });

  it("counts a saved category outside the top values in rows, never in grid cells, on an aggregated layer", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const topValues = Promise.withResolvers<ColumnDistinctValuesResult>();
    runDistinctMock.mockImplementation(
      ({ values }: { values?: readonly string[] }) => {
        return values?.includes("Hospice")
          ? Promise.resolve({
              values: [{ value: "Hospice", count: 400 }],
              totalDistinctCount: 1,
              totalRowCount: 400,
              hasMore: false,
            })
          : topValues.promise;
      },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ClassificationEditor
          layer={withCategoricalCircle({
            layer,
            columnId: facilityType.id,
            categories: [
              { value: "Clinic", label: "", color: "#0072b2" },
              { value: "Hospice", label: "", color: "#d55e00" },
            ],
            entries: [
              { type: "value", color: "#0072b2", label: "Clinic", count: 7 },
              { type: "value", color: "#d55e00", label: "Hospice", count: 2 },
              { type: "value", color: "#969696", label: "", count: 3 },
            ],
          })}
          isAggregated
          onLayerChange={vi.fn()}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );
    ["7", "2", "3"].forEach((cellCount) => {
      expect(screen.queryByText(cellCount)).not.toBeInTheDocument();
    });

    topValues.resolve({
      values: [{ value: "Clinic", count: 6000 }],
      totalDistinctCount: 12,
      totalRowCount: 10_000,
      hasMore: true,
    });
    expect(await screen.findByText("6,000")).toBeInTheDocument();
    expect(await screen.findByText("400")).toBeInTheDocument();
    expect(screen.getByText("3,600")).toBeInTheDocument();
  });
});
