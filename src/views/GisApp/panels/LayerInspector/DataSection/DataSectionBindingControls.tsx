import { match } from "ts-pattern";
import { BoundaryJoinControls } from "@/views/GisApp/panels/LayerInspector/DataSection/BoundaryJoinControls/BoundaryJoinControls";
import { BufferOfLayerFields } from "@/views/GisApp/panels/LayerInspector/DataSection/BufferOfLayerFields/BufferOfLayerFields";
import { CoordinateBindingControls } from "@/views/GisApp/panels/LayerInspector/DataSection/CoordinateBindingControls";
import { GeometryColumnControls } from "@/views/GisApp/panels/LayerInspector/DataSection/GeometryColumnControls/GeometryColumnControls";
import { GridBinControls } from "@/views/GisApp/panels/LayerInspector/DataSection/GridBinControls/GridBinControls";
import { PointAggregationControls } from "@/views/GisApp/panels/LayerInspector/DataSection/PointAggregationControls/PointAggregationControls";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { BoundarySourceOption } from "@/views/GisApp/panels/LayerInspector/DataSection/useBoundarySourceOptions/useBoundarySourceOptions";
import type { LayerChangeHandler } from "@/views/GisApp/panels/LayerInspector/LayerInspector";
import type { ReactNode } from "react";

type Props = {
  layer: MapLayer.T;
  sourceColumns: readonly QueryColumn.T[];
  boundaryOptions: readonly BoundarySourceOption[];
  sourceName?: string;
  onLayerChange: LayerChangeHandler;
};

/** Binding-specific inspector controls for the selected geometry type. */
export function DataSectionBindingControls(props: Readonly<Props>): ReactNode {
  const {
    layer,
    sourceColumns,
    boundaryOptions,
    sourceName = "",
    onLayerChange,
  } = props;
  const shared = { layer, onLayerChange };
  return match(layer.geoBinding)
    .with({ type: "bufferOfLayer" }, () => {
      return <BufferOfLayerFields {...shared} sourceName={sourceName} />;
    })
    .with({ type: "geometryColumn" }, () => {
      return <GeometryColumnControls {...shared} />;
    })
    .with({ type: "joinToBoundaries" }, () => {
      return <BoundaryJoinControls {...shared} options={boundaryOptions} />;
    })
    .with({ type: "aggregatePointsToBoundaries" }, () => {
      return (
        <PointAggregationControls
          {...shared}
          options={boundaryOptions}
          sourceColumns={sourceColumns}
        />
      );
    })
    .with({ type: "binPointsToGrid" }, () => {
      return <GridBinControls {...shared} sourceColumns={sourceColumns} />;
    })
    .with({ type: "latLngColumns" }, undefined, () => {
      return <CoordinateBindingControls {...shared} />;
    })
    .exhaustive();
}
