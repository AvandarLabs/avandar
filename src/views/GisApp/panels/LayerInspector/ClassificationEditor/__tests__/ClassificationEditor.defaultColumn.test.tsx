import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COLUMN_CARDINALITIES_QUERY_KEY,
  COLUMN_DISTINCT_VALUES_QUERY_KEY,
} from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.constants";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  makePointLayerFixture,
  withCategoricalCircle,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { ReactNode } from "react";

type CountsByName = Record<string, number>;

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
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: runDistinctMock };
  },
);
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery")
      >();
    return { ...actual, runColumnCardinalityQuery: runCardinalityMock };
  },
);

const FIRST_VALUE_BY_COLUMN_NAME: Record<string, string> = {
  country: "Peru",
  facility_name: "Central",
  facility_type: "Clinic",
};

function _makeDistinctResult(value: string): ColumnDistinctValuesResult {
  return {
    values: [{ value, count: 6 }],
    totalDistinctCount: 1,
    totalRowCount: 6,
    hasMore: false,
  };
}

beforeEach(() => {
  runCardinalityMock.mockReset();
  runDistinctMock.mockReset();
  runDistinctMock.mockImplementation(
    async ({ column }: { column: QueryColumn.T }) => {
      return _makeDistinctResult(
        FIRST_VALUE_BY_COLUMN_NAME[column.baseColumn.name] ?? "Unknown",
      );
    },
  );
});

/** Holds each cardinality request open until the test answers it. */
function _holdCardinalityRequests(): {
  answer: (counts: CountsByName) => Promise<void>;
  fail: () => Promise<void>;
} {
  const pending: Array<PromiseWithResolvers<CountsByName>> = [];
  runCardinalityMock.mockImplementation(() => {
    const request = Promise.withResolvers<CountsByName>();
    pending.push(request);
    return request.promise;
  });
  return {
    answer: async (counts) => {
      await act(async () => {
        pending.at(-1)?.resolve(counts);
      });
    },
    fail: async () => {
      await act(async () => {
        pending.at(-1)?.reject(new Error("Counts failed"));
      });
    },
  };
}

function _renderEditor(initialLayer: MapLayer.T) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  let savedLayer = initialLayer;
  function Harness(): ReactNode {
    const [layer, setLayer] = useState(savedLayer);
    return (
      <ClassificationEditor
        layer={layer}
        onLayerChange={(update) => {
          savedLayer = update(savedLayer);
          setLayer(savedLayer);
        }}
        onBack={vi.fn()}
      />
    );
  }
  const open = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    );
  };
  let view = open();
  return {
    queryClient,
    getColor: () => {
      return savedLayer.symbology.type === "circle"
        ? savedLayer.symbology.color
        : undefined;
    },
    getLayer: () => {
      return savedLayer;
    },
    close: () => {
      view.unmount();
    },
    reopen: () => {
      view = open();
    },
  };
}

function _selectOption(
  options: Readonly<{ select: string; option: string }>,
): void {
  fireEvent.click(screen.getByRole("combobox", { name: options.select }));
  fireEvent.click(
    screen.getByRole("option", { name: options.option, hidden: true }),
  );
}

function _getQueriedColumnNames(): string[] {
  return runDistinctMock.mock.calls.map(([{ column }]) => {
    return column.baseColumn.name;
  });
}

async function _expectPopulatedFrom(
  options: Readonly<{
    harness: ReturnType<typeof _renderEditor>;
    column: QueryColumn.T;
    value: string;
  }>,
): Promise<void> {
  await waitFor(() => {
    expect(options.harness.getColor()).toMatchObject({
      type: "categorical",
      value: { type: "queryColumn", column: options.column.id },
      categories: [{ value: options.value }],
    });
  });
}

describe("ClassificationEditor default category column", () => {
  it("ranks columns by the refetched counts when Categories is chosen during a refetch", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    await requests.answer({ country: 2, facility_type: 500 });
    await act(async () => {
      void harness.queryClient.invalidateQueries({
        queryKey: [COLUMN_CARDINALITIES_QUERY_KEY],
      });
      // TanStack Query notifies the editor of the refetch on a timer.
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    _selectOption({ select: "Color mode", option: "Categories" });
    expect(screen.getByText("Loading categories...")).toBeInTheDocument();

    await requests.answer({ country: 1, facility_type: 3 });
    await _expectPopulatedFrom({
      harness,
      column: facilityType,
      value: "Clinic",
    });
    expect(_getQueriedColumnNames()).toEqual(["facility_type"]);
  });

  it("repairs a layer bound to latitude from the refetched counts, not the invalidated ones", async () => {
    const { layer, lat, facilityType } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const seed = _renderEditor(layer);
    await requests.answer({ country: 2, facility_type: 500 });
    const cached = seed.queryClient
      .getQueryCache()
      .find({ queryKey: [COLUMN_CARDINALITIES_QUERY_KEY], exact: false })!;
    seed.close();

    const harness = _renderEditor(
      withCategoricalCircle({ layer, columnId: lat.id }),
    );
    harness.close();
    harness.queryClient.setQueryData(cached.queryKey, cached.state.data);
    await harness.queryClient.invalidateQueries({
      queryKey: [COLUMN_CARDINALITIES_QUERY_KEY],
    });
    harness.reopen();
    expect(harness.getColor()).toMatchObject({
      value: { type: "queryColumn", column: lat.id },
    });

    await requests.answer({ country: 1, facility_type: 3 });
    await _expectPopulatedFrom({
      harness,
      column: facilityType,
      value: "Clinic",
    });
    expect(_getQueriedColumnNames()).toEqual(["facility_type"]);
  });

  it("falls back to the first text column when counts cannot be loaded", async () => {
    const { layer, country } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });

    await requests.fail();
    await _expectPopulatedFrom({ harness, column: country, value: "Peru" });
  });

  it("keeps the displayed default column when it is explicitly selected before counts arrive", async () => {
    const { layer, country } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });
    expect(screen.getByRole("combobox", { name: "Column" })).toHaveValue(
      "country",
    );

    _selectOption({ select: "Column", option: "country" });
    await _expectPopulatedFrom({ harness, column: country, value: "Peru" });

    await requests.answer({ country: 1, facility_type: 3 });
    await _expectPopulatedFrom({ harness, column: country, value: "Peru" });
    expect(_getQueriedColumnNames()).toEqual(["country"]);
  });

  it("leaves the saved layer unchanged when the editor closes before counts arrive", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });

    harness.close();
    harness.reopen();
    await requests.answer({ country: 1, facility_type: 3 });
    expect(harness.getLayer()).toBe(layer);

    _selectOption({ select: "Color mode", option: "Categories" });
    await _expectPopulatedFrom({
      harness,
      column: facilityType,
      value: "Clinic",
    });
  });

  it("keeps a manually chosen column when the editor closes before counts arrive", async () => {
    const { layer, facilityName } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });
    _selectOption({ select: "Column", option: "facility_name" });

    harness.close();
    await requests.answer({ country: 1, facility_type: 3 });
    harness.reopen();
    await _expectPopulatedFrom({
      harness,
      column: facilityName,
      value: "Central",
    });
  });

  it("restores the layer's own color when the pending switch to Categories is undone", () => {
    const { layer } = makePointLayerFixture();
    _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });

    _selectOption({ select: "Color mode", option: "Single color" });
    expect(screen.getByRole("combobox", { name: "Color mode" })).toHaveValue(
      "Single color",
    );
    expect(harness.getLayer()).toBe(layer);
  });

  it("carries a no-data color edited before counts arrive into the saved categories", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const requests = _holdCardinalityRequests();
    const harness = _renderEditor(layer);
    _selectOption({ select: "Color mode", option: "Categories" });

    fireEvent.change(screen.getByLabelText("No data label"), {
      target: { value: "Missing" },
    });
    expect(harness.getLayer()).toBe(layer);

    await requests.answer({ country: 1, facility_type: 3 });
    await _expectPopulatedFrom({
      harness,
      column: facilityType,
      value: "Clinic",
    });
    expect(harness.getColor()).toMatchObject({ noData: { label: "Missing" } });
  });

  it("shows the loading text while cached category values are refetched", async () => {
    const { layer, facilityType } = makePointLayerFixture();
    const populated = _renderEditor(
      withCategoricalCircle({ layer, columnId: facilityType.id }),
    );
    await _expectPopulatedFrom({
      harness: populated,
      column: facilityType,
      value: "Clinic",
    });
    const cached = populated.queryClient
      .getQueryCache()
      .find({ queryKey: [COLUMN_DISTINCT_VALUES_QUERY_KEY], exact: false })!;
    populated.close();

    runDistinctMock.mockReturnValue(new Promise(() => {}));
    const harness = _renderEditor(layer);
    harness.close();
    harness.queryClient.setQueryData(cached.queryKey, {
      values: [
        { value: "Clinic", count: 6 },
        { value: "Hospital", count: 5 },
        { value: "Lab", count: 4 },
      ],
      totalDistinctCount: 3,
      totalRowCount: 15,
      hasMore: false,
    });
    await harness.queryClient.invalidateQueries({
      queryKey: [COLUMN_DISTINCT_VALUES_QUERY_KEY],
    });
    render(
      <QueryClientProvider client={harness.queryClient}>
        <ClassificationEditor
          layer={withCategoricalCircle({ layer, columnId: facilityType.id })}
          onLayerChange={vi.fn()}
          onBack={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Loading categories...")).toBeInTheDocument();
    expect(screen.queryByText(/Showing top 0/)).not.toBeInTheDocument();
  });
});
