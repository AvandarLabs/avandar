import { prop } from "@avandar/utils";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import {
  makePointLayerFixture,
  makeTestQueryColumn,
  withCategoricalCircle,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/__tests__/ClassificationEditor.categorical.fixtures";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ReactNode } from "react";

const VIRTUAL_DATASETS_QUERY_KEY = "virtualDatasets";

const mocks = vi.hoisted(() => {
  return {
    listVirtualDatasets: vi.fn(),
    runDistinct: vi.fn(),
    runCardinality: vi.fn(),
  };
});

vi.mock("$/ServerApiClient", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("$/ServerApiClient")>()),
    createServerApiClient: () => {
      return { rpc: vi.fn() };
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      useGetAll: () => {
        const query = useQuery({
          queryKey: ["virtualDatasets"],
          queryFn: mocks.listVirtualDatasets,
        });
        return [query.data, query.isLoading, query];
      },
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: vi.fn() } };
});
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery",
  () => {
    return { runColumnDistinctValuesQuery: mocks.runDistinct };
  },
);
vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery")
      >();
    return { ...actual, runColumnCardinalityQuery: mocks.runCardinality };
  },
);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.runCardinality.mockResolvedValue({ place_id: 2, name: 50 });
  mocks.runDistinct.mockImplementation(
    async ({ column }: { column: QueryColumn.T }) => {
      return {
        values: [{ value: `${column.baseColumn.name} value`, count: 1 }],
        totalDistinctCount: 1,
        totalRowCount: 1,
        hasMore: false,
      };
    },
  );
});

/** A point layer whose text columns are `place_id` and `name`. */
function _makePlaceIdLayer(sourceType: DatasetSource.SourceType): {
  layer: MapLayer.Standard;
  datasetId: Dataset.Id;
  placeId: QueryColumn.T;
  name: QueryColumn.T;
} {
  const { layer, lat, lng } = makePointLayerFixture();
  const dataset = {
    ...(layer.source.dataSource as Dataset.T),
    sourceType,
  };
  const makeColumn = (name: string) => {
    return makeTestQueryColumn({
      datasetId: dataset.id,
      workspaceId: dataset.workspaceId,
      name,
    });
  };
  const placeId = makeColumn("place_id");
  const name = makeColumn("name");
  return {
    datasetId: dataset.id,
    placeId,
    name,
    layer: {
      ...layer,
      source: {
        ...layer.source,
        dataSource: dataset,
        sourceColumns: [lat, lng, placeId, name],
      },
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
  render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
  return {
    queryClient,
    getColor: () => {
      return savedLayer.symbology.type === "circle"
        ? savedLayer.symbology.color
        : undefined;
    },
  };
}

function _selectCategories(): void {
  fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
  fireEvent.click(
    screen.getByRole("option", { name: "Categories", hidden: true }),
  );
}

function _getOfferedColumnNames(): Array<string | null> {
  fireEvent.click(screen.getByRole("combobox", { name: "Column" }));
  return screen
    .getAllByRole("option", { hidden: true })
    .map(prop("textContent"))
    .filter((label) => {
      return label === "place_id" || label === "name";
    });
}

function _getCountedColumnNames(): string[] {
  return mocks.runCardinality.mock.calls.flatMap(([{ columns }]) => {
    return columns.map((column: QueryColumn.T) => {
      return column.baseColumn.name;
    });
  });
}

describe("ClassificationEditor places lookup", () => {
  it.each([
    {
      state: "is loading",
      listVirtualDatasets: () => {
        return new Promise(() => {});
      },
    },
    {
      state: "failed",
      listVirtualDatasets: () => {
        return Promise.reject(new Error("Lookup failed"));
      },
    },
  ])(
    "never offers, counts, or saves a virtual dataset's place_id while the lookup $state",
    async ({ listVirtualDatasets }) => {
      mocks.listVirtualDatasets.mockImplementation(listVirtualDatasets);
      const { layer, name } = _makePlaceIdLayer("virtual");
      const harness = _renderEditor(layer);
      _selectCategories();

      await waitFor(() => {
        expect(harness.getColor()).toMatchObject({
          value: { column: name.id },
          categories: [{ value: "name value" }],
        });
      });
      expect(_getOfferedColumnNames()).toEqual(["name"]);
      expect(_getCountedColumnNames()).not.toContain("place_id");
    },
  );

  it("does not query a saved place_id binding before the lookup answers, then rebinds it on a places dataset", async () => {
    const lookup = Promise.withResolvers<Array<{ datasetId: Dataset.Id }>>();
    mocks.listVirtualDatasets.mockReturnValue(lookup.promise);
    const { layer, datasetId, placeId, name } = _makePlaceIdLayer("virtual");
    const harness = _renderEditor(
      withCategoricalCircle({ layer, columnId: placeId.id }),
    );
    expect(mocks.runDistinct).not.toHaveBeenCalled();
    expect(harness.getColor()).toMatchObject({ value: { column: placeId.id } });

    await act(async () => {
      lookup.resolve([{ datasetId }]);
    });
    await waitFor(() => {
      expect(harness.getColor()).toMatchObject({
        value: { column: name.id },
        categories: [{ value: "name value" }],
      });
    });
    expect(_getCountedColumnNames()).not.toContain("place_id");
  });

  it("keeps a saved place_id binding on a virtual dataset the lookup reports as ordinary", async () => {
    const lookup = Promise.withResolvers<Array<{ datasetId: Dataset.Id }>>();
    mocks.listVirtualDatasets.mockReturnValue(lookup.promise);
    const { layer, placeId } = _makePlaceIdLayer("virtual");
    const harness = _renderEditor(
      withCategoricalCircle({ layer, columnId: placeId.id }),
    );

    await act(async () => {
      lookup.resolve([]);
    });
    await waitFor(() => {
      expect(harness.getColor()).toMatchObject({
        value: { column: placeId.id },
        categories: [{ value: "place_id value" }],
      });
    });
  });

  it("keeps place_id out while the lookup is reloaded after a first success", async () => {
    const { layer, datasetId } = _makePlaceIdLayer("virtual");
    mocks.listVirtualDatasets.mockResolvedValueOnce([]);
    const harness = _renderEditor(layer);
    await waitFor(() => {
      expect(_getCountedColumnNames()).toContain("place_id");
    });
    mocks.runCardinality.mockClear();

    const refetch = Promise.withResolvers<Array<{ datasetId: Dataset.Id }>>();
    mocks.listVirtualDatasets.mockReturnValue(refetch.promise);
    await act(async () => {
      void harness.queryClient.invalidateQueries({
        queryKey: [VIRTUAL_DATASETS_QUERY_KEY],
      });
    });
    _selectCategories();
    expect(_getOfferedColumnNames()).toEqual(["name"]);

    await act(async () => {
      refetch.resolve([{ datasetId }]);
    });
    expect(_getOfferedColumnNames()).toEqual(["name"]);
    expect(_getCountedColumnNames()).not.toContain("place_id");
  });

  it("offers place_id on a file dataset without waiting for the lookup", () => {
    mocks.listVirtualDatasets.mockReturnValue(new Promise(() => {}));
    const { layer } = _makePlaceIdLayer("csv_file");
    _renderEditor(layer);
    _selectCategories();

    expect(_getOfferedColumnNames()).toEqual(["place_id", "name"]);
  });
});
