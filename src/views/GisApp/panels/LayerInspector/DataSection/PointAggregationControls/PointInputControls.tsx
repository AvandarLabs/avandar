import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { QueryColumnSingleSelect } from "@/views/DataExplorerApp/QueryColumnSingleSelect/QueryColumnSingleSelect";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { findSourceColumnId } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/findSourceColumnId";
import { PointCoordinateSelect } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/PointCoordinateSelect";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ReactNode } from "react";

type PointAggregationBinding = Extract<
  MapLayer.GeoBinding,
  { type: "aggregatePointsToBoundaries" }
>;

type Props = {
  layer: MapLayer.T;
  binding: PointAggregationBinding;
  sourceColumns: readonly QueryColumn.T[];
  updatePoints: (points: MapLayer.PointBinding) => void;
};

function _findColumn(
  layer: MapLayer.T,
  columnId: QueryColumn.Id | undefined,
): QueryColumn.T | null {
  return MapLayerUpdates.getQueryColumnFromLayer({ layer, columnId }) ?? null;
}

type SelectGeometryColumnOptions = {
  points: Extract<MapLayer.PointBinding, { type: "geometryColumn" }>;
  sourceColumns: readonly QueryColumn.T[];
  column: QueryColumn.T | null;
  updatePoints: (points: MapLayer.PointBinding) => void;
};

function _selectGeometryColumn(options: SelectGeometryColumnOptions): void {
  const { points, sourceColumns, column, updatePoints } = options;
  if (!column) {
    return;
  }
  updatePoints({
    ...points,
    column: findSourceColumnId({ sourceColumns, pickedColumn: column }),
  });
}

/** Edits the point geometry column or latitude/longitude pair. */
export function PointInputControls(props: Readonly<Props>): ReactNode {
  const { layer, binding, sourceColumns, updatePoints } = props;
  const { t } = useLingui();
  const dataSourceId = layer.source.dataSource
    ? Model.getTypedId(layer.source.dataSource)
    : undefined;
  const { points } = binding;
  if (points.type === "geometryColumn") {
    return (
      <QueryColumnSingleSelect
        label={t`Point geometry column`}
        placeholder={t`Select a point geometry column`}
        dataSourceId={dataSourceId}
        value={_findColumn(layer, points.column)}
        onChange={(column) => {
          _selectGeometryColumn({
            points,
            sourceColumns,
            column,
            updatePoints,
          });
        }}
      />
    );
  }
  const shared = { layer, binding, sourceColumns, updatePoints };
  return (
    <>
      <PointCoordinateSelect {...shared} axis="latitude" />
      <PointCoordinateSelect {...shared} axis="longitude" />
    </>
  );
}
