import { useLingui } from "@lingui/react/macro";
import { QueryColumnSingleSelect } from "@/views/DataExplorerApp/QueryColumnSingleSelect/QueryColumnSingleSelect";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { Model } from "@avandar/models";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  dataSourceId: Model.TypedId<QueryDataSource.T> | undefined;
  onLayerChange: LayerChangeHandler;
};

function _getAxisColumn({
  layer,
  columnId,
}: Readonly<{
  layer: MapLayer.T;
  columnId: QueryColumn.Id | undefined;
}>): QueryColumn.T | null {
  return MapLayerUpdates.getQueryColumnFromLayer({ layer, columnId }) ?? null;
}

function _applyAxisColumn({
  onLayerChange,
  axis,
  column,
}: Readonly<{
  onLayerChange: LayerChangeHandler;
  axis: "latitude" | "longitude";
  column: QueryColumn.T | null;
}>): void {
  onLayerChange((current) => {
    return MapLayerUpdates.withGeoBindingAxis({
      layer: current,
      axis,
      column: column ?? undefined,
    });
  });
}

/** Selects the latitude and longitude columns for a point layer. */
export function CoordinateColumnSelects(props: Readonly<Props>): ReactNode {
  const { layer, dataSourceId, onLayerChange } = props;
  const { t } = useLingui();
  const binding =
    layer.geoBinding?.type === "latLngColumns" ? layer.geoBinding : undefined;
  return (
    <>
      <QueryColumnSingleSelect
        label={t`Latitude`}
        placeholder={t`Select a column`}
        dataSourceId={dataSourceId}
        value={_getAxisColumn({ layer, columnId: binding?.latitude })}
        onChange={(column) => {
          _applyAxisColumn({ onLayerChange, axis: "latitude", column });
        }}
      />
      <QueryColumnSingleSelect
        label={t`Longitude`}
        placeholder={t`Select a column`}
        dataSourceId={dataSourceId}
        value={_getAxisColumn({ layer, columnId: binding?.longitude })}
        onChange={(column) => {
          _applyAxisColumn({ onLayerChange, axis: "longitude", column });
        }}
      />
    </>
  );
}
