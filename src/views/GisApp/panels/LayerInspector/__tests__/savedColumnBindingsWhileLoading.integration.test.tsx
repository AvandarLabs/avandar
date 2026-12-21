/**
 * Checks that opening a layer's inspector leaves the layer's saved column
 * bindings alone until the dataset's columns can rule them out: while the
 * columns load, after they fail to load, and while a cached list refetches.
 * The pickers run the real `QueryColumnSingleSelect`, column query hooks built
 * by the real `withQueryHooks` under a real `QueryClient`, and the real
 * `MapLayerUpdates`. Only the column fetches themselves are replaced.
 */
import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { render, waitFor } from "@/test-utils";
import { CoordinateColumnSelects } from "@/views/GisApp/panels/LayerInspector/DataSection/CoordinateColumnSelects";
import { PointCoordinateSelect } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/PointCoordinateSelect";
import { ProportionalSymbolControls } from "@/views/GisApp/panels/LayerInspector/StyleSection/ProportionalSymbolControls/ProportionalSymbolControls";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

type Props = { children: ReactNode };

type PointAggregationBinding = Extract<
  MapLayer.GeoBinding,
  { type: "aggregatePointsToBoundaries" }
>;

type ProportionalSymbology = Extract<
  MapLayer.Symbology,
  { type: "proportionalSymbol" }
>;

type BoundPointLayer = {
  layer: MapLayer.Standard;
  dataset: Dataset.T;
  datasetColumns: DatasetColumn.T[];
  symbology: ProportionalSymbology;
};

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
  columnsFetch.getAll = () => {
    return Promise.resolve([]);
  };
});

function _createDataset(): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Escuelas",
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    workspaceId: uuid<Workspace.Id>(),
  });
}

function _createNumericColumn(options: {
  name: string;
  datasetId: Dataset.Id;
}): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: options.datasetId,
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name: options.name,
    originalName: options.name,
    originalDataType: "DOUBLE",
    dataType: "double",
    detectedDataType: "DOUBLE",
    description: undefined,
    columnIdx: 0,
  });
}

function _createProportionalSymbology(
  value: QueryColumn.Id,
): ProportionalSymbology {
  return {
    type: "proportionalSymbol",
    value,
    minRadius: 4,
    maxRadius: 24,
    scale: "sqrt",
    color: { type: "single", color: "#228be6" },
    stroke: { width: 1, color: "#ffffff" },
  };
}

/**
 * A point layer over a dataset whose coordinate columns are named so the
 * coordinate guesser would not recognize them, bound by latitude and
 * longitude and sized by enrollment.
 */
function _createBoundPointLayer(): BoundPointLayer {
  const dataset = _createDataset();
  const latitudeColumn = _createNumericColumn({
    name: "Latitud",
    datasetId: dataset.id,
  });
  const longitudeColumn = _createNumericColumn({
    name: "Longitud",
    datasetId: dataset.id,
  });
  const enrollmentColumn = _createNumericColumn({
    name: "Matricula",
    datasetId: dataset.id,
  });
  const latitude = QueryColumn.makeFromDatasetColumn(latitudeColumn);
  const longitude = QueryColumn.makeFromDatasetColumn(longitudeColumn);
  const enrollment = QueryColumn.makeFromDatasetColumn(enrollmentColumn);
  const symbology = _createProportionalSymbology(enrollment.id);
  const layer = MapLayer.makeEmpty("Escuelas");
  return {
    dataset,
    datasetColumns: [latitudeColumn, longitudeColumn, enrollmentColumn],
    symbology,
    layer: {
      ...layer,
      source: {
        ...layer.source,
        dataSource: dataset,
        queryColumns: [latitude, longitude, enrollment],
      },
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude.id,
        longitude: longitude.id,
      },
      symbology,
    },
  };
}

function _createPointAggregationBinding(
  layer: MapLayer.Standard,
): PointAggregationBinding {
  const points =
    layer.geoBinding?.type === "latLngColumns" ? layer.geoBinding : undefined;
  return {
    type: "aggregatePointsToBoundaries",
    points: {
      type: "latLngColumns",
      latitude: points?.latitude,
      longitude: points?.longitude,
    },
    boundary: {
      datasetId: uuid<Dataset.Id>(),
      geometryColumnId: uuid<DatasetColumn.Id>(),
      geometryEncoding: "wkt",
      keyColumnId: uuid<DatasetColumn.Id>(),
      displayNameColumnId: undefined,
      simplification: { tolerancePixels: 0.75 },
    },
    aggregation: {
      operation: "count",
      outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
    },
  };
}

function _renderWithQueryClient(options: {
  ui: ReactElement;
  queryClient: QueryClient;
}): RenderResult {
  const { ui, queryClient } = options;
  return render(ui, {
    wrapper: ({ children }: Readonly<Props>) => {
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
    return options.state === "loading"
      ? new Promise<DatasetColumn.T[]>(() => {})
      : Promise.reject(new Error("Columns unavailable"));
  });
  columnsFetch.getAll = getAll;
  _renderWithQueryClient({ ui: options.ui, queryClient });
  await waitFor(() => {
    expect(getAll).toHaveBeenCalled();
    expect(queryClient.isFetching()).toBe(options.state === "loading" ? 1 : 0);
  });
}

it.each(COLUMNS_FETCH_STATES)(
  "keeps a point layer's latitude and longitude while its dataset's columns are $state",
  async ({ state }) => {
    const { layer, dataset } = _createBoundPointLayer();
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
    const { layer } = _createBoundPointLayer();
    const binding = _createPointAggregationBinding(layer);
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
    const { layer, symbology } = _createBoundPointLayer();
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

it("keeps a point layer's latitude and longitude while a cached column list without them refetches", async () => {
  const { layer, dataset, datasetColumns } = _createBoundPointLayer();
  const dataSourceId = Model.getTypedId(dataset);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const getAll = vi.fn<() => Promise<DatasetColumn.T[]>>(() => {
    return Promise.resolve([
      _createNumericColumn({ name: "Nombre", datasetId: dataset.id }),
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
  let resolveColumns: (columns: DatasetColumn.T[]) => void = () => {};
  getAll.mockImplementation(() => {
    return new Promise<DatasetColumn.T[]>((resolve) => {
      resolveColumns = resolve;
    });
  });
  const onLayerChange = vi.fn<LayerChangeHandler>();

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
    expect(getAll).toHaveBeenCalledTimes(2);
  });
  expect(onLayerChange).not.toHaveBeenCalled();
  resolveColumns(datasetColumns);
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });

  expect(onLayerChange).not.toHaveBeenCalled();
});
