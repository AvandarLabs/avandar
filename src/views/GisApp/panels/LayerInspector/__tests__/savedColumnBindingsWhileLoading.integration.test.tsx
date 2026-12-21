/**
 * Checks that opening a layer's inspector before its dataset's columns have
 * loaded, or after they failed to load, leaves the layer's saved column
 * bindings alone. The column pickers render the real `QueryColumnSingleSelect`
 * and edit the layer through the real `MapLayerUpdates`.
 */
import { Model } from "@avandar/models";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { render } from "@/test-utils";
import { CoordinateColumnSelects } from "@/views/GisApp/panels/LayerInspector/DataSection/CoordinateColumnSelects";
import { PointCoordinateSelect } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/PointCoordinateSelect";
import { ProportionalSymbolControls } from "@/views/GisApp/panels/LayerInspector/StyleSection/ProportionalSymbolControls/ProportionalSymbolControls";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";

type PointAggregationBinding = Extract<
  MapLayer.GeoBinding,
  { type: "aggregatePointsToBoundaries" }
>;

const columnsQuery = vi.hoisted(() => {
  return { isLoading: true };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [
          undefined,
          columnsQuery.isLoading,
          { isSuccess: false, isPlaceholderData: false },
        ];
      },
    },
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [
          undefined,
          false,
          { isSuccess: false, isPlaceholderData: false },
        ];
      },
    },
  };
});

const COLUMNS_QUERY_STATES = [
  { state: "loading", isLoading: true },
  { state: "failed", isLoading: false },
];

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

function _createNumericQueryColumn(options: {
  name: string;
  datasetId: Dataset.Id;
}): QueryColumn.T {
  const now = new Date().toISOString();
  return QueryColumn.makeFromDatasetColumn(
    Model.make("DatasetColumn", {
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
    }),
  );
}

type ProportionalSymbology = Extract<
  MapLayer.Symbology,
  { type: "proportionalSymbol" }
>;

type BoundPointLayer = {
  layer: MapLayer.Standard;
  dataset: Dataset.T;
  symbology: ProportionalSymbology;
};

/**
 * A point layer over a dataset whose coordinate columns are named so the
 * coordinate guesser would not recognize them, bound by latitude and
 * longitude and sized by enrollment.
 */
function _createBoundPointLayer(): BoundPointLayer {
  const dataset = _createDataset();
  const latitude = _createNumericQueryColumn({
    name: "Latitud",
    datasetId: dataset.id,
  });
  const longitude = _createNumericQueryColumn({
    name: "Longitud",
    datasetId: dataset.id,
  });
  const enrollment = _createNumericQueryColumn({
    name: "Matricula",
    datasetId: dataset.id,
  });
  const symbology: ProportionalSymbology = {
    type: "proportionalSymbol",
    value: enrollment.id,
    minRadius: 4,
    maxRadius: 24,
    scale: "sqrt",
    color: { type: "single", color: "#228be6" },
    stroke: { width: 1, color: "#ffffff" },
  };
  const layer = MapLayer.makeEmpty("Escuelas");
  return {
    dataset,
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

beforeEach(() => {
  columnsQuery.isLoading = true;
});

it.each(COLUMNS_QUERY_STATES)(
  "keeps a point layer's latitude and longitude while its dataset's columns are $state",
  ({ isLoading }) => {
    columnsQuery.isLoading = isLoading;
    const { layer, dataset } = _createBoundPointLayer();
    const onLayerChange = vi.fn<LayerChangeHandler>();

    render(
      <CoordinateColumnSelects
        layer={layer}
        dataSourceId={Model.getTypedId(dataset)}
        onLayerChange={onLayerChange}
      />,
    );

    expect(onLayerChange).not.toHaveBeenCalled();
  },
);

it.each(COLUMNS_QUERY_STATES)(
  "keeps a point aggregation's coordinate columns while its dataset's columns are $state",
  ({ isLoading }) => {
    columnsQuery.isLoading = isLoading;
    const { layer } = _createBoundPointLayer();
    const binding = _createPointAggregationBinding(layer);
    const updatePoints = vi.fn();

    render(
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
      </>,
    );

    expect(updatePoints).not.toHaveBeenCalled();
  },
);

it.each(COLUMNS_QUERY_STATES)(
  "keeps a proportional symbol's size column while its dataset's columns are $state",
  ({ isLoading }) => {
    columnsQuery.isLoading = isLoading;
    const { layer, symbology } = _createBoundPointLayer();
    const onLayerChange = vi.fn<LayerChangeHandler>();

    render(
      <ProportionalSymbolControls
        layer={layer}
        symbology={symbology}
        onLayerChange={onLayerChange}
      />,
    );

    expect(onLayerChange).not.toHaveBeenCalled();
  },
);
