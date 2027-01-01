import { Model } from "@avandar/models";
import { assertIsDefined } from "@avandar/utils";
import { vi } from "vitest";
/**
 * Shared mocks and factories for StyleSection tests. Each scenario file
 * imports this first so its `vi.mock` calls register before the module graph.
 */
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { createStyleSectionMapLayerUpdatesMock } from "@/views/GisApp/panels/LayerInspector/StyleSection/__tests__/StyleSection.mapLayerUpdatesMock";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

function createNumericColumn(name: string): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "DOUBLE",
    dataType: "double",
    detectedDataType: "DOUBLE",
    description: undefined,
    columnIdx: 0,
  });
}

/** Creates text column. */
export function createTextColumn(name: string): DatasetColumn.T {
  const now = new Date().toISOString();
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 1,
  });
}

/** Query column available to style section tests. */
export const queryColumn = QueryColumn.makeFromDatasetColumn(
  createNumericColumn("Population"),
);

/** Returns circle symbology. */
export function getCircleSymbology(
  layer: MapLayer.T,
): Extract<MapLayer.Symbology, { type: "circle" }> {
  if (layer.symbology.type !== "circle") {
    throw new Error("Expected circle symbology");
  }
  return layer.symbology;
}

vi.mock(
  "@/views/GisApp/panels/LayerInspector/InspectorSection/InspectorSection",
  () => {
    return {
      InspectorSection: ({
        children,
        title,
      }: {
        children: React.ReactNode;
        title: React.ReactNode;
      }) => {
        return (
          <section>
            <h2>{title}</h2>
            {children}
          </section>
        );
      },
    };
  },
);

vi.mock(
  "@/views/GisApp/panels/LayerInspector/StyleSection/SpreadStackedPointsSwitch/SpreadStackedPointsSwitch",
  () => {
    return {
      SpreadStackedPointsSwitch: () => {
        return <div data-testid="spread-stacked-points-switch" />;
      },
    };
  },
);

vi.mock("@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates", () => {
  return createStyleSectionMapLayerUpdatesMock(queryColumn.id);
});

vi.mock(
  "@/views/DataExplorerApp/QueryColumnSingleSelect/QueryColumnSingleSelect",
  () => {
    return {
      QueryColumnSingleSelect: ({
        label,
        onChange,
      }: {
        label: ReactNode;
        onChange: (column: QueryColumn.T | null) => void;
      }) => {
        return (
          <button
            type="button"
            onClick={() => {
              return onChange(queryColumn);
            }}
          >
            {label}
          </button>
        );
      },
    };
  },
);

/** Applys latest update. */
export function applyLatestUpdate(
  options: Readonly<{
    onLayerChange: ReturnType<typeof vi.fn>;
    layer: MapLayer.T;
  }>,
): MapLayer.T {
  const { onLayerChange, layer } = options;
  const latestCall = onLayerChange.mock.lastCall;
  assertIsDefined(latestCall, "Expected a layer update");
  return latestCall[0](layer);
}
