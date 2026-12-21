import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { fireEvent, render, screen } from "@/test-utils";
import { ClassificationEditor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/ClassificationEditor";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

const mockState = vi.hoisted(() => {
  return {
    cardinalityData: undefined as Map<QueryColumn.Id, number> | undefined,
    cardinalityIsSuccess: true,
    distinctValuesByColumnId: new Map<
      QueryColumn.Id,
      {
        data?: ColumnDistinctValuesResult;
        isSuccess: boolean;
        isPending?: boolean;
        isError?: boolean;
        refetch?: () => void;
      }
    >(),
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
  "@/clients/queries/ColumnDistinctValues/useColumnCardinalities",
  () => {
    return {
      useColumnCardinalities: () => {
        return {
          data: mockState.cardinalityData,
          isSuccess: mockState.cardinalityIsSuccess,
          isPending: !mockState.cardinalityIsSuccess,
          isError: false,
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
            isPending: false,
            isError: false,
            refetch: vi.fn(),
          };
        }
        const entry = mockState.distinctValuesByColumnId.get(options.column.id);
        return {
          data: entry?.data,
          isSuccess: entry?.isSuccess ?? false,
          isPending: entry?.isPending ?? false,
          isError: entry?.isError ?? false,
          refetch: entry?.refetch ?? vi.fn(),
        };
      },
    };
  },
);

function _makeDataset(workspaceId: Workspace.Id): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name: "Facilities",
    description: undefined,
    sourceType: "csv_file",
    sourceUri: "facilities.csv",
    storagePath: "facilities.parquet",
    originalFileStoragePath: undefined,
    storageFormat: "parquet",
    status: "ready",
    rowCount: 14,
    fileSizeBytes: 1024,
    lastSyncedAt: now,
    ownerId: undefined,
    tableName: "dataset_facilities",
    syncError: undefined,
    openDataListingId: undefined,
    googleSheetsConfig: undefined,
    connectionId: undefined,
    sourceTableSchema: undefined,
    sourceTableName: undefined,
    parquetCacheStatus: undefined,
    parquetCacheError: undefined,
    parquetCacheUpdatedAt: undefined,
  });
}

function _makeColumn(
  datasetId: Dataset.Id,
  workspaceId: Workspace.Id,
  name: string,
  dataType: AvaDataType.T = "varchar",
): QueryColumn.T {
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: dataType.toUpperCase(),
    dataType,
    detectedDataType: dataType.toUpperCase(),
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

function _makePointLayerFixture() {
  const workspaceId = uuid<Workspace.Id>();
  const dataset = _makeDataset(workspaceId);
  const lat = _makeColumn(dataset.id, workspaceId, "latitude", "double");
  const lng = _makeColumn(dataset.id, workspaceId, "longitude", "double");
  const country = _makeColumn(dataset.id, workspaceId, "country", "varchar");
  const facilityName = _makeColumn(
    dataset.id,
    workspaceId,
    "facility_name",
    "varchar",
  );
  const facilityType = _makeColumn(
    dataset.id,
    workspaceId,
    "facility_type",
    "varchar",
  );
  const tier = _makeColumn(dataset.id, workspaceId, "tier", "bigint");
  const base = MapLayer.makeEmpty("Facilities");
  const layer: MapLayer.T = {
    ...base,
    geoBinding: {
      type: "latLngColumns",
      latitude: lat.id,
      longitude: lng.id,
    },
    source: {
      ...base.source,
      dataSource: dataset,
      queryColumns: [lat, lng],
      sourceColumns: [lat, lng, country, facilityName, facilityType, tier],
    },
  };
  return { layer, lat, lng, country, facilityName, facilityType, tier };
}

beforeEach(() => {
  mockState.cardinalityData = undefined;
  mockState.cardinalityIsSuccess = true;
  mockState.distinctValuesByColumnId.clear();
});

describe("ClassificationEditor categorical color", () => {
  it("picks the lowest-cardinality text column when switching to Categories and preserves geoBinding", () => {
    const { layer, lat, lng, country, facilityName, facilityType } =
      _makePointLayerFixture();
    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityName.id, 92],
      [facilityType.id, 4],
    ]);
    const onLayerChange = vi.fn();

    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );

    const updated = onLayerChange.mock.calls[0]![0](layer) as MapLayer.T;
    expect(updated.geoBinding).toEqual(layer.geoBinding);
    expect(updated.source.queryColumns.map((col) => col.id)).toEqual([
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

  it("upgrades to lowest-cardinality text column when cardinality settles after clicking Categories", () => {
    const { layer, country, facilityName, facilityType } =
      _makePointLayerFixture();
    mockState.cardinalityData = undefined;
    mockState.cardinalityIsSuccess = false;
    let currentLayer = layer;
    const onLayerChange = vi.fn((updater: (current: MapLayer.T) => MapLayer.T) => {
      currentLayer = updater(currentLayer);
    });

    const { rerender } = render(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    );
    expect(currentLayer.symbology).toMatchObject({
      color: { value: { type: "queryColumn", column: country.id } },
    });

    mockState.cardinalityData = new Map([
      [country.id, 1],
      [facilityName.id, 92],
      [facilityType.id, 4],
    ]);
    mockState.cardinalityIsSuccess = true;
    rerender(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    expect(currentLayer.symbology).toMatchObject({
      color: { value: { type: "queryColumn", column: facilityType.id } },
    });
  });

  it("auto-populates up to 10 categories with counts and shows truncation caption when hasMore", () => {
    const { layer, facilityType } = _makePointLayerFixture();
    const values = Array.from({ length: 10 }, (_, index) => {
      return { value: `Type ${index + 1}`, count: 20 - index };
    });
    mockState.distinctValuesByColumnId.set(facilityType.id, {
      isSuccess: true,
      data: { values, totalDistinctCount: 14, hasMore: true },
    });
    let currentLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn((updater: (current: MapLayer.T) => MapLayer.T) => {
      currentLayer = updater(currentLayer);
    });

    const { rerender } = render(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    expect(currentLayer.symbology).toMatchObject({
      color: {
        categories: expect.arrayContaining([
          { value: "Type 1", label: "", color: "#0072b2" },
          { value: "Type 10", label: "", color: "#882255" },
        ]),
      },
    });

    rerender(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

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
    const { layer, facilityType } = _makePointLayerFixture();
    let currentLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn((updater: (current: MapLayer.T) => MapLayer.T) => {
      currentLayer = updater(currentLayer);
    });

    render(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Clinic label"), {
      target: { value: "Health clinic" },
    });
    expect(currentLayer.symbology).toMatchObject({
      color: {
        categories: [
          { value: "Clinic", label: "Health clinic", color: "#0072b2" },
        ],
      },
    });

    fireEvent.change(screen.getByLabelText("Other label"), {
      target: { value: "All remaining" },
    });
    expect(currentLayer.symbology).toMatchObject({
      color: { other: { color: "#969696", label: "All remaining" } },
    });
  });

  it("does not overwrite saved categorical layers when reopening the editor", () => {
    const { layer, facilityType } = _makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(facilityType.id, {
      isSuccess: true,
      data: {
        values: [
          { value: "Clinic", count: 6 },
          { value: "Hospital", count: 5 },
        ],
        totalDistinctCount: 2,
        hasMore: false,
      },
    });
    const savedLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [
            { value: "Clinic", label: "Custom clinic", color: "#d55e00" },
          ],
          other: { color: "#486581", label: "Rest" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn();

    render(
      <ClassificationEditor
        layer={savedLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    expect(onLayerChange).not.toHaveBeenCalled();
  });

  it("self-heals a legacy categorical layer with 3 empty placeholder rows", () => {
    const { layer, facilityType } = _makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(facilityType.id, {
      isSuccess: true,
      data: {
        values: [{ value: "Clinic", count: 6 }],
        totalDistinctCount: 1,
        hasMore: false,
      },
    });
    let currentLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [
            { value: "", label: "", color: "#2171b5" },
            { value: "", label: "", color: "#f16913" },
            { value: "", label: "", color: "#31a354" },
          ],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn((updater: (current: MapLayer.T) => MapLayer.T) => {
      currentLayer = updater(currentLayer);
    });

    render(
      <ClassificationEditor
        layer={currentLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    expect(currentLayer.symbology).toMatchObject({
      color: {
        categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
      },
    });
  });

  it("guards against a stale updater applying column A categories after switching to column B", () => {
    const { layer, facilityType, country } = _makePointLayerFixture();
    mockState.distinctValuesByColumnId.set(facilityType.id, {
      isSuccess: true,
      data: {
        values: [{ value: "Clinic", count: 6 }],
        totalDistinctCount: 1,
        hasMore: false,
      },
    });
    const layerOnA: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const layerOnB: MapLayer.T = {
      ...layerOnA,
      symbology: {
        ...layerOnA.symbology,
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: country.id },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn();

    render(
      <ClassificationEditor
        layer={layerOnA}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    const updaterForA = onLayerChange.mock.calls[0]![0];
    expect(updaterForA(layerOnB)).toBe(layerOnB);
  });

  it("disables Categories for grid-bin layers and hides histogram in single-color mode", () => {
    const { layer } = _makePointLayerFixture();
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

    render(
      <ClassificationEditor
        layer={gridLayer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Value distribution")).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    expect(
      screen.getByRole("option", { name: "Categories", hidden: true }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("renders colored histogram bars with category labels in categorical mode", () => {
    const { layer, facilityType } = _makePointLayerFixture();
    const categorizedLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [{ value: "Clinic", label: "Health clinic", color: "#0072b2" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
      legend: {
        ...layer.legend,
        entries: [
          { type: "value", color: "#0072b2", label: "Health clinic", count: 6 },
          { type: "value", color: "#969696", label: "", count: 2 },
        ],
      },
    };

    render(
      <ClassificationEditor
        layer={categorizedLayer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const clinicBar = screen.getByLabelText("Health clinic: 6 values");
    expect(clinicBar.style.backgroundColor).toBe("#0072b2");
    expect(screen.getByLabelText("Other: 2 values")).toBeInTheDocument();
  });

  it("shows Text and Other column groups only when both exist and enables search above 8 columns", () => {
    const { layer, facilityType, country, facilityName } =
      _makePointLayerFixture();
    const mixedLayer: MapLayer.T = {
      ...layer,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: facilityType.id },
          categories: [{ value: "Clinic", label: "", color: "#0072b2" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const { rerender } = render(
      <ClassificationEditor
        layer={mixedLayer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const columnSelect = screen.getByRole("combobox", { name: "Column" });
    expect(columnSelect).toHaveAttribute("readonly");
    fireEvent.click(columnSelect);
    expect(screen.getByText("Text")).toBeInTheDocument();

    const textOnlyLayer: MapLayer.T = {
      ...mixedLayer,
      source: {
        ...mixedLayer.source,
        sourceColumns: [
          ...mixedLayer.source.queryColumns,
          country,
          facilityName,
          facilityType,
          ...Array.from({ length: 7 }, (_, index) => {
            return _makeColumn(
              mixedLayer.source.dataSource!.id as Dataset.Id,
              mixedLayer.source.dataSource!.workspaceId,
              `extra_${index}`,
              "varchar",
            );
          }),
        ],
      },
    };
    rerender(
      <ClassificationEditor
        layer={textOnlyLayer}
        onLayerChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const searchableSelect = screen.getByRole("combobox", { name: "Column" });
    expect(searchableSelect).not.toHaveAttribute("readonly");
  });
});
