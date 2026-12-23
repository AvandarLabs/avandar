import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { fireEvent, render, screen, within } from "@/test-utils";
import { getMantineSelectDropdown } from "@/test-utils/pickMantineSelectOption";
import { ClassificationEditor } from "../ClassificationEditor";
import {
  createColumn,
  createDatasetColumn,
  createGraduatedLayer,
  withSourceColumns,
} from "./ClassificationEditor.testFixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

const boundarySourceState = vi.hoisted(() => {
  return { options: [] as unknown[] };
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
        return { options: boundarySourceState.options, isLoading: false };
      },
    };
  },
);

describe("ClassificationEditor bindings and measures", () => {
  it("uses the grid aggregation output when enabling graduated color", () => {
    const layer = createGraduatedLayer();
    const outputValueId = uuid<MapLayer.AreaAggregationOutputId>();
    const gridLayer: MapLayer.T = {
      ...layer,
      geoBinding: {
        type: "binPointsToGrid",
        grid: "hex",
        sizeMeters: 10_000,
        points: {
          type: "geometryColumn",
          column: layer.source.queryColumns[0]!.id,
          encoding: "wkt",
          family: "point",
          simplification: undefined,
          sourceCrs: undefined,
        },
        aggregation: { operation: "count", outputValueId },
      },
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: { type: "single", color: "#228be6" },
      },
    };
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={gridLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Color mode" }));
    fireEvent.click(
      screen.getByRole("option", { name: "Graduated", hidden: true }),
    );

    const updated = onLayerChange.mock.calls[0]![0](gridLayer);
    expect(updated.symbology.color).toMatchObject({
      type: "graduated",
      value: { type: "areaAggregation", outputValueId },
    });
  });

  it("offers query columns but not boundary columns for grid bins", () => {
    const layer = createGraduatedLayer();
    const boundaryDatasetId = uuid<Dataset.Id>();
    const populationColumn = createDatasetColumn({
      name: "Population",
      dataType: "double",
      datasetId: boundaryDatasetId,
    });
    boundarySourceState.options = [
      {
        dataset: { id: boundaryDatasetId },
        columns: [populationColumn],
        label: "Boundaries",
      },
    ];
    const gridLayer: MapLayer.T = {
      ...layer,
      geoBinding: {
        type: "binPointsToGrid",
        grid: "hex",
        sizeMeters: 10_000,
        points: {
          type: "geometryColumn",
          column: layer.source.queryColumns[0]!.id,
          encoding: "wkt",
          family: "point",
          simplification: undefined,
          sourceCrs: undefined,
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

    fireEvent.click(screen.getByRole("combobox", { name: "Normalize by" }));
    const dropdown = getMantineSelectDropdown("Normalize by");

    expect(
      within(dropdown).getByRole("option", { name: "Cases", hidden: true }),
    ).toBeInTheDocument();
    expect(
      within(dropdown).queryByRole("option", {
        name: "Population (boundary)",
        hidden: true,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers numeric boundary columns as normalization denominators", () => {
    const layer = createGraduatedLayer();
    const boundaryDatasetId = uuid<Dataset.Id>();
    const populationColumn = createDatasetColumn({
      name: "Population",
      dataType: "double",
      datasetId: boundaryDatasetId,
    });
    boundarySourceState.options = [
      {
        dataset: { id: boundaryDatasetId },
        columns: [populationColumn],
        label: "Boundaries",
      },
    ];
    const queryColumn = layer.source.queryColumns[0]!;
    const joinedLayer: MapLayer.T = {
      ...layer,
      geoBinding: {
        type: "joinToBoundaries",
        dataKeyColumn: queryColumn.id,
        matching: "exact",
        boundary: {
          datasetId: boundaryDatasetId,
          geometryColumnId: populationColumn.id,
          geometryEncoding: "wkt",
          keyColumnId: populationColumn.id,
          displayNameColumnId: undefined,
          simplification: { tolerancePixels: 0.75 },
        },
        aggregation: {
          operation: "count",
          outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
        },
      },
    };
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={joinedLayer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Normalize by" }));
    fireEvent.click(
      screen.getByRole("option", {
        name: "Population (boundary)",
        hidden: true,
      }),
    );

    const updated = onLayerChange.mock.calls[0]![0](joinedLayer);
    expect(updated.symbology.color).toMatchObject({
      normalization: {
        denominator: { type: "boundaryColumn", column: populationColumn.id },
      },
    });
  });

  it("enables graduated color from an unqueried numeric source column", () => {
    const geometry = createColumn("coordinates", "varchar");
    const measles = createColumn("percentimmunizedmeasles", "double");
    const layer = withSourceColumns({
      queryColumns: [geometry],
      sourceColumns: [geometry, measles],
    });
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
      screen.getByRole("option", { name: "Graduated", hidden: true }),
    );

    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color).toMatchObject({
      type: "graduated",
      value: { type: "queryColumn", column: measles.id },
    });
    expect(
      updated.source.queryColumns.map((column: QueryColumn.T) => {
        return column.id;
      }),
    ).toContain(measles.id);
  });

  it("changes the graduated measure to another numeric source column", () => {
    const geometry = createColumn("coordinates", "varchar");
    const exemptions = createColumn("percentmedicalexemptions", "double");
    const measles = createColumn("percentimmunizedmeasles", "double");
    const schools = withSourceColumns({
      queryColumns: [geometry],
      sourceColumns: [geometry, exemptions, measles],
    });
    if (schools.symbology.type !== "circle") {
      throw new Error("Expected a circle layer");
    }
    const layer: MapLayer.T = {
      ...schools,
      sensitivity: { mode: "exact" },
      symbology: {
        ...schools.symbology,
        color: {
          type: "graduated",
          value: { type: "queryColumn", column: exemptions.id },
          ramp: ["#eff3ff", "#bdd7e7", "#6baed6", "#2171b5", "#08306b"],
          classLabels: [undefined, undefined, undefined, undefined, undefined],
          classification: { method: "quantile", classCount: 5 },
          normalization: undefined,
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const onLayerChange = vi.fn();
    render(
      <ClassificationEditor
        layer={layer}
        onLayerChange={onLayerChange}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Measure" }));
    fireEvent.click(
      screen.getByRole("option", {
        name: "percentimmunizedmeasles",
        hidden: true,
      }),
    );

    const updated = onLayerChange.mock.calls[0]![0](layer);
    expect(updated.symbology.color.value).toEqual({
      type: "queryColumn",
      column: measles.id,
    });
    expect(
      updated.source.queryColumns.map((column: QueryColumn.T) => {
        return column.id;
      }),
    ).toContain(measles.id);
  });
});
