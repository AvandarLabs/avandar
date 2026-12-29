/**
 * Checks that opening a layer's inspector leaves the layer's saved column
 * bindings alone until the dataset's columns can rule them out: while the
 * columns load, after they fail to load, and while a cached list waits to
 * refetch offline and then refetches.
 * The pickers run the real `QueryColumnSingleSelect`, column query hooks built
 * by the real `withQueryHooks` under a real `QueryClient`, and the real
 * `MapLayerUpdates`. Only the column fetches themselves are replaced.
 */
import { Model } from "@avandar/models";
import { matchLiteral, noop, where } from "@avandar/utils";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { render, waitFor } from "@/test-utils";
import { CoordinateColumnSelects } from "@/views/GisApp/panels/LayerInspector/DataSection/CoordinateColumnSelects";
import { PointCoordinateSelect } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/PointCoordinateSelect";
import { ProportionalSymbolControls } from "@/views/GisApp/panels/LayerInspector/StyleSection/ProportionalSymbolControls/ProportionalSymbolControls";
import {
  createBoundPointLayer,
  createNumericColumn,
  makePointAggregationBindingFromLayer,
} from "./savedColumnBindings.fixtures";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

type ColumnsFetchState = "loading" | "failed";

const COLUMNS_FETCH_STATES: ReadonlyArray<{ state: ColumnsFetchState }> = [
  { state: "loading" },
  { state: "failed" },
];

/** The dataset columns fetch each test controls. */
const columnsFetch = vi.hoisted(() => {
  return {
    getAll: (): Promise<unknown[]> => {
      return Promise.resolve([]);
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetColumnClient: withQueryHooks(
      createServiceClient("DatasetColumnClient").mixin(() => {
        return {
          members: {
            getAll: (): Promise<unknown[]> => {
              return columnsFetch.getAll();
            },
          },
        };
      }),
      { queryFns: ["getAll"] },
    ),
  };
});

// Every layer here reads a dataset, so the case type fields query never runs.
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [undefined, false, { data: undefined, isSuccess: false }];
      },
    },
  };
});

beforeEach(() => {
  onlineManager.setOnline(true);
  columnsFetch.getAll = () => {
    return Promise.resolve([]);
  };
});

function _renderWithQueryClient(options: {
  ui: ReactElement;
  queryClient: QueryClient;
}): RenderResult {
  const { ui, queryClient } = options;
  return render(ui, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => {
      return (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    },
  });
}

/**
 * Renders `ui` while the dataset columns fetch is in `state`, and returns once
 * the fetch has started, or has failed.
 */
async function _renderWhileColumnsFetch(options: {
  ui: ReactElement;
  state: ColumnsFetchState;
}): Promise<void> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const getAll = vi.fn(() => {
    return matchLiteral(options.state, {
      loading: () => {
        return new Promise<DatasetColumn.T[]>(noop);
      },
      failed: () => {
        return Promise.reject(new Error("Columns unavailable"));
      },
    });
  });
  columnsFetch.getAll = getAll;
  _renderWithQueryClient({ ui: options.ui, queryClient });
  await waitFor(() => {
    expect(getAll).toHaveBeenCalled();
    expect(queryClient.isFetching()).toBe(
      matchLiteral(options.state, { loading: 1, failed: 0 }),
    );
  });
}

it.each(COLUMNS_FETCH_STATES)(
  "keeps a point layer's latitude and longitude while its dataset's columns are $state",
  async ({ state }) => {
    const { layer, dataset } = createBoundPointLayer();
    const onLayerChange = vi.fn<LayerChangeHandler>();

    await _renderWhileColumnsFetch({
      state,
      ui: (
        <CoordinateColumnSelects
          layer={layer}
          dataSourceId={Model.getTypedId(dataset)}
          onLayerChange={onLayerChange}
        />
      ),
    });

    expect(onLayerChange).not.toHaveBeenCalled();
  },
);

it.each(COLUMNS_FETCH_STATES)(
  "keeps a point aggregation's coordinate columns while its dataset's columns are $state",
  async ({ state }) => {
    const { layer } = createBoundPointLayer();
    const binding = makePointAggregationBindingFromLayer(layer);
    const updatePoints = vi.fn();

    await _renderWhileColumnsFetch({
      state,
      ui: (
        <>
          <PointCoordinateSelect
            layer={layer}
            binding={binding}
            sourceColumns={layer.source.queryColumns}
            updatePoints={updatePoints}
            axis="latitude"
          />
          <PointCoordinateSelect
            layer={layer}
            binding={binding}
            sourceColumns={layer.source.queryColumns}
            updatePoints={updatePoints}
            axis="longitude"
          />
        </>
      ),
    });

    expect(updatePoints).not.toHaveBeenCalled();
  },
);

it.each(COLUMNS_FETCH_STATES)(
  "keeps a proportional symbol's size column while its dataset's columns are $state",
  async ({ state }) => {
    const { layer, symbology } = createBoundPointLayer();
    const onLayerChange = vi.fn<LayerChangeHandler>();

    await _renderWhileColumnsFetch({
      state,
      ui: (
        <ProportionalSymbolControls
          layer={layer}
          symbology={symbology}
          onLayerChange={onLayerChange}
        />
      ),
    });

    expect(onLayerChange).not.toHaveBeenCalled();
  },
);

it("keeps a point layer's latitude and longitude while a cached column list without them waits to refetch offline", async () => {
  const { layer, dataset, datasetColumns } = createBoundPointLayer();
  const dataSourceId = Model.getTypedId(dataset);
  // The cached list stays fresh, so only a refetch on mount replaces it.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const getAll = vi.fn<() => Promise<DatasetColumn.T[]>>(() => {
    return Promise.resolve([
      createNumericColumn({ name: "Nombre", datasetId: dataset.id }),
    ]);
  });
  columnsFetch.getAll = getAll;
  // An unbound copy of the layer caches a column list from before the
  // coordinate columns were added.
  const { unmount } = _renderWithQueryClient({
    queryClient,
    ui: (
      <CoordinateColumnSelects
        layer={{ ...layer, geoBinding: undefined }}
        dataSourceId={dataSourceId}
        onLayerChange={vi.fn()}
      />
    ),
  });
  await waitFor(() => {
    expect(getAll).toHaveBeenCalled();
    expect(queryClient.isFetching()).toBe(0);
  });
  unmount();
  let resolveColumns: (columns: DatasetColumn.T[]) => void = noop;
  getAll.mockImplementation(() => {
    return new Promise<DatasetColumn.T[]>((resolve) => {
      resolveColumns = resolve;
    });
  });
  const onLayerChange = vi.fn<LayerChangeHandler>();
  onlineManager.setOnline(false);

  _renderWithQueryClient({
    queryClient,
    ui: (
      <CoordinateColumnSelects
        layer={layer}
        dataSourceId={dataSourceId}
        onLayerChange={onLayerChange}
      />
    ),
  });
  await waitFor(() => {
    const [cachedColumns] = queryClient.getQueryCache().getAll();
    expect(cachedColumns?.state.fetchStatus).toBe("paused");
  });
  expect(onLayerChange).not.toHaveBeenCalled();
  onlineManager.setOnline(true);
  await waitFor(() => {
    expect(getAll).toHaveBeenCalledTimes(2);
  });
  expect(onLayerChange).not.toHaveBeenCalled();
  resolveColumns(datasetColumns);
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });

  expect(onLayerChange).not.toHaveBeenCalled();
});

it("keeps saved coordinates when switching to a layer whose cached columns predate its binding", async () => {
  const firstBoundLayer = createBoundPointLayer();
  const secondBoundLayer = createBoundPointLayer();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(
    DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "eq", secondBoundLayer.dataset.id),
    ),
    [
      createNumericColumn({
        name: "Nombre",
        datasetId: secondBoundLayer.dataset.id,
      }),
    ],
  );
  columnsFetch.getAll = () => {
    return Promise.resolve(firstBoundLayer.datasetColumns);
  };
  const onLayerChange = vi.fn<LayerChangeHandler>();
  const { rerender } = _renderWithQueryClient({
    queryClient,
    ui: (
      <CoordinateColumnSelects
        layer={firstBoundLayer.layer}
        dataSourceId={Model.getTypedId(firstBoundLayer.dataset)}
        onLayerChange={onLayerChange}
      />
    ),
  });
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
  let resolveColumns: (columns: DatasetColumn.T[]) => void = noop;
  columnsFetch.getAll = () => {
    return new Promise<DatasetColumn.T[]>((resolve) => {
      resolveColumns = resolve;
    });
  };
  rerender(
    <CoordinateColumnSelects
      layer={secondBoundLayer.layer}
      dataSourceId={Model.getTypedId(secondBoundLayer.dataset)}
      onLayerChange={onLayerChange}
    />,
  );
  expect(onLayerChange).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(1);
  });
  resolveColumns(secondBoundLayer.datasetColumns);
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
  expect(onLayerChange).not.toHaveBeenCalled();
});
